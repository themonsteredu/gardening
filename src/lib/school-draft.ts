import type { DirectorySchool } from "./school-index";
import type { SchoolLocation } from "./school-location";
import type { schoolSatellite } from "./school-satellite";
import type { SchoolPhoto } from "./school-photo-discovery";
import type { CampusModel } from "./campus-model";
import { outlineZone, type Point, type Zone } from "./florist";

export type SchoolDraft = {
  school: DirectorySchool;
  location: SchoolLocation | null;
  satellite: Awaited<ReturnType<typeof schoolSatellite>>;
  photos: SchoolPhoto[];
  photoIndex: number;
  source: "stored" | "live" | "none" | "teacher";
  analyzed: boolean;
  photoNote: string;
  satelliteNote: string;
  campus: CampusModel;
  zones: Zone[];
  // Teacher-only input references. Student classes contain just the reviewed layout.
  spatial?: {
    inputs: number;
    excluded: number[];
    uploads: number[];
    sources: { view: number; url: string }[];
  };
  zoneMode: "preset" | "reference" | "ai" | "divided" | "manual";
};
type Area = { name: string; points: Point[] };
const letters = "ABCDEF";
export const emptyZones = (): Zone[] =>
  [...letters].map((letter) => ({
    name: letter + " 정원",
    x: 0,
    y: 0,
    w: 1,
    h: 1,
  }));
export function polygon(z: Zone) {
  return (
    z.outline?.map((p) => ({ x: z.x + p.x * z.w, y: z.y + p.y * z.h })) ?? []
  );
}
// Convex shapes may share a boundary, but never a patch of planting ground.
function intersects(a: Point[], b: Point[]) {
  const separates = (p: Point[], q: Point[]) =>
    p.some((start, i) => {
      const end = p[(i + 1) % p.length];
      const axis = (point: Point) =>
        (point.y - start.y) * (end.x - start.x) -
        (point.x - start.x) * (end.y - start.y);
      const x = p.map(axis),
        y = q.map(axis);
      return (
        Math.min(...x) >= Math.max(...y) - 1e-10 ||
        Math.min(...y) >= Math.max(...x) - 1e-10
      );
    });
  return !(separates(a, b) || separates(b, a));
}
export function overlappingZones(zones: Zone[]) {
  return zones.some(
    (z, i) =>
      z.outline &&
      zones
        .slice(i + 1)
        .some((v) => v.outline && intersects(polygon(z), polygon(v))),
  );
}
function split(z: Zone, axis: "x" | "y", fraction: number) {
  const clip = z[axis] + (axis === "x" ? z.w : z.h) * fraction;
  const shape = polygon(z);
  const pair = [1, -1].map((sign) => {
    const ps: Point[] = [];
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length];
      const d1 = sign * (a[axis] - clip),
        d2 = sign * (b[axis] - clip);
      if (d1 <= 1e-9) ps.push(a);
      if ((d1 < -1e-9 && d2 > 1e-9) || (d2 < -1e-9 && d1 > 1e-9)) {
        const t = d1 / (d1 - d2);
        ps.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
      }
    });
    return ps.length <= 12 ? outlineZone(z.name, ps) : undefined;
  });
  if (pair[0] && pair[1]) return [pair[0], pair[1]];
}
// Only subdivide within a verified polygon. Do not place default rectangles on the school.
export function prepareZones(areas: Area[], aspect = 1.8, target = 6) {
  const valid: Zone[] = [];
  for (const a of areas) {
    if (
      !a.points.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) ||
      a.points.length > 12
    )
      continue;
    const z = outlineZone(a.name.trim().slice(0, 30) || "화단", a.points);
    if (z && !valid.some((v) => intersects(polygon(v), a.points)))
      valid.push(z);
    if (valid.length === target) break;
  }
  const original = valid.length;
  while (valid.length < target) {
    const order = [...valid].sort((a, b) => b.w * b.h - a.w * a.h);
    const didSplit = order.some((z) => {
      const first = z.w * aspect > z.h ? "x" : "y";
      const second = first === "x" ? "y" : "x";
      const t = target - valid.length === 2 ? 1 / 3 : 0.5;
      const pair =
        split(z, first, t) ??
        split(z, first, 0.5) ??
        split(z, second, t) ??
        split(z, second, 0.5);
      if (!pair) return false;
      valid.splice(valid.indexOf(z), 1, ...pair);
      return true;
    });
    if (!didSplit) break;
  }
  const zones = emptyZones();
  valid
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .forEach((z, i) => {
      const matching = valid.filter((v) => v.name === z.name);
      zones[i] =
        matching.length > 1
          ? {
              ...z,
              name: z.name.slice(0, 27) + " " + (matching.indexOf(z) + 1),
            }
          : z;
    });
  return { zones, divided: valid.length > original };
}
export function subdivideZones(zones: Zone[]) {
  return prepareZones(
    zones
      .filter((v) => v.outline)
      .map((v) => ({ name: v.name, points: polygon(v) })),
  ).zones;
}
