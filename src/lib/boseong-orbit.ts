import { eyeLevelView } from "./school-walk";
import { walkPose } from "./boseong-walk";
import type { Plan, Point, Zone } from "./florist";
import {
  intersectsBuilding,
  normalizeAngle,
  type OrbitCamera,
  type OrbitItem,
} from "./garden-orbit";
import { unproject } from "./garden-orbit-edit";
import { projectOrbit } from "./garden-orbit";

import {
  footprints,
  world,
  heights,
  plots,
  boxOf,
  campusBorder,
  blockKeys,
  type XZ,
} from "./boseong-layout";

export const boseongBeds = plots.map(boxOf);
type Block = keyof typeof footprints;

// Project in the local axes of each building. Testing a large axis-aligned
// bounding box would hide the angled east wing even in front of the school.
const frames = Object.fromEntries(
  blockKeys.map((name) => {
    const corners = footprints[name];
    const [[ax, az], [bx, bz]] = corners;
    const angle = Math.atan2(bz - az, bx - ax);
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const local = ([x, z]: XZ): XZ => [x * c + z * s, z * c - x * s];
    const block = [...boxOf(corners.map(local)), 0, heights[name]] as const;
    return [
      name,
      { local, angle, block, areas: plots.map((ps) => boxOf(ps.map(local))) },
    ];
  }),
) as Record<
  Block,
  {
    local: (p: XZ) => XZ;
    angle: number;
    block: readonly [number, number, number, number, number, number];
    areas: typeof boseongBeds;
  }
>;

export function boseongCutaway(view: OrbitCamera, name: Block) {
  if (view.editBed === undefined) return false;
  const { local, angle, block, areas } = frames[name];
  const [x, z] = local([view.x, view.z]);
  return intersectsBuilding(
    { ...view, x, z, angle: view.angle - (angle * 180) / Math.PI },
    areas[view.editBed],
    block,
  );
}

// In a mixed batch, clipping the entire group would also remove trees and
// buildings behind the garden. Only clear the strip in front of its near
// edge, bounded on the left and right by the projected plot. Coordinates
// are signed plane distances in the ground (XZ) frame.
export function boseongSightline(view: OrbitCamera) {
  if (view.editBed === undefined) return;
  const a = (view.angle * Math.PI) / 180;
  const x = Math.sin(a),
    z = -Math.cos(a);
  const bed = plots[view.editBed];
  const depth = bed.map(([u, v]) => u * x + v * z);
  const across = bed.map(([u, v]) => u * z - v * x);
  return [
    [-x, -z, Math.max(...depth) + 0.5],
    [z, -x, -Math.max(...across) - 1],
    [-z, x, Math.min(...across) - 1],
  ] as const;
}

// Map a square to each slanted courtyard patch by bilinear interpolation.
// Solving the same map in reverse preserves the submitted photo coordinates.
function ground(site: number, u: number, v: number): XZ {
  const [a, b, c, d] = plots[site];
  const coord = (i: number) =>
    (1 - v) * (a[i] + u * (b[i] - a[i])) + v * (d[i] + u * (c[i] - d[i]));
  return [coord(0), coord(1)];
}

function parameter(site: number, x: number, z: number) {
  const [a, b, c, d] = plots[site];
  let u = 0.5,
    v = 0.5;
  for (let k = 0; k < 9; k++) {
    const [px, pz] = ground(site, u, v);
    const dx = x - px,
      dz = z - pz;
    if (Math.abs(dx) + Math.abs(dz) < 1e-10) break;
    const ex = c[0] - d[0] - b[0] + a[0],
      ez = c[1] - d[1] - b[1] + a[1];
    const ux = b[0] - a[0] + v * ex,
      uz = b[1] - a[1] + v * ez;
    const vx = d[0] - a[0] + u * ex,
      vz = d[1] - a[1] + u * ez;
    const det = ux * vz - uz * vx;
    if (Math.abs(det) < 1e-8) break;
    u += (dx * vz - dz * vx) / det;
    v += (dz * ux - dx * uz) / det;
  }
  return [u, v];
}

const scaleForPlot = plots.map(([a, b, c, d]) => {
  const dist = (p: XZ, q: XZ) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  return Math.min(dist(a, b) + dist(d, c), dist(a, d) + dist(b, c)) * 0.5;
});
const skyline = [
  ...campusBorder.map(([x, z]) => [x, 0, z]),
  ...blockKeys.flatMap((name) =>
    footprints[name].map(([x, z]) => [x, heights[name] + 3, z]),
  ),
];

export { fieldAngle, fieldPitch } from "./boseong-walk";
export function boseongFieldView(
  width: number,
  height: number,
  angle: number,
  pitch: number,
  zoom: number,
  perspective: boolean,
  metres = 0,
): OrbitCamera {
  const orientation = { width, height, angle: normalizeAngle(angle) };
  // Orthographic canvas cannot look up from the ground. Use an elevated
  // view of the same side of the pitch instead.
  if (!perspective) {
    const [x, z] = world(40, -17);
    return {
      ...orientation,
      x,
      z,
      y: 14,
      elevation: Math.min(82, Math.max(8, 21 + pitch)),
      scale: Math.min(width / 240, height / 125) * zoom,
    };
  }
  return eyeLevelView(width, height, angle, pitch, zoom, walkPose(metres));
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
  const whole = focus < 0;
  const [x, z] = whole ? [300, 268] : ground(focus, 0.5, 0.5);
  const view: OrbitCamera = {
    width: w,
    height: h,
    angle: normalizeAngle(angle),
    elevation: pitch,
    x,
    z,
    y: whole ? 9 : focus === 0 ? 6.6 : 3.6,
    scale: 1,
    ...(perspective
      ? { distance: whole ? 1260 : Math.max(86, scaleForPlot[focus] * 4.4) }
      : {}),
    ...(whole ? {} : { editBed: focus }),
  };
  const points = whole ? skyline : plots[focus].map(([x, z]) => [x, 1.1, z]);
  if (whole) {
    // Centre the uneven boundary in camera space, retaining the same lens
    // depth. The southern gate no longer pushes the teaching area to one side.
    const a = (view.angle * Math.PI) / 180,
      e = (view.elevation * Math.PI) / 180;
    const projected = points.map(([x, y, z]) => projectOrbit(view, x, y, z));
    const xs = projected.map((p) => p.x),
      ys = projected.map((p) => p.y);
    const right = (Math.min(...xs) + Math.max(...xs) - w) / 2;
    const down = (Math.min(...ys) + Math.max(...ys) - h) / 2;
    view.x += -Math.cos(a) * right + Math.sin(a) * Math.sin(e) * down;
    view.z += -Math.sin(a) * right - Math.cos(a) * Math.sin(e) * down;
    view.y -= Math.cos(e) * down;
  }
  let sx = 0,
    sy = 0;
  for (const [x, y, z] of points) {
    const p = projectOrbit(view, x, y, z);
    sx = Math.max(sx, Math.abs(p.x - w / 2));
    sy = Math.max(sy, Math.abs(p.y - h / 2));
  }
  const pad = whole ? 16 : 5;
  view.scale = Math.min(w / (2 * (sx + pad)), h / (2 * (sy + pad))) * zoom;
  return view;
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
    const [x, z] = ground(sites[place], 0.5, 0.5);
    return { x, z };
  };
  const map = (plan: Plan): OrbitItem[] => {
    const site = sites[plan.place];
    return plan.items.map((item) => {
      const p = transforms[plan.place](item, false);
      const [x, z] = ground(site, p.x, p.y);
      return {
        kind: item.kind,
        place: plan.place,
        rotation: item.rotation ?? 0,
        x,
        z,
        size: item.size * scaleForPlot[site],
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
    if (
      !constrain &&
      (hit.x < l - 1e-6 ||
        hit.z < t - 1e-6 ||
        hit.x > r + 1e-6 ||
        hit.z > b + 1e-6)
    )
      return null;
    const [x, y] = parameter(
      sites[place],
      Math.min(r, Math.max(l, hit.x)),
      Math.min(b, Math.max(t, hit.z)),
    );
    if (!constrain && (x < -1e-6 || x > 1.000001 || y < -1e-6 || y > 1.000001))
      return null;
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    const local = transforms[place]({ x: clamp(x), y: clamp(y) }, true);
    // Keep floating-point roundoff at an exact edge within the save schema.
    return { x: clamp(local.x), y: clamp(local.y) };
  };
  const outline = (view: OrbitCamera, place: number) =>
    plots[sites[place]].map(([x, z]) => projectOrbit(view, x, 1.1, z));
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
      i < 0 ? 150 : [162, 194, 208, 173, 210, 167][sites[i]],
    pitch: (i: number) => (i < 0 ? 36 : sites[i] === 0 ? 17 : 33),
  };
}
export type BoseongOrbit = ReturnType<typeof boseongOrbit>;
