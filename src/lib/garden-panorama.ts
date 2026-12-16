import {
  expandPlan,
  groundAnchor,
  groundAsset,
  groundSize,
  sceneUrl,
} from "./campus-tour";
import { isGravel, type Plan } from "./florist";

// Each panorama contains the right and left 420 px of the front photograph,
// in that order, at 324 px each. The new scenery is drawn BETWEEN those
// shared landmarks. One continuous strip preserves the aspect of both views.
export const overlap = 420;
export const backOverlap = 324;
const viewPixels = 1672,
  backPixels = 2172;
const circumference =
  viewPixels +
  Math.round(((backPixels - 2 * backOverlap) * overlap) / backOverlap);
export const photoFov = (360 * viewPixels) / circumference;

export function wrapYaw(angle: number) {
  return ((angle % 360) + 360) % 360;
}

export function viewport(angle: number, width = viewPixels) {
  const total = Math.round((width * 360) / photoFov);
  const start = Math.round((wrapYaw(angle) * total) / 360) % total;
  const first = Math.min(width, total - start);
  return { total, start, first, rest: width - first };
}

async function photo(src: string) {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  return img;
}
function surface(width: number, height: number) {
  const el = document.createElement("canvas");
  el.width = width;
  el.height = height;
  return el;
}

export function backUrl(place: number) {
  return "/assets/schools/bongsun/tour/pano-" + "abcdef"[place] + ".webp?v=2";
}

// Measured horizontal lines in the gym view (source row, registered row).
// The doorway, wall base and soil edge are lower in the extension, while the
// top windows and front curb match. Stop correcting before the opposite wall.
const gym = [
  [0, 0],
  [88, 88],
  [415, 343],
  [453, 381],
  [506, 445],
  [677, 679],
  [724, 724],
];
function registerGym(back: HTMLImageElement) {
  const aligned = surface(back.naturalWidth, back.naturalHeight);
  const c = aligned.getContext("2d")!;
  const step = 4;
  for (let x = 0; x < aligned.width; x += step) {
    const t = Math.min(1, Math.max(0, (x - 305) / 1120));
    let y = 0;
    for (let i = 1; i < gym.length; i++) {
      const prev = gym[i - 1][0],
        [src, dst] = gym[i];
      const next = Math.round(src + (dst - src) * t);
      c.drawImage(back, x, prev, step, src - prev, x, y, step, next - y);
      y = next;
    }
  }
  return aligned;
}

function buildStrip(
  place: number,
  front: HTMLImageElement,
  back: HTMLImageElement,
) {
  const w = front.naturalWidth,
    h = front.naturalHeight;
  const { total } = viewport(0, w);
  const strip = surface(total, h),
    c = strip.getContext("2d")!;
  const side = place === 1 ? registerGym(back) : back;
  const span = Math.round((w * overlap) / viewPixels);
  const length = total - w + 2 * span;
  // Both ends of the strip sample the same image where the viewport wraps.
  c.drawImage(side, w - span, 0, length, h);
  c.drawImage(side, w - span - total, 0, length, h);
  const layer = surface(w, h),
    f = layer.getContext("2d")!;
  f.drawImage(front, 0, 0);
  // Use only the common area of each photo, well inside the outer cut edges.
  const alpha = f.createLinearGradient(0, 0, w, 0);
  alpha.addColorStop(0.064, "transparent");
  alpha.addColorStop(0.122, "black");
  alpha.addColorStop(0.872, "black");
  alpha.addColorStop(0.927, "transparent");
  f.globalCompositeOperation = "destination-in";
  f.fillStyle = alpha;
  f.fillRect(0, 0, w, h);
  c.drawImage(layer, 0, 0);
  return { strip, viewWidth: w };
}

export async function loadPanorama(place: number, plan?: Plan) {
  const items = plan && plan.place === place ? expandPlan(plan).items : [];
  const images = new Map<number, HTMLImageElement>();
  const [front, back] = await Promise.all([
    photo(sceneUrl(place)),
    photo(backUrl(place)),
    ...Array.from(new Set(items.map((p) => p.kind)), async (k) => {
      images.set(k, await photo(groundAsset(k)));
    }),
  ]);
  const panorama = buildStrip(place, front, back);
  const { strip, viewWidth: w } = panorama,
    h = strip.height;
  const c = strip.getContext("2d")!;
  items.sort(
    (a, b) => Number(isGravel(b.kind)) - Number(isGravel(a.kind)) || a.y - b.y,
  );
  for (const p of items) {
    const img = images.get(p.kind)!;
    const size = h * groundSize(p),
      scale = size / Math.max(img.naturalWidth, img.naturalHeight);
    const iw = img.naturalWidth * scale,
      ih = img.naturalHeight * scale;
    // Plant after registration. A canopy can extend beyond either photo edge.
    const x = p.x * w;
    for (const anchor of x < size * 1.5 ? [x, x + strip.width] : [x]) {
      c.save();
      c.translate(anchor, p.y * h);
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
  }
  return panorama;
}

export type Panorama = Awaited<ReturnType<typeof loadPanorama>>;
export function paintPanorama(
  canvas: HTMLCanvasElement,
  { strip, viewWidth }: Panorama,
  angle: number,
) {
  const c = canvas.getContext("2d", { alpha: false })!;
  const { start, first, rest } = viewport(angle, viewWidth);
  const h = strip.height;
  c.drawImage(strip, start, 0, first, h, 0, 0, first, h);
  if (rest) c.drawImage(strip, 0, 0, rest, h, first, 0, rest, h);
}
