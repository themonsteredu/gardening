import { expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import {
  groundAnchor,
  groundFrame,
  groundY,
  onGround,
  tourZones,
} from "./campus-tour";
import {
  gardenBeds,
  isCutaway,
  mapGarden,
  orbitCamera,
  projectOrbit,
} from "./garden-orbit";
import { bedPolygon, hitOrbitItem, orbitToGarden } from "./garden-orbit-edit";
import { fits, type Plan } from "./florist";

const tree = { kind: 0, x: 0.5, y: 0.9, size: 0.4 };
const plan: Plan = { ...groundFrame, place: 5, mood: 0, items: [tree] };
const view = orbitCamera(1200, 700, 180, 70, 1.25, 5);

it("round-trips photo positions on all six beds throughout a full orbit", () => {
  for (const place of gardenBeds.keys()) {
    const items = [0, 0.12, 0.47, 0.74, 1].map((x) => ({
      ...tree,
      x,
      y: groundY(place, x) * (1 - x) + x,
    }));
    const marks = mapGarden({ ...plan, place, items });
    expect(marks).toHaveLength(items.length);
    for (let angle = 0; angle <= 360; angle += 15) {
      const camera = orbitCamera(
        840,
        540,
        angle,
        20 + (angle % 65),
        1.4,
        angle % 2 ? place : -1,
      );
      marks.forEach((mark, i) => {
        const p = projectOrbit(camera, mark.x, 1.1, mark.z);
        const photo = orbitToGarden(camera, place, p)!;
        expect(photo.x).toBeCloseTo(items[i].x, 9);
        expect(photo.y).toBeCloseTo(items[i].y, 9);
        expect(onGround(place, photo)).toBe(true);
      });
    }
  }
});

it("draws the same corners used for placement, rejects taps outside, and clamps drags to edges", () => {
  for (const [place, [l, t, r, b]] of gardenBeds.entries()) {
    const camera = orbitCamera(900, 500, 270, 80, 1, place);
    const polygon = bedPolygon(camera, place);
    expect(polygon).toHaveLength(4);
    for (const corner of polygon) {
      const p = orbitToGarden(camera, place, corner)!;
      expect(onGround(place, p)).toBe(true);
      const zone = tourZones[place];
      // A bed corner is a soil landmark, not a corner of the photograph.
      expect(
        zone.outline!.some(
          (v) =>
            Math.hypot(
              zone.x + v.x * zone.w - p.x,
              zone.y + v.y * zone.h - p.y,
            ) < 1e-9,
        ),
      ).toBe(true);
    }
    const off = projectOrbit(camera, l - 8, 1.1, b + 1);
    expect(orbitToGarden(camera, place, off)).toBeNull();
    const dragged = orbitToGarden(camera, place, off, true)!;
    const [mark] = mapGarden({
      ...plan,
      place,
      items: [{ ...tree, ...dragged }],
    });
    expect(mark.x).toBeCloseTo(l);
    expect(mark.z).toBeCloseTo(b);
    expect(
      orbitToGarden(camera, place, projectOrbit(camera, r + 1, 1.1, t)),
    ).toBeNull();
  }
});

it("tracks the root, rotated crown, sprite size, and touch radius", () => {
  const [mark] = mapGarden(plan);
  const root = projectOrbit(view, mark.x, 1.1, mark.z);
  const distance = view.scale * mark.size * (groundAnchor(tree.kind) - 0.5);
  for (const rotation of [0, 90, 115, 180, 270, 348, 360]) {
    const radians = (rotation * Math.PI) / 180;
    const rotated = { ...plan, items: [{ ...tree, rotation }] };
    const center = {
      x: root.x + distance * Math.sin(radians),
      y: root.y - distance * Math.cos(radians),
    };
    expect(hitOrbitItem(view, rotated, center, 2)).toBe(0);
    expect(hitOrbitItem(view, rotated, root, 0)).toBe(0);
    expect(
      hitOrbitItem(
        view,
        { ...plan, items: [{ ...tree, rotation, size: 0.1 }] },
        center,
        2,
      ),
    ).toBe(-1);
  }
  const below = { x: root.x, y: root.y + 8 };
  expect(hitOrbitItem(view, plan, below, 7)).toBe(-1);
  expect(hitOrbitItem(view, plan, below, 9)).toBe(0);
});

it("selects the foreground plant after rotating and isolates gravel from other tools", () => {
  const overlap = {
    ...plan,
    items: [tree, { ...tree, y: 0.92 }, { ...tree, kind: 18 }],
  };
  const [mark] = mapGarden(overlap);
  for (const angle of [0, 180]) {
    const camera = { ...view, angle };
    const root = projectOrbit(camera, mark.x, 1.1, mark.z);
    const center = { x: root.x, y: root.y - 0.4 * mark.size * camera.scale };
    expect(hitOrbitItem(camera, overlap, center, 6)).toBe(angle === 0 ? 0 : 1);
    expect(hitOrbitItem(camera, overlap, root, 6, true)).toBe(2);
    expect(hitOrbitItem(camera, plan, root, 6, true)).toBe(-1);
  }
});

it("does not produce placements with a degenerate camera, unknown zone or invalid input", () => {
  const point = { x: 20, y: 30 };
  for (const camera of [
    { ...view, scale: 0 },
    { ...view, width: 0 },
    { ...view, elevation: 1e-14 },
    { ...view, angle: NaN },
  ]) {
    expect(orbitToGarden(camera, 5, point, true)).toBeNull();
    expect(hitOrbitItem(camera, plan, point, 10)).toBe(-1);
    expect(bedPolygon(camera, 5)).toEqual([]);
  }
  expect(orbitToGarden(view, 6, point, true)).toBeNull();
  expect(orbitToGarden(view, 1, { x: Infinity, y: 0 }, true)).toBeNull();
  expect(bedPolygon(view, -1)).toEqual([]);
});

it.each([210, 690])(
  "tracks WebGL placement and hit positions through a full perspective turn at %i",
  (distance) => {
    for (const place of gardenBeds.keys()) {
      const item = { ...tree, x: 0.14, y: 0.95, rotation: 90 };
      const design = { ...plan, place, items: [item] };
      const [mark] = mapGarden(design);
      for (let angle = 0; angle <= 360; angle += 15) {
        const cam = {
          ...orbitCamera(
            960,
            560,
            angle,
            20 + (angle % 65),
            1.35,
            distance === 210 ? place : -1,
          ),
          distance,
        };
        const camera = new PerspectiveCamera(
          (360 / Math.PI) * Math.atan(cam.height / (2 * distance * cam.scale)),
          cam.width / cam.height,
          1,
          2400,
        );
        const a = (cam.angle * Math.PI) / 180,
          e = (cam.elevation * Math.PI) / 180;
        camera.position.set(
          cam.x + distance * Math.sin(a) * Math.cos(e),
          cam.y + distance * Math.sin(e),
          cam.z - distance * Math.cos(a) * Math.cos(e),
        );
        camera.lookAt(cam.x, cam.y, cam.z);
        camera.updateMatrixWorld();
        const screen = new Vector3(mark.x, 1.1, mark.z).project(camera);
        const root = projectOrbit(cam, mark.x, 1.1, mark.z);
        expect(root.x).toBeCloseTo(((1 + screen.x) * cam.width) / 2, 8);
        expect(root.y).toBeCloseTo(((1 - screen.y) * cam.height) / 2, 8);
        const pos = orbitToGarden(cam, place, root)!;
        expect(pos.x).toBeCloseTo(item.x, 9);
        expect(pos.y).toBeCloseTo(item.y, 9);
        const x =
          root.x + mark.size * root.scale * (groundAnchor(item.kind) - 0.5);
        expect(hitOrbitItem(cam, design, { x, y: root.y }, 0)).toBe(0);
        const gravel = { ...design, items: [{ ...item, kind: 18 }] };
        expect(
          hitOrbitItem(
            cam,
            gravel,
            projectOrbit(cam, mark.x, 0.68, mark.z),
            0,
            true,
          ),
        ).toBe(0);
      }
    }
  },
);

it("rejects invalid perspective cameras and picks above the horizon", () => {
  for (const distance of [0, -5, NaN, Infinity, 210]) {
    const cam = { ...view, distance, elevation: 20 };
    expect(orbitToGarden(cam, 5, { x: 600, y: -5000 }, true)).toBeNull();
  }
});

it.each([undefined, 210])(
  "only hides buildings between the camera and a focused bed at distance %s",
  (distance) => {
    const rear = { ...orbitCamera(900, 500, 180, 37, 1, 5), distance };
    expect(isCutaway(rear, "annex")).toBe(false);
    const focused = { ...rear, editBed: 5 };
    expect(isCutaway(focused, "annex")).toBe(true);
    expect(isCutaway(focused, "main")).toBe(false);
    expect(isCutaway({ ...focused, angle: 0 }, "main")).toBe(true);
    expect(isCutaway({ ...focused, angle: 0 }, "annex")).toBe(false);
    expect(isCutaway({ ...focused, elevation: 85 }, "annex")).toBe(false);
    const front = {
      ...orbitCamera(900, 500, 0, 30, 1, 0),
      distance,
      editBed: 0,
    };
    expect(isCutaway(front, "canopy")).toBe(false);
    expect(isCutaway(front, "main")).toBe(false);
    expect(isCutaway({ ...front, angle: 180 }, "canopy")).toBe(true);
    const gym = { ...orbitCamera(900, 500, 0, 30, 1, 1), distance, editBed: 1 };
    expect(isCutaway(gym, "gym")).toBe(true);
  },
);

it("keeps every 3D planting point on photo soil, including the borders of oblique beds", () => {
  for (const [place, [left, top, right, bottom]] of gardenBeds.entries()) {
    const camera = {
      ...orbitCamera(1024, 640, 26, 35, 1, place),
      distance: 185,
    };
    const zone = tourZones[place];
    for (let i = 0; i <= 10; i++)
      for (let j = 0; j <= 10; j++) {
        const x = left + ((right - left) * i) / 10,
          z = top + ((bottom - top) * j) / 10;
        const p = orbitToGarden(
          camera,
          place,
          projectOrbit(camera, x, 1.1, z),
        )!;
        expect(onGround(place, p)).toBe(true);
        expect(
          fits(zone, {
            x: (p.x - zone.x) / zone.w,
            y: (p.y - zone.y) / zone.h,
            size: 0,
          }),
        ).toBe(true);
        const [root] = mapGarden({
          ...plan,
          place,
          items: [{ ...tree, ...p }],
        });
        expect(root.x).toBeCloseTo(x, 9);
        expect(root.z).toBeCloseTo(z, 9);
      }
  }
});

it("separates the two front pines in C and places both above the curb", () => {
  const cam = orbitCamera(900, 500, 90, 58, 1, 2);
  const [l, t, r, b] = gardenBeds[2];
  const pines = [0.44, 0.5].map(
    (f) =>
      orbitToGarden(
        cam,
        2,
        projectOrbit(cam, l + 0.975 * (r - l), 1.1, b - (b - t) * f),
      )!,
  );
  expect(pines[0].x).toBeLessThan(pines[1].x - 0.04);
  for (const p of pines) {
    expect(p.y * 338).toBeGreaterThan(304);
    expect(p.y * 338).toBeLessThan(317);
  }
});

it("keeps a photo placement on the paved side of F without moving its root", () => {
  const paving = { ...tree, x: 0.89, y: 0.81 };
  const saved = { ...plan, items: [paving] };
  const [root] = mapGarden(saved);
  expect(root.x).toBeGreaterThan(gardenBeds[5][2]);
  const pixel = projectOrbit(view, root.x, 1.1, root.z);
  expect(hitOrbitItem(view, saved, pixel, 1)).toBe(0);
  expect(orbitToGarden(view, 5, pixel)?.x).toBeCloseTo(paving.x, 9);
  expect(orbitToGarden(view, 5, pixel)?.y).toBeCloseTo(paving.y, 9);
  expect(saved.items).toEqual([paving]);
});
