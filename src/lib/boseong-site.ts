import { boseongBeds } from "./boseong-orbit";

type Photos = ReadonlyMap<string, HTMLImageElement>;

function surface(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext("2d")!;
}

// Mirror an uninterrupted patch of the earth in the rock garden. The seam
// remains out of sight even at the closest planting zoom.
const soils = new WeakMap<Photos, HTMLCanvasElement>();
export function boseongSoil(photos: Photos) {
  const hit = soils.get(photos);
  if (hit) return hit;
  const c = surface(512, 512);
  const img = photos.get("f") ?? photos.get("c");
  c.fillStyle = "#97694a";
  c.fillRect(0, 0, 512, 512);
  if (img?.naturalWidth) {
    const w = img.naturalWidth,
      h = img.naturalHeight;
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        c.setTransform(u, 0, 0, v, 256, 256);
        c.drawImage(
          img,
          w * 0.25,
          h * 0.54,
          w * 0.45,
          h * 0.38,
          0,
          0,
          256,
          256,
        );
      }
  }
  soils.set(photos, c.canvas);
  return c.canvas;
}

// Site coordinates are shared by the geometry, canopy sprites and shadows.
export const boseongTrees: [number, number, number][] = [
  [160, 150, 44],
  [149, 181, 24],
  [142, 207, 28],
  [263, 193, 16],
  [276, 197, 19],
  [391, 184, 23],
  [398, 197, 15],
  [468, 67, 24],
  [498, 92, 21],
  [557, 86, 23],
];
for (let i = 0; i < 32; i++) {
  const x = 25 + 17.8 * i;
  boseongTrees.push([x, 13 + 4 * Math.sin(i), 18 + ((i * 7) % 12)]);
  if (i < 26 || i > 28)
    boseongTrees.push([x, 388 + 4 * Math.cos(i), 20 + ((i * 9) % 13)]);
}
for (let i = 0; i < 20; i++) {
  const z = 33 + i * 17.5;
  boseongTrees.push([15 + 3 * Math.cos(i), z, 15 + ((i * 5) % 12)]);
  if (i < 4 || i > 10)
    boseongTrees.push([588 + 3 * Math.sin(i), z, 17 + ((i * 8) % 13)]);
}

const yards = new WeakMap<Photos, HTMLCanvasElement>();
export function boseongGround(photos: Photos) {
  const hit = yards.get(photos);
  if (hit) return hit;
  const c = surface(2400, 1600);
  c.scale(4, 4);
  function texture(name: string, fallback: string, span: number) {
    const source = name === "soil" ? boseongSoil(photos) : photos.get(name);
    if (!source?.width) return fallback;
    const tile = c.createPattern(source, "repeat");
    if (!tile) return fallback;
    tile.setTransform(
      new DOMMatrix().scale(span / source.width, span / source.height),
    );
    return tile;
  }
  function fill(
    color: string | CanvasPattern,
    x: number,
    z: number,
    w: number,
    d: number,
    alpha = 1,
  ) {
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.fillRect(x, z, w, d);
    c.globalAlpha = 1;
  }
  const concrete = texture("concrete", "#959791", 53);
  const paving = texture("paving", "#a69f92", 18);
  const soil = texture("soil", "#986944", 37);
  fill("#839751", 0, 0, 600, 400);
  fill(concrete, 0, 0, 600, 400, 0.31);
  // A quiet unmarked field and paved crosswalks linking the six planting sites.
  fill("#cec9ba", 31, 28, 547, 341);
  fill(paving, 31, 28, 547, 341, 0.5);
  fill("#e8cfae", 42, 236, 390, 124);
  fill(texture("sand", "#d4b596", 75), 42, 236, 390, 124, 0.29);
  for (const [x, z, w, d] of [
    [46, 122, 84, 95],
    [449, 241, 111, 117],
    [478, 35, 83, 60],
  ]) {
    fill("#e5d6bd", x - 1, z - 1, w + 2, d + 2);
    fill("#809447", x, z, w, d);
    fill(concrete, x, z, w, d, 0.31);
  }
  for (const [x, z, r, b] of boseongBeds) {
    const w = r - x,
      d = b - z;
    fill("#37281357", x - 1.4, z - 1.4, w + 3.7, d + 3.6);
    fill("#d8d5c9", x - 1.35, z - 1.35, w + 2.7, d + 2.7);
    fill(concrete, x - 1.3, z - 1.3, w + 2.6, d + 2.6, 0.44);
    for (let i = x; i < r; i += 4.6) {
      fill("#36312c99", i, z - 1.3, 0.14, 1.3);
      fill("#36312c99", i, b, 0.14, 1.3);
    }
    for (let i = z; i < b; i += 4.6) {
      fill("#36312c99", x - 1.3, i, 1.3, 0.14);
      fill("#36312c99", r, i, 1.3, 0.14);
    }
    fill(soil, x, z, w, d);
    const shade = c.createLinearGradient(x, z, x, z + d);
    shade.addColorStop(0, "#26170580");
    shade.addColorStop(0.07, "#21130212");
    shade.addColorStop(0.8, "#fff5ce0d");
    shade.addColorStop(1, "#24140230");
    c.fillStyle = shade;
    c.fillRect(x, z, w, d);
  }
  for (const [x, z, h] of boseongTrees) {
    c.save();
    c.translate(x, z);
    if (x > 31 && x < 578 && z > 28 && z < 369) {
      const r = h * 0.18;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fillStyle = soil;
      c.fill();
      c.strokeStyle = "#e4daca";
      c.lineWidth = 0.65;
      c.stroke();
      c.beginPath();
      c.arc(0, 0, r + 0.5, 0, Math.PI * 2);
      c.strokeStyle = "#59473788";
      c.lineWidth = 0.27;
      c.stroke();
    }
    c.rotate(0.69);
    c.scale(h, h);
    fill("#20191457", 0, -0.025, 0.5, 0.05);
    c.translate(0.48, 0);
    c.scale(1, 0.82);
    const shadow = c.createRadialGradient(0, 0, 0, 0, 0, 0.52);
    shadow.addColorStop(0, "#1a1f12a1");
    shadow.addColorStop(0.65, "#18241269");
    shadow.addColorStop(1, "#18241200");
    c.fillStyle = shadow;
    c.fillRect(-0.53, -0.53, 1.06, 1.06);
    c.restore();
  }
  yards.set(photos, c.canvas);
  return c.canvas;
}
