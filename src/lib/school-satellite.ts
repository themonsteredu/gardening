import sharp from "sharp";

// Sentinel-2 visible bands resolve ~10 m. The larger PNG is for display only.
const meters = 400;
const resolution = 10;
const pixels = 288;
const planetary = "https://planetarycomputer.microsoft.com/api";
const sceneId =
  /^S2[A-D]_MSIL2A_(20\d{2})(\d{2})(\d{2})T\d{6}_R\d{3}_T\d{2}[A-Z]{3}_\d{8}T\d{6}$/;

type Satellite = {
  image: string;
  url: string;
  credit: string;
  meters: number;
  resolution: number;
};

async function fetchSource(url: string, timeout: number) {
  const response = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(timeout),
    next: { revalidate: 86400 },
  });
  if (!response.ok) throw new Error("Satellite source unavailable");
  return response;
}

async function readImage(
  url: string,
  credit: string,
): Promise<Satellite | null> {
  const response = await fetchSource(url, 7500);
  if (response.headers.get("content-type")?.split(";")[0] !== "image/png")
    return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > 512_000) return null;
  const png = sharp(bytes, { limitInputPixels: pixels * pixels });
  const meta = await png.metadata();
  if (meta.format !== "png" || meta.width !== pixels || meta.height !== pixels)
    return null;

  // Scene cloud cover is regional. Reject obvious blank, missing or washed-out
  // crops as well, including when just the school at the centre is obscured.
  const { data, info } = await png
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== 4) return null;
  let bad = 0,
    centreBad = 0,
    min = 765,
    max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const rgb = data[i] + data[i + 1] + data[i + 2];
    if (data[i + 3] < 255 || rgb < 24 || rgb > 640) {
      bad++;
      const x = (i / 4) % pixels,
        y = Math.floor(i / 4 / pixels);
      if (
        Math.abs(x - pixels / 2) < pixels / 8 &&
        Math.abs(y - pixels / 2) < pixels / 8
      )
        centreBad++;
    } else {
      min = Math.min(min, rgb);
      max = Math.max(max, rgb);
    }
  }
  if (
    bad > pixels ** 2 * 0.2 ||
    centreBad > (pixels / 4) ** 2 * 0.3 ||
    max - min < 30
  )
    return null;
  return {
    image: "data:image/png;base64," + bytes.toString("base64"),
    url,
    credit,
    meters,
    resolution,
  };
}

async function recentScene(bbox: string): Promise<Satellite | null> {
  const query = encodeURIComponent(
    JSON.stringify({ "eo:cloud_cover": { lt: 10 } }),
  );
  const search = `${planetary}/stac/v1/search?collections=sentinel-2-l2a&bbox=${bbox}&limit=8&query=${query}&fields=id,properties.eo:cloud_cover,properties.datetime`;
  const results = await (await fetchSource(search, 6000)).json();
  if (!Array.isArray(results?.features)) return null;
  for (const scene of results.features) {
    const clouds = scene?.properties?.["eo:cloud_cover"];
    const match = typeof scene?.id === "string" && scene.id.match(sceneId);
    if (!match || !Number.isFinite(clouds) || clouds < 0 || clouds >= 10)
      continue;
    const [, year, month, day] = match;
    // Construct our own fixed-host URL. Never follow catalogue-provided links.
    const url = `${planetary}/data/v1/item/bbox/${bbox}/${pixels}x${pixels}.png?collection=sentinel-2-l2a&item=${scene.id}&assets=visual&asset_bidx=visual%7C1%2C2%2C3&nodata=0`;
    return readImage(
      url,
      `Sentinel-2 · ${year}.${month}.${day} · Microsoft Planetary Computer · Contains modified Copernicus Sentinel data (${year})`,
    );
  }
  return null;
}

/** North-up true colour around a verified school location, or no evidence. */
export async function schoolSatellite(
  lat: number,
  lon: number,
): Promise<Satellite | null> {
  if (
    ![lat, lon].every(Number.isFinite) ||
    lat < 33 ||
    lat > 38.7 ||
    lon < 124 ||
    lon > 132
  )
    return null;
  const dy = meters / 2 / 111132;
  const dx = meters / 2 / (111320 * Math.cos((lat * Math.PI) / 180));
  const [west, south, east, north] = [
    lon - dx,
    lat - dy,
    lon + dx,
    lat + dy,
  ].map((n) => n.toFixed(7));
  const recent = await recentScene([west, south, east, north].join(",")).catch(
    () => null,
  );
  if (recent) return recent;

  // ESA WorldCover annual Sentinel-2 RGB composite, not the land-cover classes.
  // WMS 1.3.0 EPSG:4326 uses latitude first, unlike STAC.
  // https://esa-worldcover.org/en/data-access (CC BY 4.0)
  const bbox = [south, west, north, east].join(",");
  const url = `https://titiler.terrascope.be/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=esa-worldcover-s2rgbnir-10m-2021-v2_tcc&STYLES=&CRS=EPSG:4326&BBOX=${bbox}&WIDTH=${pixels}&HEIGHT=${pixels}&FORMAT=image/png&TIME=2021-01-01`;
  return readImage(
    url,
    "2021년 합성 영상 · © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium · CC BY 4.0 · 학교 주변 발췌",
  ).catch(() => null);
}
