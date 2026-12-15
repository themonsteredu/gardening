import { it, expect } from "vitest";
import { design, translateGarden } from "./florist";
import { DEMO_MINI_GARDEN_KIT } from "@/data/demo-mini-garden";
const plan = {
  x: 0.15,
  y: 0.3,
  w: 0.55,
  h: 0.4,
  mood: 1,
  place: 0,
  items: [
    { x: 0.1, y: 0.8, size: 0.35, kind: 0 },
    { x: 0.8, y: 0.4, size: 0.23, kind: 6 },
  ],
};
it("keeps the selected area inside the source image", () => {
  expect(design.safeParse(plan).success).toBe(true);
  expect(design.safeParse({ ...plan, x: 0.8 }).success).toBe(false);
  expect(
    design.safeParse({ ...plan, items: [{ ...plan.items[0], kind: 32 }] })
      .success,
  ).toBe(false);
});
it("transfers the tree and stone to corresponding sides of the jar with available materials", () => {
  const { objects, layers } = translateGarden(plan);
  expect(objects[0].x).toBeLessThan(50);
  expect(objects[1].x).toBeGreaterThan(50);
  for (const i of [...objects, ...layers])
    expect(
      DEMO_MINI_GARDEN_KIT.materials.some((m) => m.id === i.materialId),
    ).toBe(true);
});
