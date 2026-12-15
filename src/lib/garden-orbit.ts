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
  return {
    x: view.width / 2 + (-dx * Math.cos(a) - dz * Math.sin(a)) * view.scale,
    y: view.height / 2 + (d * Math.sin(e) - dy * Math.cos(e)) * view.scale,
    depth: d * Math.cos(e) + dy * Math.sin(e),
  };
}
