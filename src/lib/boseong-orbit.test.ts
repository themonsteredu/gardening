import { expect, it } from "vitest";
import { boseongBeds, boseongOrbit, boseongView } from "./boseong-orbit";
import { fits, type Plan, type Zone } from "./florist";
import { projectOrbit } from "./garden-orbit";
import { makeBoseongDraft } from "./scene-packs";
import { plots, footprints, field, type XZ } from "./boseong-layout";

function garden(zone: Zone, place: number): Plan {
  const { x, y, w, h } = zone;
  return {
    x,
    y,
    w,
    h,
    place,
    mood: 0,
    items: [
      { kind: 2, x: 0.5, y: 0.5, size: 0.2 },
      { kind: 0, x: 0.32, y: 0.62, size: 0.12, rotation: 73 },
      { kind: 1, x: 0.68, y: 0.37, size: 0.1, rotation: 188 },
    ],
  };
}

it("recovers the same photo positions through a full turn of every Boseong bed", () => {
  const { campus, zones } = makeBoseongDraft()!;
  const orbit = boseongOrbit(zones, campus.layout!.assignments);
  expect(zones).toHaveLength(6);
  for (const [place, zone] of zones.entries()) {
    const plan = garden(zone, place);
    const original = structuredClone(plan);
    const marks = orbit.map(plan);
    expect(marks).toHaveLength(plan.items.length);
    expect(plan.items.every((item) => fits(zone, item))).toBe(true);
    for (const perspective of [true, false]) {
      for (let yaw = 0; yaw <= 360; yaw += 30) {
        const whole = yaw % 60 !== 0;
        const view = boseongView(
          1024,
          576,
          yaw,
          18 + (yaw % 71),
          whole ? 1 : 1.35,
          whole ? -1 : place,
          perspective,
        );
        marks.forEach((mark, i) => {
          const pixel = projectOrbit(view, mark.x, 1.1, mark.z);
          const point = orbit.pick(view, place, pixel)!;
          expect(point.x).toBeCloseTo(original.items[i].x, 9);
          expect(point.y).toBeCloseTo(original.items[i].y, 9);
          expect(mark.rotation).toBe(original.items[i].rotation ?? 0);
        });
      }
    }
    expect(plan).toEqual(original);
  }
});

it("keeps photo, bed, outline and viewing angle together after reassignment", () => {
  const { campus, zones } = makeBoseongDraft()!;
  const reference = boseongOrbit(zones, campus.layout!.assignments);
  const sites = [4, 2, 5, 0, 1, 3];
  const assigned = sites.map((site) => zones[site]);
  const orbit = boseongOrbit(assigned, sites);
  for (const [place, site] of sites.entries()) {
    const plan = garden(assigned[place], place);
    const view = boseongView(850, 480, 142, 34, 1, site, true);
    expect(orbit.center(place)).toEqual(reference.center(site));
    expect(orbit.angle(place)).toBe(reference.angle(site));
    expect(orbit.outline(view, place)).toEqual(reference.outline(view, site));
    const expected = reference.map({ ...plan, place: site });
    orbit.map(plan).forEach((mark, i) => {
      expect(mark).toEqual({ ...expected[i], place });
      const pixel = projectOrbit(view, mark.x, 1.1, mark.z);
      const hit = orbit.pick(view, place, pixel)!;
      expect(hit.x).toBeCloseTo(plan.items[i].x, 9);
      expect(hit.y).toBeCloseTo(plan.items[i].y, 9);
    });
  }
});

it("rejects taps beyond each edge and constrains existing plants when dragged", () => {
  const { campus, zones } = makeBoseongDraft()!;
  const orbit = boseongOrbit(zones, campus.layout!.assignments);
  for (const [place, [l, t, r, b]] of boseongBeds.entries()) {
    const view = boseongView(940, 540, 225, 45, 1, place, true);
    const plan = garden(zones[place], place);
    const { x, z } = orbit.center(place);
    for (const [px, pz] of [
      [l - 2, z],
      [r + 2, z],
      [x, t - 2],
      [x, b + 2],
    ]) {
      const pixel = projectOrbit(view, px, 1.1, pz);
      expect(orbit.pick(view, place, pixel)).toBeNull();
      const edge = orbit.pick(view, place, pixel, true)!;
      const [mark] = orbit.map({
        ...plan,
        items: [{ ...plan.items[0], ...edge }],
      });
      const corners = plots[place];
      const onEdge = corners.some(([x, z], i) => {
        const [u, v] = corners[(i + 1) % 4];
        return (
          Math.abs((u - x) * (mark.z - z) - (v - z) * (mark.x - x)) < 1e-6 &&
          (mark.x - x) * (mark.x - u) + (mark.z - z) * (mark.z - v) < 1e-6
        );
      });
      expect(onEdge).toBe(true);
    }
  }
});

it("keeps each of the six teaching plots off the playing field and the mapped buildings", () => {
  function separated(a: XZ[], b: XZ[]) {
    return [a, b].some((poly) =>
      poly.some(([x, z], i) => {
        const [u, v] = poly[(i + 1) % poly.length];
        const dot = ([px, pz]: XZ) => (v - z) * px - (u - x) * pz;
        const as = a.map(dot),
          bs = b.map(dot);
        return (
          Math.max(...as) < Math.min(...bs) || Math.max(...bs) < Math.min(...as)
        );
      }),
    );
  }
  expect(plots).toHaveLength(6);
  for (const [i, plot] of plots.entries()) {
    for (const obstacle of [
      field,
      ...Object.values(footprints),
      ...plots.slice(i + 1),
    ]) {
      expect(separated(plot, obstacle), "plot " + i).toBe(true);
    }
  }
});

it("keeps the gym west of the field and the two wings angled toward one another", () => {
  const { gym, main, east, rear } = footprints;
  expect(Math.max(...gym.map((p) => p[0]))).toBeLessThan(
    Math.min(...field.map((p) => p[0])),
  );
  expect(main[1]).toEqual(east[0]);
  expect(main[1][1]).toBeLessThan(main[0][1]);
  expect(east[1][1]).toBeGreaterThan(east[0][1]);
  expect(Math.max(...rear.map((p) => p[1]))).toBeLessThan(
    Math.min(...main.map((p) => p[1])),
  );
});

it("preserves each corner of the slanted plots on the photo and back", () => {
  const { campus, zones } = makeBoseongDraft()!;
  const orbit = boseongOrbit(zones, campus.layout!.assignments);
  for (const [place, plot] of plots.entries()) {
    const view = boseongView(940, 540, 216, 51, 1, place, true);
    const plan = garden(zones[place], place);
    for (const [x, z] of plot) {
      const hit = orbit.pick(view, place, projectOrbit(view, x, 1.1, z));
      expect(hit).toBeTruthy();
      const [mark] = orbit.map({
        ...plan,
        items: [{ ...plan.items[0], ...hit! }],
      });
      expect(mark.x).toBeCloseTo(x, 8);
      expect(mark.z).toBeCloseTo(z, 8);
    }
  }
});
