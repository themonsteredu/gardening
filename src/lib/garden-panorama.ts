import { sceneUrl } from "./campus-tour";
import { isGardenScene } from "./scene-packs";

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

// The outpaint was made from the full 3648×941 strip. Its 4096×2048
// reference has 224 px of horizontal overlap on each side of the back view.
const above = 650,
  viewHeight = 941,
  fullHeight = 2048;
const below = fullHeight - above - viewHeight;
export const skyUrl = (place: number) =>
  "/assets/schools/bongsun/tour/view-" + "abcdef"[place] + ".webp";

export type PhotoCamera = { yaw: number; lift: number; zoom: number };
export const home: PhotoCamera = { yaw: 0, lift: 0, zoom: 1 };
type P = { x: number; y: number };
const middle = { x: 0.5, y: 0.5 };
const limit = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export function fitCamera(value: PhotoCamera, extended = true): PhotoCamera {
  const zoom = limit(value.zoom, 1, 3);
  const slack = 0.5 - 0.5 / zoom;
  return {
    yaw: value.yaw === 360 ? 360 : wrapYaw(value.yaw),
    zoom,
    lift: limit(
      value.lift,
      -slack - (extended ? below / viewHeight : 0),
      slack + (extended ? above / viewHeight : 0),
    ),
  };
}
// Keep the point under the fingers stationary, including simultaneous pan and pinch.
export function aimCamera(
  origin: PhotoCamera,
  start: P = middle,
  end: P = middle,
  scale = 1,
  extended = true,
) {
  const zoom = limit(origin.zoom * scale, 1, 3);
  return fitCamera(
    {
      zoom,
      yaw:
        origin.yaw +
        photoFov * ((start.x - 0.5) / origin.zoom - (end.x - 0.5) / zoom),
      lift: origin.lift + (end.y - 0.5) / zoom - (start.y - 0.5) / origin.zoom,
    },
    extended,
  );
}
export function frontRect({ yaw, lift, zoom }: PhotoCamera) {
  const direction = wrapYaw(yaw + 180) - 180;
  return {
    x: 0.5 - (0.5 + direction / photoFov) * zoom,
    y: 0.5 - (0.5 - lift) * zoom,
    scale: zoom,
  };
}
export function toPhoto(camera: PhotoCamera, p: P) {
  const rect = frontRect(camera);
  return { x: (p.x - rect.x) / rect.scale, y: (p.y - rect.y) / rect.scale };
}

// x0 is the position of the front photo's left edge on the reference.
function surround(width: number, image: HTMLImageElement, x0: number) {
  const full = surface(width, fullHeight);
  const c = full.getContext("2d")!;
  const sx = image.naturalWidth / 4096;
  // Blend only the shared margins before adding the high resolution front.
  c.drawImage(image, -x0, 0, 4096, fullHeight);
  const overlap = 4096 - width;
  const left = width - x0;
  for (let x = 0; x < overlap; x += 4) {
    const t = (x + 2) / overlap;
    c.globalAlpha = t * t * (3 - 2 * t);
    c.drawImage(
      image,
      x * sx,
      0,
      4 * sx,
      image.naturalHeight,
      left + x,
      0,
      4,
      fullHeight,
    );
  }
  c.globalAlpha = 1;
  c.drawImage(
    image,
    overlap * sx,
    0,
    (x0 - overlap) * sx,
    image.naturalHeight,
    left + overlap,
    0,
    x0 - overlap,
    fullHeight,
  );
  return full;
}

function extendScene(band: HTMLCanvasElement, image: HTMLImageElement) {
  const full = surround(band.width, image, 1212);
  const c = full.getContext("2d")!;
  const b = band.getContext("2d")!;
  const mask = b.createLinearGradient(0, 0, 0, band.height);
  mask.addColorStop(0, "transparent");
  mask.addColorStop(0.042, "black");
  mask.addColorStop(0.958, "black");
  mask.addColorStop(1, "transparent");
  b.globalCompositeOperation = "destination-in";
  b.fillStyle = mask;
  b.fillRect(0, 0, band.width, band.height);
  c.drawImage(band, 0, above);
  return full;
}

// Follow the site's photo even if a teacher reassigns its zone letter.
export function gardenPanoramaUrl(image: string) {
  if (!isGardenScene(image)) throw new Error("360° 배경이 없는 사진입니다.");
  return image.replace(/([a-f])\.webp$/, "view-$1.webp");
}

function preparedScene(front: HTMLImageElement, reverse: HTMLImageElement) {
  // The reference is centered on the back view. Both ends contain the
  // same 448 px at the middle of the bed. Keep the original placement grid.
  const full = surround(circumference, reverse, 3036);
  const detail = surface(viewPixels, viewHeight);
  const f = detail.getContext("2d")!;
  f.drawImage(front, 0, 0, viewPixels, viewHeight);
  f.globalCompositeOperation = "destination-in";
  for (const [x, y] of [[viewPixels, 0], [0, viewHeight]]) {
    const edge = f.createLinearGradient(0, 0, x, y);
    const margin = x ? 0.17 : 0.14;
    const inset = x ? 0.025 : 0.012;
    edge.addColorStop(inset, "transparent");
    edge.addColorStop(margin, "black");
    edge.addColorStop(1 - margin, "black");
    edge.addColorStop(1 - inset, "transparent");
    f.fillStyle = edge;
    f.fillRect(0, 0, viewPixels, viewHeight);
  }
  full.getContext("2d")!.drawImage(detail, 0, above);
  return full;
}

export async function loadPanorama(place: number, image?: string) {
  if (image !== undefined) {
    const reverse = gardenPanoramaUrl(image);
    const [front, back] = await Promise.all([photo(image), photo(reverse)]);
    return {
      strip: preparedScene(front, back),
      viewWidth: viewPixels,
      viewHeight,
      extended: true,
    };
  }
  const [front, back, upper] = await Promise.all([
    photo(sceneUrl(place)),
    photo(backUrl(place)),
    photo(skyUrl(place)).catch(() => null),
  ]);
  const { strip, viewWidth } = buildStrip(place, front, back);
  return {
    strip: upper ? extendScene(strip, upper) : strip,
    viewWidth,
    viewHeight,
    extended: !!upper,
  };
}
export type Panorama = Awaited<ReturnType<typeof loadPanorama>>;
export function paintPanorama(
  canvas: HTMLCanvasElement,
  { strip, viewWidth: w, viewHeight: h, extended }: Panorama,
  view: PhotoCamera,
) {
  const c = canvas.getContext("2d", { alpha: false })!;
  const { yaw, lift, zoom } = fitCamera(view, extended);
  const width = w / zoom,
    height = h / zoom;
  const start =
    ((wrapYaw(yaw) / 360) * strip.width + (w - width) / 2) % strip.width;
  const y = limit(
    (extended ? above : 0) + (h - height) / 2 - lift * h,
    0,
    strip.height - height,
  );
  const first = Math.min(width, strip.width - start),
    rest = width - first;
  // Integer target edges avoid a one-pixel transparent crack at a partial wrap.
  const split = Math.round(first * zoom);
  if (split > 0) c.drawImage(strip, start, y, first, height, 0, 0, split, h);
  if (split < w) c.drawImage(strip, 0, y, rest, height, split, 0, w - split, h);
}
