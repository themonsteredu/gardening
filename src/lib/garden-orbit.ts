import { groundY, expandPlan } from "./campus-tour";
import { clamp, type Plan } from "./florist";

// Coordinates of the six teaching beds in the local axes of CampusLocator's
// building group. The oblique photos are illustrations, not surveyed locations.
export const gardenBeds = [
  [32, -60, 146, -38],
  [311, -74, 378, -41],
  [-13, -169, 7, -69],
  [2, 45, 98, 76],
  [110, 46, 169, 78],
  [200, 46, 293, 78],
] as const;
export type OrbitItem = {
  kind: number;
  x: number;
  z: number;
  size: number;
  rotation: number;
  place: number;
};
export type OrbitCamera = {
  width: number;
  height: number;
  angle: number;
  elevation: number;
  scale: number;
  x: number;
  y: number;
  z: number;
  /** Eye-to-target distance. The canvas renderer uses parallel rays if omitted. */
  distance?: number;
  /** Only the focused bed may cut away foreground buildings. */
  editBed?: number;
};
export const normalizeAngle = (angle: number) => ((angle % 360) + 360) % 360;
export const viewForBed = (i: number) => (i === 2 ? 90 : i >= 3 ? 180 : 0);
export function centerOfBed(place: number) {
  const [x, z, right, bottom] = gardenBeds[place];
  return { x: (x + right) / 2, z: (z + bottom) / 2 };
}
export function mapGarden(plan: Plan): OrbitItem[] {
  const p = expandPlan(plan),
    [left, top, right, bottom] = gardenBeds[p.place];
  return p.items.map((item) => {
    const horizon = groundY(p.place, item.x);
    const depth = clamp((item.y - horizon) / (1 - horizon));
    let u = item.x,
      v = depth;
    if (p.place <= 1) {
      u = 1 - item.x;
      v = 1 - depth;
    }
    if (p.place === 2) {
      u = depth;
      v = 1 - item.x;
    }
    return {
      kind: item.kind,
      place: p.place,
      rotation: item.rotation ?? 0,
      x: left + (right - left) * u,
      z: top + (bottom - top) * v,
      size:
        item.size * (p.place === 2 ? 56 : Math.max(42, (right - left) * 0.58)),
    };
  });
}
export function orbitCamera(
  width: number,
  height: number,
  angle: number,
  elevation: number,
  zoom: number,
  focus: number,
): OrbitCamera {
  const whole = focus < 0;
  const pos = whole ? { x: 186, z: -50 } : centerOfBed(focus);
  const scale = whole
    ? Math.min(
        width / 604,
        height /
          Math.max(465, 605 * Math.sin((elevation * Math.PI) / 180) + 28),
      ) * zoom
    : Math.min(width / 162, height / 118) * zoom;
  return {
    width,
    height,
    angle: normalizeAngle(angle),
    elevation,
    scale,
    ...pos,
    y: whole ? 10 : 8,
  };
}
export function projectOrbit(
  view: OrbitCamera,
  x: number,
  y: number,
  z: number,
) {
  const a = (view.angle * Math.PI) / 180,
    e = (view.elevation * Math.PI) / 180;
  const dx = x - view.x,
    dy = y - view.y,
    dz = z - view.z;
  const d = dx * Math.sin(a) - dz * Math.cos(a);
  const depth = d * Math.cos(e) + dy * Math.sin(e);
  const scale =
    view.distance === undefined
      ? view.scale
      : (view.scale * view.distance) / (view.distance - depth);
  return {
    x: view.width / 2 + (-dx * Math.cos(a) - dz * Math.sin(a)) * scale,
    y: view.height / 2 + (d * Math.sin(e) - dy * Math.cos(e)) * scale,
    depth,
    scale,
  };
}

// Campus-local footprints followed by the lower and upper edges of the
// obstructing geometry. Sight lines beneath the raised link remain open.
const buildings = {
  main: [0, 0, 359, 40, 0, 41],
  annex: [115, 89, 305, 128, 0, 53],
  gym: [305, -181, 377, -77, 0, 46],
  link: [175, 40, 191, 89, 13, 26],
  canopy: [20, -36, 328, -17, 12, 17],
} as const;

/** Test rays from nine points inside the active bed toward the eye. */
export function isCutaway(view: OrbitCamera, block: keyof typeof buildings) {
  if (view.editBed === undefined || !gardenBeds[view.editBed]) return false;
  const [x0, z0, x1, z1] = gardenBeds[view.editBed];
  const [left, back, right, front, low, high] = buildings[block];
  const a = (view.angle * Math.PI) / 180;
  const e = (view.elevation * Math.PI) / 180;
  const sx = Math.sin(a) * Math.cos(e),
    sz = -Math.cos(a) * Math.cos(e);
  const sy = Math.sin(e);
  const D = view.distance;
  // A ray starts at the planting surface. Intersect its vertical interval
  // with the two horizontal slabs, stopping at the perspective eye.
  const dy = D === undefined ? sy : view.y + D * sy - 1.1;
  if (!(dy > 0)) return false;
  const start = Math.max(0, (low - 1.1) / dy);
  const end = Math.min(D === undefined ? Infinity : 1, (high - 1.1) / dy);
  if (start >= end) return false;
  for (const u of [0.04, 0.5, 0.96]) {
    const x = x0 + (x1 - x0) * u;
    const dx = D === undefined ? sx : view.x + D * sx - x;
    let from = start,
      to = end;
    if (Math.abs(dx) < 1e-9) {
      if (x < left || x > right) continue;
    } else {
      from = Math.max(from, ((dx > 0 ? left : right) - x) / dx);
      to = Math.min(to, ((dx > 0 ? right : left) - x) / dx);
      if (from >= to) continue;
    }
    for (const v of [0.04, 0.5, 0.96]) {
      const z = z0 + (z1 - z0) * v;
      const dz = D === undefined ? sz : view.z + D * sz - z;
      if (Math.abs(dz) < 1e-9) {
        if (z >= back && z <= front) return true;
        continue;
      }
      const enter = ((dz > 0 ? back : front) - z) / dz;
      const leave = ((dz > 0 ? front : back) - z) / dz;
      if (Math.max(enter, from) < Math.min(leave, to)) return true;
    }
  }
  return false;
}
