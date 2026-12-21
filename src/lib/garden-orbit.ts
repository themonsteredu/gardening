import { groundY, expandPlan, moveOnGround, tourZones } from "./campus-tour";
import { type Point, type Plan } from "./florist";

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
  /** Ground-level preview of the planted campus. */
  fieldWalk?: boolean;
};
export const normalizeAngle = (angle: number) => ((angle % 360) + 360) % 360;
export const viewForBed = (i: number) => (i === 2 ? 90 : i === 0 ? 0 : 180);
export function centerOfBed(place: number) {
  const [x, z, right, bottom] = gardenBeds[place];
  return { x: (x + right) / 2, z: (z + bottom) / 2 };
}
// The photo of each bed may crop one or two corners. Pair every vertex of
// its measured soil outline (campus-tour) with a position on the rectangle
// seen facing the bed. The gym faces the back of the school, as in its photo.
const bedEdges: [number, number][][] = [
  [
    [0, 0],
    [1, 0],
    [1, 0.2],
    [1, 1],
    [0.34, 1],
    [0, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [1, 0.4],
    [1, 1],
    [0, 1],
  ],
  [
    [0, 0.62],
    [0, 0],
    [1, 0],
    [1, 0.42],
    [1, 1],
    [0, 1],
  ],
  [
    [0, 0],
    [0.22, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  [
    [0, 0],
    [0.22, 0],
    [1, 0],
    [1, 1],
    [0, 1],
    [0, 0.8],
  ],
  [
    [0, 0],
    [0.8, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
];

const bedMaps = tourZones.map((zone, place) => {
  const photo = zone.outline!.map((p) => ({
    x: zone.x + p.x * zone.w,
    y: zone.y + p.y * zone.h,
  }));
  const bed = bedEdges[place].map(([x, y]) => {
    if (place === 0) return { x: 1 - x, y: 1 - y };
    if (place === 2) return { x: y, y: 1 - x };
    return { x, y };
  });
  const center = { x: zone.x + zone.w / 2, y: zone.y + zone.h / 2 };
  const mid = { x: 0.5, y: 0.5 };
  const [l, t, r, b] = gardenBeds[place];
  // Only the photo tool can deliberately reach across a path. Keep those
  // saved positions just past the matching edge in the 3D view. A bounded
  // extension prevents an off-axis photo from spilling onto another bed.
  const margin = (2 * 0.8) / Math.max(r - l, b - t);
  return { photo, bed, center, mid, margin };
});

// Corresponding triangles share a center and one outline edge. Barycentric
// interpolation works in either direction, including oblique and clipped views.
function transfer(place: number, p: Point, toPhoto: boolean): Point | null {
  const { photo, bed, center, mid, margin } = bedMaps[place];
  const src = toPhoto ? bed : photo,
    dst = toPhoto ? photo : bed;
  const origin = toPhoto ? mid : center,
    target = toPhoto ? center : mid;
  const dx = p.x - origin.x,
    dy = p.y - origin.y;
  for (let i = 0; i < src.length; i++) {
    const j = (i + 1) % src.length;
    const ax = src[i].x - origin.x,
      ay = src[i].y - origin.y,
      bx = src[j].x - origin.x,
      by = src[j].y - origin.y;
    const area = ax * by - ay * bx;
    const a = (dx * by - dy * bx) / area,
      b = (dy * ax - dx * ay) / area;
    if (a < -1e-9 || b < -1e-9) continue;
    const radius = a + b;
    let factor = 1;
    if (radius > 1) {
      const excess = radius - 1;
      if (toPhoto && excess >= margin) return null;
      const extension = toPhoto
        ? excess / (margin - excess)
        : (margin * excess) / (1 + excess);
      factor = (1 + extension) / radius;
    }
    return {
      x:
        target.x +
        factor * (a * (dst[i].x - target.x) + b * (dst[j].x - target.x)),
      y:
        target.y +
        factor * (a * (dst[i].y - target.y) + b * (dst[j].y - target.y)),
    };
  }
  return null;
}
export function bedToPhoto(place: number, p: Point) {
  const hit = transfer(place, p, true);
  if (
    !hit ||
    hit.x < -1e-9 ||
    hit.x > 1 + 1e-9 ||
    hit.y > 1 + 1e-9 ||
    hit.y < groundY(place, hit.x) - 1e-9
  )
    return null;
  return moveOnGround(place, hit);
}

export function mapGarden(plan: Plan): OrbitItem[] {
  const p = expandPlan(plan),
    [left, top, right, bottom] = gardenBeds[p.place];
  return p.items.map((item) => {
    const { x: u, y: v } = transfer(p.place, item, false)!;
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
  return intersectsBuilding(view, gardenBeds[view.editBed], buildings[block]);
}

export function intersectsBuilding(
  view: OrbitCamera,
  [x0, z0, x1, z1]: readonly [number, number, number, number],
  [left, back, right, front, low, high]: readonly [
    number,
    number,
    number,
    number,
    number,
    number,
  ],
) {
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
