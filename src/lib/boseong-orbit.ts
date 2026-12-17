import type { Plan, Point, Zone } from "./florist";
import {
  intersectsBuilding,
  normalizeAngle,
  type OrbitCamera,
  type OrbitItem,
} from "./garden-orbit";
import { unproject } from "./garden-orbit-edit";
import { projectOrbit } from "./garden-orbit";

// Local coordinates for the six teaching spaces, estimated from the map
// and shared reference photos. These are not measured school dimensions.
export const boseongBeds = [
  [173, 142, 257, 192],
  [296, 169, 378, 211],
  [264, 102, 342, 142],
  [382, 100, 484, 140],
  [463, 146, 525, 176],
  [530, 123, 572, 161],
] as const;
export const boseongBlocks = {
  main: [165, 38, 464, 90, 0, 38],
  gym: [36, 35, 147, 110, 0, 34],
} as const;

export function boseongCutaway(
  view: OrbitCamera,
  block: keyof typeof boseongBlocks,
) {
  return (
    view.editBed !== undefined &&
    intersectsBuilding(view, boseongBeds[view.editBed], boseongBlocks[block])
  );
}

export function boseongView(
  w: number,
  h: number,
  angle: number,
  pitch: number,
  zoom: number,
  focus: number,
  perspective: boolean,
): OrbitCamera {
  const rad = (angle * Math.PI) / 180;
  const tilt = (pitch * Math.PI) / 180;
  const whole = focus < 0;
  const [l, t, r, b] = whole ? [0, 0, 600, 315] : boseongBeds[focus];
  const c = Math.abs(Math.cos(rad)),
    s = Math.abs(Math.sin(rad));
  const width = (r - l) * c + (b - t) * s;
  const depth = (r - l) * s + (b - t) * c;
  const distance = whole ? 990 : Math.max(128, (r - l) * 2.4);
  const scale = whole
    ? Math.min(w / (width + 85), h / (depth * Math.sin(tilt) + 90))
    : Math.min(w / (width + 24), h / (depth * Math.sin(tilt) + 32));
  return {
    width: w,
    height: h,
    angle: normalizeAngle(angle),
    elevation: pitch,
    x: (l + r) / 2,
    z: (t + b) / 2,
    y: whole ? 15 : 6,
    scale: scale * zoom,
    ...(perspective ? { distance } : {}),
    ...(whole ? {} : { editBed: focus }),
  };
}

// Match each point on a photo's convex soil outline to the edge of the
// corresponding rectangular bed along the same ray. The inverse shares
// the exact same origin and works even for a teacher-edited outline.
function photoMapping(zone: Zone) {
  const ps = zone.outline!;
  const center = ps.reduce(
    (a, p) => ({ x: a.x + p.x / ps.length, y: a.y + p.y / ps.length }),
    { x: 0, y: 0 },
  );
  const edges = ps.map((a, i) => {
    const b = ps[(i + 1) % ps.length];
    const x = b.y - a.y,
      y = a.x - b.x;
    const distance = x * (a.x - center.x) + y * (a.y - center.y);
    return { x: x / distance, y: y / distance };
  });
  function convert(point: Point, reverse: boolean) {
    const cx = reverse ? 0.5 : center.x,
      cy = reverse ? 0.5 : center.y;
    const dx = point.x - cx,
      dy = point.y - cy;
    const square = 2 * Math.max(Math.abs(dx), Math.abs(dy));
    let polygon = 0;
    for (const edge of edges)
      polygon = Math.max(polygon, dx * edge.x + dy * edge.y);
    const f =
      square < 1e-12 ? 0 : reverse ? square / polygon : polygon / square;
    return {
      x: (reverse ? center.x : 0.5) + dx * f,
      y: (reverse ? center.y : 0.5) + dy * f,
    };
  }
  return convert;
}

export function boseongOrbit(zones: Zone[], sites: number[]) {
  const transforms = zones.map(photoMapping);
  const bounds = sites.map((site) => boseongBeds[site]);
  const center = (place: number) => {
    const [l, t, r, b] = bounds[place];
    return { x: (l + r) / 2, z: (t + b) / 2 };
  };
  const map = (plan: Plan): OrbitItem[] => {
    const [l, t, r, b] = bounds[plan.place];
    return plan.items.map((item) => {
      const p = transforms[plan.place](item, false);
      return {
        kind: item.kind,
        place: plan.place,
        rotation: item.rotation ?? 0,
        x: l + (r - l) * p.x,
        z: t + (b - t) * p.y,
        size: item.size * Math.min(r - l, b - t),
      };
    });
  };
  const pick = (
    view: OrbitCamera,
    place: number,
    p: Point,
    constrain = false,
  ) => {
    if (!view.scale) return null;
    const hit = unproject(view, p, 1.1);
    if (!hit) return null;
    const [l, t, r, b] = bounds[place];
    const x = (hit.x - l) / (r - l),
      y = (hit.z - t) / (b - t);
    if (!constrain && (x < 0 || x > 1 || y < 0 || y > 1)) return null;
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    return transforms[place]({ x: clamp(x), y: clamp(y) }, true);
  };
  const outline = (view: OrbitCamera, place: number) => {
    const [l, t, r, b] = bounds[place];
    return [
      [l, t],
      [r, t],
      [r, b],
      [l, b],
    ].map(([x, z]) => projectOrbit(view, x, 1.1, z));
  };
  return {
    zones,
    sites,
    bounds,
    center,
    map,
    pick,
    outline,
    names: zones.map((z) => z.name),
    angle: (i: number) =>
      i < 0 ? 164 : [161, 202, 157, 198, 159, 211][sites[i]],
    pitch: (i: number) => (i < 0 ? 48 : 34),
  };
}
export type BoseongOrbit = ReturnType<typeof boseongOrbit>;
