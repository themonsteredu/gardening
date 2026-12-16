import { expect, it } from "vitest";
import { prepareZones, overlappingZones, subdivideZones } from "./school-draft";
import { zonesSchema } from "./florist";

const strip = {
  name: "본관 화단",
  points: [
    { x: 0.12, y: 0.66 },
    { x: 0.85, y: 0.62 },
    { x: 0.91, y: 0.79 },
    { x: 0.15, y: 0.87 },
  ],
};

it("keeps six class areas inside the observed planting bed, skipping duplicate polygons", () => {
  const { zones, divided } = prepareZones([strip, { ...strip, name: "중복" }]);
  expect(divided).toBe(true);
  expect(zonesSchema.safeParse(zones).success).toBe(true);
  expect(overlappingZones(zones)).toBe(false);
  expect(new Set(zones.map((z) => z.name)).size).toBe(6);
  for (const zone of zones) {
    expect(zone.outline).toBeDefined();
    expect(zone.x).toBeGreaterThanOrEqual(0.12);
    expect(zone.y).toBeGreaterThanOrEqual(0.62);
    expect(zone.x + zone.w).toBeLessThanOrEqual(0.910001);
    expect(zone.y + zone.h).toBeLessThanOrEqual(0.870001);
  }
  expect(overlappingZones([zones[0], zones[0]])).toBe(true);
});
it("leaves gaps unmarked instead of inventing planting space", () => {
  const { zones } = prepareZones([
    { ...strip, points: [] },
    {
      ...strip,
      points: [
        { x: 0, y: 0 },
        { x: 2, y: 1 },
        { x: 0, y: 1 },
      ],
    },
  ]);
  expect(subdivideZones(zones).filter((z) => z.outline)).toHaveLength(0);
  const tiny = prepareZones([
    {
      ...strip,
      points: [
        { x: 0, y: 0 },
        { x: 0.035, y: 0 },
        { x: 0, y: 0.035 },
      ],
    },
  ]);
  expect(tiny.zones.filter((z) => z.outline)).toHaveLength(1);
});
