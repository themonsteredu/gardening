import { it, expect } from "vitest";
import { tourZones, sceneUrl, itemScale } from "./campus-tour";
import { fits, zonesSchema } from "./florist";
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
