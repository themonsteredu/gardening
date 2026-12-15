import { expect, it } from "vitest";
import { groundAnchor, groundFrame, groundY, onGround } from "./campus-tour";
import {
  gardenBeds,
  mapGarden,
  orbitCamera,
  projectOrbit,
} from "./garden-orbit";
import { bedPolygon, hitOrbitItem, orbitToGarden } from "./garden-orbit-edit";
import { type Plan } from "./florist";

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
      expect(Math.min(p.x, 1 - p.x)).toBeCloseTo(0);
      expect(Math.min(p.y - groundY(place, p.x), 1 - p.y)).toBeCloseTo(0);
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
