import { groundAnchor, groundY, isGroundPlan, onGround } from "./campus-tour";
import { clamp, isGravel, type Plan, type Point } from "./florist";
import {
  gardenBeds,
  mapGarden,
  projectOrbit,
  type OrbitCamera,
} from "./garden-orbit";

const rootHeight = 1.1;
const gravelHeight = 0.68;
const epsilon = 1e-9;
function usable(view: OrbitCamera, place: number) {
  return (
    Number.isInteger(place) &&
    Boolean(gardenBeds[place]) &&
    view.width > 0 &&
    view.height > 0 &&
    view.scale > epsilon &&
    (view.distance === undefined ||
      (Number.isFinite(view.distance) && view.distance > epsilon)) &&
    [
      view.width,
      view.height,
      view.scale,
      view.x,
      view.y,
      view.z,
      view.angle,
      view.elevation,
    ].every(Number.isFinite) &&
    Math.sin((view.elevation * Math.PI) / 180) > epsilon
  );
}

// Intersect the camera ray with the planting plane. A reciprocal distance
// of zero gives the parallel projection used by the canvas renderer.
function unproject(view: OrbitCamera, point: Point, height: number) {
  const a = (view.angle * Math.PI) / 180;
  const e = (view.elevation * Math.PI) / 180;
  const sin = Math.sin(e),
    cos = Math.cos(e);
  const invD = view.distance === undefined ? 0 : 1 / view.distance;
  const y = (point.y - view.height / 2) / view.scale;
  const dy = height - view.y;
  const denominator = sin + y * cos * invD;
  if (!(denominator > epsilon)) return null; // On or above the horizon.
  const factor = (sin - dy * invD) / denominator;
  if (!(factor > 0)) return null;
  const across = ((point.x - view.width / 2) / view.scale) * factor;
  const along = (y * (1 - dy * sin * invD) + dy * cos) / denominator;
  return {
    x: view.x - across * Math.cos(a) + along * Math.sin(a),
    z: view.z - across * Math.sin(a) - along * Math.cos(a),
  };
}

export function orbitToGarden(
  view: OrbitCamera,
  place: number,
  point: Point,
  constrain = false,
): Point | null {
  if (!usable(view, place)) return null;
  const world = unproject(view, point, rootHeight);
  if (!world) return null;
  const [left, top, right, bottom] = gardenBeds[place];
  const u = (world.x - left) / (right - left);
  const v = (world.z - top) / (bottom - top);
  if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
  if (
    !constrain &&
    (u < -epsilon || u > 1 + epsilon || v < -epsilon || v > 1 + epsilon)
  )
    return null;

  // Undo the two mirrored front beds and the quarter-turn along the fence.
  const x = clamp(place < 2 ? 1 - u : place === 2 ? 1 - v : u);
  const depth = clamp(place < 2 ? 1 - v : place === 2 ? u : v);
  const horizon = groundY(place, x);
  return { x, y: clamp(horizon + (1 - horizon) * depth) };
}

export function bedPolygon(view: OrbitCamera, place: number): Point[] {
  if (!usable(view, place)) return [];
  const [l, t, r, b] = gardenBeds[place];
  return [
    [l, t],
    [r, t],
    [r, b],
    [l, b],
  ].map(([x, z]) => {
    const p = projectOrbit(view, x, rootHeight, z);
    return { x: p.x, y: p.y };
  });
}

export function hitOrbitItem(
  view: OrbitCamera,
  plan: Plan,
  point: Point,
  tolerance: number,
  gravel = false,
): number {
  if (
    !usable(view, plan.place) ||
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) ||
    !Number.isFinite(tolerance) ||
    tolerance < 0
  )
    return -1;
  // Avoid returning shifted indices if a malformed save would be filtered by expandPlan.
  if (isGroundPlan(plan) && plan.items.some((p) => !onGround(plan.place, p)))
    return -1;
  const ground = gravel ? unproject(view, point, gravelHeight) : null;
  if (gravel && !ground) return -1;
  let index = -1,
    bestDepth = -Infinity;
  let nearest = -1,
    nearestDistance = tolerance;
  mapGarden(plan).forEach((item, i) => {
    if (isGravel(item.kind) !== gravel) return;
    const p = projectOrbit(
      view,
      item.x,
      gravel ? gravelHeight : rootHeight,
      item.z,
    );
    if (!(p.scale > 0) || !Number.isFinite(p.scale)) return;
    const dx = point.x - p.x,
      dy = point.y - p.y;
    const distance = Math.hypot(dx, dy);
    if (distance <= nearestDistance) {
      nearest = i;
      nearestDistance = distance;
    }
    const anchor = groundAnchor(item.kind);
    const side = item.size * p.scale;
    if (!(side > 0) || !Number.isFinite(anchor)) return;
    let inside: boolean;
    if (ground) {
      // The gravel is a flat oval lying on the ground, not a billboard.
      inside =
        Math.hypot(
          (ground.x - item.x) / (0.5 * item.size),
          (ground.z - item.z) / (0.25 * item.size),
        ) <= 1;
    } else {
      // Undo clockwise rotation around the base of the camera-facing cutout.
      const rad = (item.rotation * Math.PI) / 180;
      const x = (dx * Math.cos(rad) + dy * Math.sin(rad)) / side;
      const y = (dy * Math.cos(rad) - dx * Math.sin(rad)) / side + anchor;
      // Omit empty corners and the transparent padding of wide cutouts.
      inside = Math.hypot(2 * x, (y - 0.5) / (anchor - 0.5)) <= 1 + epsilon;
    }
    // The nearest visible sprite wins. Equal depths favor the most recent mark.
    if (inside && p.depth >= bestDepth) {
      index = i;
      bestDepth = p.depth;
    }
  });
  return index >= 0 ? index : nearest;
}
