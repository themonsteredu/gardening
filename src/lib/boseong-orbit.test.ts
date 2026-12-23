import { expect, it } from "vitest";
import {
  boseongFieldView,
  fieldAngle,
  fieldPitch,
  boseongBeds,
  boseongOrbit,
  boseongSightline,
  boseongView,
} from "./boseong-orbit";
import {
  defaultSize,
  design,
  fits,
  sizeLimit,
  type Plan,
  type Zone,
} from "./florist";
import { surveyDrop, surveyMove } from "./survey-orbit";
import { projectOrbit } from "./garden-orbit";
import { makeBoseongDraft } from "./scene-packs";
import {
  field, footprints, goalBases, markerFoot, plots, type XZ,
} from "./boseong-layout";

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

it("keeps the full crown of a tree planted along the rear of bed A", () => {
  const { zones } = makeBoseongDraft()!;
  const zone = zones[0];
  // The five root positions from the 164° view at minimum zoom.
  const row = [
    [0, 0.324, 0.197],
    [0, 0.351, 0.195],
    [10, 0.37, 0.187],
    [0, 0.456, 0.152],
    [10, 0.39, 0.174],
  ];
  for (const [kind, x, y] of row) {
    const tree = { kind, x, y, size: defaultSize(kind, true) };
    expect(tree.size).toBeGreaterThan(0.38);
    expect(fits(zone, tree)).toBe(true);
    expect(surveyDrop(zone, tree, true, true)).toEqual(tree);
    const grown = { ...tree, size: sizeLimit(kind, true) / 100 };
    expect(grown.size).toBe(1.2);
    expect(surveyDrop(zone, grown, true, true)).toEqual(grown);
    expect(fits(zone, { ...grown, size: 1.21 }, true)).toBe(false);
  }
});

it("allows an overhanging crown but stops the trunk at the soil boundary", () => {
  const zone = makeBoseongDraft()!.zones[0];
  const pine = { kind: 10, x: 0.39, y: 0.174, size: 1.2, rotation: 71 };
  const outside = { x: pine.x, y: 0 };
  expect(surveyDrop(zone, { ...pine, ...outside }, true, true)).toBeUndefined();
  const moved = surveyMove(zone, pine, outside, true);
  expect(moved).toMatchObject({ size: 1.2, rotation: 71 });
  expect(moved.y).toBeLessThan(pine.y);
  expect(fits(zone, moved, true)).toBe(true);
  expect(fits(zone, { ...moved, y: moved.y - 0.001 }, true)).toBe(false);
  expect(fits(zone, { ...moved, kind: 2, size: 0.6 }, true)).toBe(true);
});

it("preserves a resized pine's root and rotation through save and restore", () => {
  const { campus, zones } = makeBoseongDraft()!;
  const orbit = boseongOrbit(zones, campus.layout!.assignments);
  const tree = { kind: 10, x: 0.39, y: 0.174, size: 0.17, rotation: 71 };
  const plan = { ...garden(zones[0], 0), items: [tree] };
  const [before] = orbit.map(plan);
  const grown = { ...plan, items: [{ ...tree, size: 1.2 }] };
  const saved = design.parse(JSON.parse(JSON.stringify(grown)));
  expect(saved).toEqual(grown);
  const [after] = orbit.map(saved);
  expect(after).toMatchObject({ x: before.x, z: before.z, rotation: 71 });
  expect(after.size).toBeGreaterThan(before.size);
  const valid = (kind: number, size: number) =>
    design.safeParse({ ...plan, items: [{ ...tree, kind, size }] }).success;
  expect(valid(10, 1.21)).toBe(false);
  expect(valid(10, 0.09)).toBe(false);
  for (const kind of [2, 5, 6, 7, 18]) {
    expect(valid(kind, 0.6)).toBe(true);
    expect(valid(kind, 0.61)).toBe(false);
  }
});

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
      const flower = surveyMove(zones[place], plan.items[0], edge, true);
      const grown = { ...flower, size: 0.6 };
      expect(fits(zones[place], grown, true)).toBe(true);
      const saved = design.parse({ ...plan, items: [grown] });
      const [mark] = orbit.map(saved);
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

it("looks around from a fixed point on the track without moving the camera through a wall", () => {
  const start = boseongFieldView(970, 510, fieldAngle, fieldPitch, 1, true);
  const eye = (view: typeof start) => {
    const yaw = (view.angle * Math.PI) / 180;
    const pitch = (view.elevation * Math.PI) / 180;
    const horizontal = view.distance! * Math.cos(pitch);
    return [
      view.x + horizontal * Math.sin(yaw),
      view.y + view.distance! * Math.sin(pitch),
      view.z - horizontal * Math.cos(yaw),
    ];
  };
  for (const angle of [0, 93, 176, 270, 359])
    for (const pitch of [-45, 0, 54]) {
      const view = boseongFieldView(970, 510, angle, pitch, 1.35, true);
      eye(view).forEach((value, i) =>
        expect(value).toBeCloseTo(eye(start)[i], 6),
      );
      expect(view.editBed).toBeUndefined();
    }
  const schoolCorner = footprints.east[2];
  const projected = projectOrbit(start, schoolCorner[0], 0, schoolCorner[1]);
  expect(projected.x / start.width).toBeCloseTo(0.54, 1);
  expect(projected.y / start.height).toBeCloseTo(0.7, 1);
  // A corner alone cannot constrain the camera's location. The near goal
  // and the marker on the opposite side of the track have different depths.
  const goal = goalBases[0].map(([x, z]) => projectOrbit(start, x, 0, z));
  const midpoint = (goal[0].x + goal[1].x) / (2 * start.width);
  expect(midpoint).toBeGreaterThan(0.37);
  expect(midpoint).toBeLessThan(0.44);
  const stone = projectOrbit(start, markerFoot[0], 0, markerFoot[1]);
  expect(stone.x).toBeGreaterThan(projected.x);
  expect(stone.x / start.width).toBeLessThan(0.63);
  const canvas = boseongFieldView(970, 510, fieldAngle, fieldPitch, 1, false);
  expect(canvas.distance).toBeUndefined();
  expect(canvas.elevation).toBeGreaterThan(0);
});

it("only clears scenery in front of the active bed at every heading", () => {
  for (const [site, bed] of plots.entries()) {
    for (let yaw = 0; yaw < 360; yaw += 15) {
      const view = boseongView(960, 540, yaw, 17, 1, site, true);
      const strip = boseongSightline(view)!;
      const clipped = (x: number, z: number) =>
        strip.every(([nx, nz, offset]) => nx * x + nz * z + offset < 0);
      const a = (yaw * Math.PI) / 180;
      const dx = 50 * Math.sin(a),
        dz = -50 * Math.cos(a);
      expect(clipped(view.x + dx, view.z + dz)).toBe(true);
      expect(clipped(view.x - dx, view.z - dz)).toBe(false);
      expect(clipped(view.x + dx + dz, view.z + dz - dx)).toBe(false);
      for (const [x, z] of bed) expect(clipped(x, z)).toBe(false);
      for (const elevation of [22, 24, 27, 29]) {
        expect(boseongSightline({ ...view, elevation })).toEqual(strip);
      }
    }
  }
  const overview = boseongView(960, 540, 150, 36, 1, -1, true);
  expect(boseongSightline(overview)).toBeUndefined();
  const track = boseongFieldView(960, 540, fieldAngle, fieldPitch, 1, true);
  expect(boseongSightline(track)).toBeUndefined();
});
