import {
  expandPlan,
  groundAnchor,
  groundAsset,
  groundSize,
  sceneUrl,
} from "./campus-tour";
import { isGravel, type Plan } from "./florist";

// The front camera keeps the complete selected scene, including its coordinate system.
// The extension runs clockwise from its right edge back to its left edge.
export const photoFov = 108;
const lens = 0.51,
  edge = Math.atan(lens);
export function wrapYaw(angle: number) {
  return ((angle % 360) + 360) % 360;
}
export function rayAngle(u: number) {
  return ((Math.atan((2 * u - 1) * lens) / edge) * photoFov) / 2;
}
export function frontU(angle: number) {
  return 0.5 + (0.5 * Math.tan(((angle * 2) / photoFov) * edge)) / lens;
}
export function photoSample(angle: number) {
  const yaw = wrapYaw(angle + 180) - 180;
  if (Math.abs(yaw) <= photoFov / 2) return { front: true, u: frontU(yaw) };
  return {
    front: false,
    u: (wrapYaw(angle) - photoFov / 2) / (360 - photoFov),
  };
}
// Image registration at the two joins. Each triple is (u, top, height).
const joins = [
  [
    [0.049, 0.295, 0.705],
    [0.968, 0.117, 0.73],
  ],
  [
    [0.085, 0.048, 0.945],
    [0.969, 0.286, 0.714],
  ],
  [
    [0.013, 0.2, 0.8],
    [0.911, 0.16, 0.84],
  ],
  [
    [0.004, 0.16, 0.84],
    [0.89, 0.459, 0.541],
  ],
  [
    [0.226, 0.418, 0.582],
    [0.733, 0.532, 0.468],
  ],
  [
    [0.006, 0.2, 0.8],
    [0.943, 0.012, 0.988],
  ],
];
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export function backCrop(place: number, u: number) {
  const [a, b] = joins[place];
  const span = place === 4 || place === 3 ? 0.49 : 0.36;
  const l = smooth(1 - u / span),
    r = smooth(1 - (1 - u) / span);
  return {
    x: a[0] + (b[0] - a[0]) * u,
    y: a[1] * l + b[1] * r + 0.15 * (1 - l - r),
    height: a[2] * l + b[2] * r + 0.73 * (1 - l - r),
  };
}
async function photo(src: string) {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  return img;
}
async function gardenImage(place: number, plan?: Plan) {
  const items = plan && plan.place === place ? expandPlan(plan).items : [];
  const images = new Map<number, HTMLImageElement>();
  const [front] = await Promise.all([
    photo(sceneUrl(place)),
    ...Array.from(new Set(items.map((p) => p.kind)), async (k) => {
      images.set(k, await photo(groundAsset(k)));
    }),
  ]);
  const layer = document.createElement("canvas");
  const w = (layer.width = front.naturalWidth),
    h = (layer.height = front.naturalHeight);
  const c = layer.getContext("2d")!;
  c.drawImage(front, 0, 0);
  items.sort(
    (a, b) => Number(isGravel(b.kind)) - Number(isGravel(a.kind)) || a.y - b.y,
  );
  for (const p of items) {
    const img = images.get(p.kind)!;
    const size = h * groundSize(p),
      scale = size / Math.max(img.naturalWidth, img.naturalHeight);
    const iw = img.naturalWidth * scale,
      ih = img.naturalHeight * scale;
    c.save();
    c.translate(p.x * w, p.y * h);
    if (!isGravel(p.kind)) {
      c.save();
      c.scale(size * 0.48, size * 0.085);
      const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      shade.addColorStop(0, "rgba(20,24,8,.53)");
      shade.addColorStop(1, "rgba(20,24,8,0)");
      c.fillStyle = shade;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    c.rotate(((p.rotation ?? 0) * Math.PI) / 180);
    c.drawImage(
      img,
      -iw / 2,
      (size - ih) / 2 - size * groundAnchor(p.kind),
      iw,
      ih,
    );
    c.restore();
  }
  return layer;
}
export function backUrl(place: number) {
  return "/assets/schools/bongsun/tour/pano-" + "abcdef"[place] + ".webp";
}
export async function loadPanorama(place: number, plan?: Plan) {
  const [front, back] = await Promise.all([
    gardenImage(place, plan),
    photo(backUrl(place)),
  ]);
  // Calibrate the height of the AI extension once, so dragging needs no pixel readback.
  const outside = document.createElement("canvas");
  outside.width = back.naturalWidth;
  outside.height = back.naturalHeight;
  const c = outside.getContext("2d")!;
  for (let col = 0; col < outside.width; col++) {
    const u = (col + 0.5) / outside.width;
    const crop = backCrop(place, u);
    c.drawImage(
      back,
      crop.x * back.width - 0.5,
      crop.y * back.height,
      1,
      crop.height * back.height,
      col,
      0,
      1,
      outside.height,
    );
  }
  // Feather the edge pixels into the estimated view. Only the extension is
  // touched, keeping the garden coordinates and the entire original view intact.
  const band = Math.round(outside.width * 0.014);
  for (let i = 0; i < band; i++) {
    c.globalAlpha = 1 - smooth(i / band);
    const offset = Math.floor((i / band) * 0.006 * front.width);
    for (const left of [false, true]) {
      c.drawImage(
        front, left ? front.width - 1 - offset : offset, 0, 1, front.height,
        left ? i : outside.width - 1 - i, 0, 1, outside.height,
      );
    }
  }
  c.globalAlpha = 1;
  return { front, outside };
}
export type Panorama = Awaited<ReturnType<typeof loadPanorama>>;
export function paintPanorama(
  canvas: HTMLCanvasElement,
  images: Panorama,
  angle: number,
) {
  const { front, outside } = images;
  const c = canvas.getContext("2d", { alpha: false })!;
  const w = canvas.width,
    h = canvas.height;
  if (!wrapYaw(angle)) {
    c.drawImage(front, 0, 0, w, h);
    return;
  }
  // Subdivide the cylindrical projection into narrow spans, splitting at either
  // image boundary. The seam at +/-180 is inside one continuous photograph.
  for (let x = 0; x < w; ) {
    let right = Math.min(x + 10, w);
    const start = photoSample(angle + rayAngle(x / w));
    const end = photoSample(angle + rayAngle(right / w));
    let u = start.u,
      v = end.u,
      primary = start.front;
    if (primary !== end.front) {
      right = x + 1;
      const mid = photoSample(angle + rayAngle((x + 0.5) / w));
      primary = mid.front;
      const half = primary ? 0.5 / w : (0.5 * photoFov) / (360 - photoFov) / w;
      u = Math.max(0, mid.u - half);
      v = Math.min(1, mid.u + half);
    }
    const source = primary ? front : outside;
    c.drawImage(
      source,
      source.width * u,
      0,
      source.width * (v - u),
      source.height,
      x,
      0,
      right - x,
      h,
    );
    x = right;
  }
}
