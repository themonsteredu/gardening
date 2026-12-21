import { fits, type Point, type Zone, type GardenItem } from "./florist";

const radians = Math.PI / 180;
export const photoPitch = 33;

// A single fold aligns the ground and front elevation at the reference angle.
// x and y stay in fractions of the source photo. The same affine transform is
// used for painting, pointer picking, and placing classmates' work.
export function surveyView(
  w: number,
  h: number,
  aspect: number,
  groundLine: number,
  angle: number,
  pitch: number,
  zoom: number,
  focus?: Zone,
) {
  const c = Math.cos(angle * radians),
    s = Math.sin(angle * radians);
  const tilt = Math.sin(pitch * radians),
    rise = Math.cos(pitch * radians);
  const depth = 1 / Math.sin(photoPitch * radians);
  const height = groundLine / Math.cos(photoPitch * radians);
  // Taper the estimated side elevation when moving to the reverse cutaway.
  const sideHeight = height * 0.66 * Math.min(1, Math.max(0, 1 + c * 2.5));
  const sideDepth =
    Math.min(0.11, aspect * 0.095) *
    Math.abs(s) *
    Math.min(1, Math.max(0, 1 + c * 2.5));
  const floor = (x: number, y: number, up = 0) => ({
    x: (x - 0.5) * aspect * c + (y - groundLine) * depth * s,
    y:
      (-(x - 0.5) * aspect * s + (y - groundLine) * depth * c) * tilt -
      up * rise,
  });
  const pad = focus ? 0.78 : 0.96;
  const bounds = focus
    ? [focus.x, focus.x + focus.w].flatMap((x) => [
        floor(x, focus.y),
        floor(x, focus.y + focus.h),
      ])
    : [0, 1].flatMap((x) => [
        floor(x, groundLine),
        floor(x, 1),
        floor(x, groundLine, c > 0.001 ? height : 0),
        floor(x, groundLine - sideDepth / depth, sideHeight),
      ]);
  const left = Math.min(...bounds.map((p) => p.x)),
    right = Math.max(...bounds.map((p) => p.x));
  const top = Math.min(...bounds.map((p) => p.y)),
    bottom = Math.max(...bounds.map((p) => p.y));
  const scale = Math.max(
    0.001,
    zoom * pad * Math.min(w / (right - left), h / (bottom - top)),
  );
  const ox = w / 2 - (scale * (left + right)) / 2,
    oy = h * (focus ? 0.55 : 0.5) - (scale * (top + bottom)) / 2;
  function project(x: number, y: number, up = 0) {
    const p = floor(x, y, up);
    return { x: ox + p.x * scale, y: oy + p.y * scale };
  }
  function unproject(p: Point) {
    const u = (p.x - ox) / scale,
      v = (p.y - oy) / (scale * tilt);
    return {
      x: 0.5 + (u * c - v * s) / aspect,
      y: groundLine + (u * s + v * c) / depth,
    };
  }
  function locate(zone: Zone, p: Point) {
    return project(zone.x + p.x * zone.w, zone.y + p.y * zone.h);
  }
  function local(zone: Zone, p: Point) {
    const a = unproject(p);
    return { x: (a.x - zone.x) / zone.w, y: (a.y - zone.y) / zone.h };
  }
  function span(zone: Zone) {
    return Math.min(zone.w * aspect, zone.h * depth) * scale;
  }
  return {
    angle,
    pitch,
    w,
    h,
    c,
    s,
    rise,
    tilt,
    scale,
    aspect,
    height,
    sideHeight,
    sideDepth,
    depth,
    groundLine,
    project,
    unproject,
    locate,
    local,
    span,
  };
}
export type SurveyView = ReturnType<typeof surveyView>;

export function surveyDrop(
  zone: Zone,
  item: GardenItem,
  shrink = true,
  rooted = false,
) {
  let size = item.size;
  while (shrink && size > 0.1 && !fits(zone, { ...item, size }, rooted))
    size = Math.max(0.1, size - 0.03);
  return fits(zone, { ...item, size }, rooted) ? { ...item, size } : undefined;
}

// The polygon and the eroded polygon for a given brush size are convex.
// Sliding to the last valid pixel prevents a drag beyond an edge losing work.
export function surveyMove(
  zone: Zone,
  start: GardenItem,
  target: Point,
  rooted = false,
) {
  if (fits(zone, { ...start, ...target }, rooted))
    return { ...start, ...target };
  let near = start,
    far = target;
  for (let i = 0; i < 15; i++) {
    const mid = { ...start, x: (near.x + far.x) / 2, y: (near.y + far.y) / 2 };
    if (fits(zone, mid, rooted)) near = mid;
    else far = mid;
  }
  return near;
}

// Long school banners can put two rows of markers only a few pixels apart.
// Place labels separately from their exact connection points on the ground.
export function surveyPins(
  view: SurveyView,
  zones: Zone[],
  ratio: number,
  only?: number,
) {
  const placed: (Point & { index: number; target: Point })[] = [];
  zones.forEach((zone, index) => {
    const corners = zone.outline;
    if ((only !== undefined && only !== index) || !corners?.length) return;
    const center = corners.reduce(
      (p, v) => ({
        x: p.x + v.x / corners.length,
        y: p.y + v.y / corners.length,
      }),
      { x: 0, y: 0 },
    );
    const target = view.locate(zone, center);
    if (target.x < 0 || target.x > view.w || target.y < 0 || target.y > view.h)
      return;
    const margin = 19 * ratio;
    const x = Math.min(view.w - margin, Math.max(margin, target.x));
    const yTop = 65 * ratio,
      yBottom = view.h - margin;
    const offsets = Array.from({ length: 6 }, (_, i) => 38 * (i + 1)).flatMap(
      (d) => [-d, d],
    );
    const y = offsets
      .map((n) => Math.max(yTop, Math.min(yBottom, target.y + n * ratio)))
      .find((y) =>
        placed.every(
          (other) => Math.hypot(other.x - x, other.y - y) >= 37 * ratio,
        ),
      );
    if (y !== undefined) placed.push({ index, target, x, y });
  });
  return placed;
}
