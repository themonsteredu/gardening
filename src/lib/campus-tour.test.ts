import { it, expect } from "vitest";
import {
  tourZones,
  sceneUrl,
  itemScale,
  onGround,
  moveOnGround,
  groundAsset,
  groundAnchor,
  groundFrame,
  expandPlan,
  groundSize,
} from "./campus-tour";
import {
  fits,
  zonesSchema,
  design,
  elementCount,
  removeItem,
  palette,
  sections,
} from "./florist";
import sharp from "sharp";
it("uses six different full frames with plantable beds", async () => {
  expect(zonesSchema.parse(tourZones)).toHaveLength(6);
  expect(new Set(tourZones.map((_, i) => sceneUrl(i))).size).toBe(6);
  for (const [index, zone] of tourZones.entries()) {
    const meta = await sharp("public" + sceneUrl(index)).metadata();
    expect(meta.width).toBeGreaterThan(1400);
    expect(meta.width! / meta.height!).toBeCloseTo(16 / 9, 2);
    const grid = Array.from({ length: 19 }, (_, i) => (i + 1) / 20);
    expect(
      grid.some((x) => grid.some((y) => fits(zone, { x, y, size: 0.16 }))),
    ).toBe(true);
    expect(fits(zone, { x: 0, y: 0, size: 0.1 })).toBe(false);
  }
});
it("scales distant plants down without expanding the protected footprint", () => {
  const tree = { kind: 0, x: 0.5, y: 0.1, size: 0.4 };
  expect(itemScale(tree)).toBeLessThan(itemScale({ ...tree, y: 0.8 }));
  expect(itemScale({ ...tree, y: 1 })).toBeLessThanOrEqual(tree.size);
});

it("uses the base of the plant on the whole visible ground, including the rear pavement", () => {
  const paved = { x: 0.89, y: 0.81 };
  expect(onGround(5, paved)).toBe(true);
  const z = tourZones[5];
  expect(
    fits(z, { x: (paved.x - z.x) / z.w, y: (paved.y - z.y) / z.h, size: 0.1 }),
  ).toBe(false);
  for (const place of tourZones.keys()) {
    expect(onGround(place, { x: 0.5, y: 0.15 })).toBe(false);
    for (const x of [0, 0.25, 0.5, 0.9, 1]) {
      expect(onGround(place, { x, y: 0.99 })).toBe(true);
      expect(onGround(place, moveOnGround(place, { x, y: 0.01 }))).toBe(true);
    }
  }
  const original = {
    ...z,
    place: 5,
    mood: 0,
    items: [{ kind: 0, x: 0.62, y: 0.64, size: 0.26 }],
  };
  const converted = expandPlan(original);
  expect(converted).toMatchObject(groundFrame);
  expect(groundSize(converted.items[0])).toBeCloseTo(
    itemScale(original.items[0]) * z.h,
  );
  expect(expandPlan(converted)).toEqual(converted);
});
it("groups a gravel path for counting and removal after 50 other objects", () => {
  const stones = Array.from({ length: 50 }, (_, i) => ({
    kind: 16,
    x: 0.3 + i * 0.01,
    y: 0.83,
    size: 0.12,
  }));
  const path = stones.map((t) => ({ ...t, kind: 18, stroke: 2 }));
  const { items } = design.parse({
    ...groundFrame,
    place: 5,
    mood: 0,
    items: [...stones, ...path, { ...path[0], stroke: 3 }],
  });
  expect(elementCount(items)).toBe(52);
  expect(removeItem(items, 69)).toEqual([...stones, items.at(-1)]);
  expect(removeItem(items, 100)).toEqual([...stones, ...path]);
});
it("puts every material in one tab and ships its transparent asset", async () => {
  expect(sections.flatMap((t) => t.kinds).sort((a, b) => a - b)).toEqual([
    ...palette.keys(),
  ]);
  for (const k of palette.keys()) {
    const meta = await sharp("public" + groundAsset(k)).metadata();
    expect(meta.hasAlpha, palette[k][0]).toBe(true);
    expect(groundAnchor(k)).toBeGreaterThan(0);
    expect(groundAnchor(k)).toBeLessThanOrEqual(1);
  }
});
