import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import { schoolSatellite } from "./school-satellite";

const id = "S2C_MSIL2A_20261212T022111_R003_T52SCD_20261212T054326";
const location = [35.13, 126.891] as const;
const search = () =>
  Response.json({
    features: [
      { id: "https://wrong.example", properties: { "eo:cloud_cover": 1 } },
      {
        id: id.replace("202612", "202611"),
        properties: { "eo:cloud_cover": 90 },
      },
      { id, properties: { "eo:cloud_cover": 2.71 } },
    ],
  });

async function tile(kind: "valid" | "empty" | "cloud" = "valid") {
  const rgb = Buffer.alloc(288 * 288 * 3);
  for (let i = 0; i < 288 * 288; i++) {
    const centre =
      i % 288 > 107 &&
      i % 288 < 180 &&
      Math.floor(i / 288) > 107 &&
      Math.floor(i / 288) < 180;
    const value =
      kind === "cloud" && centre ? 255 : kind === "empty" ? 80 : 64 + (i % 60);
    rgb.fill(value, i * 3, i * 3 + 3);
  }
  const bytes = await sharp(rgb, {
    raw: { width: 288, height: 288, channels: 3 },
  })
    .png()
    .toBuffer();
  return new Response(new Uint8Array(bytes), {
    headers: { "content-type": "image/png" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it("uses a known Sentinel RGB scene, centred on the school and reports native resolution", async () => {
  const get = vi
    .fn()
    .mockResolvedValueOnce(search())
    .mockResolvedValueOnce(await tile());
  vi.stubGlobal("fetch", get);
  const result = await schoolSatellite(...location);
  expect(get).toHaveBeenCalledTimes(2);
  const request = new URL(get.mock.calls[0][0]);
  const bbox = request.searchParams.get("bbox")!;
  const [w, s, e, n] = bbox.split(",").map(Number);
  expect((n + s) / 2).toBeCloseTo(location[0], 6);
  expect((w + e) / 2).toBeCloseTo(location[1], 6);
  expect((n - s) * 111132).toBeCloseTo(400, 1);
  expect(
    (e - w) * 111320 * Math.cos((location[0] * Math.PI) / 180),
  ).toBeCloseTo(400, 1);
  expect(result).toMatchObject({
    meters: 400,
    resolution: 10,
    image: expect.stringMatching(/^data:image\/png;base64,/),
  });
  expect(result?.credit).toContain("2026.12.12");
  expect(result?.url).toContain("/item/bbox/" + bbox + "/");
  expect(result?.url).toContain("item=" + id + "&assets=visual");
  expect(result?.url).toBe(get.mock.calls[1][0]);
});

it("rejects a cloudy school centre and labels the older annual composite with latitude-first WMS bounds", async () => {
  const get = vi
    .fn()
    .mockResolvedValueOnce(search())
    .mockResolvedValueOnce(await tile("cloud"))
    .mockResolvedValueOnce(await tile());
  vi.stubGlobal("fetch", get);
  const result = await schoolSatellite(...location);
  const [w, s, e, n] = new URL(get.mock.calls[0][0]).searchParams
    .get("bbox")!
    .split(",");
  const wms = new URL(get.mock.calls[2][0]);
  expect(wms.searchParams.get("BBOX")).toBe([s, w, n, e].join(","));
  expect(wms.searchParams.get("LAYERS")).toContain("2021-v2_tcc");
  expect(result?.credit).toContain("ESA WorldCover project 2021");
  expect(result?.credit).toContain("CC BY 4.0");
});

it("does not substitute an invented image when upstreams fail or return unusable tiles", async () => {
  const get = vi
    .fn()
    .mockResolvedValueOnce(search())
    .mockResolvedValueOnce(
      new Response("broken", { headers: { "content-type": "image/png" } }),
    )
    .mockResolvedValueOnce(await tile("empty"))
    .mockRejectedValue(new Error("offline"));
  vi.stubGlobal("fetch", get);
  expect(await schoolSatellite(...location)).toBeNull();
  expect(await schoolSatellite(...location)).toBeNull();
});

it("does not send unverified coordinate ranges to imagery services", async () => {
  const get = vi.fn();
  vi.stubGlobal("fetch", get);
  expect(await schoolSatellite(126, 35)).toBeNull();
  expect(await schoolSatellite(37, NaN)).toBeNull();
  expect(get).not.toHaveBeenCalled();
});
