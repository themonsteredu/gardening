import { expect, it } from "vitest";
import sharp from "sharp";
import type { LayoutAnalysis } from "./layout-vision";
import { reviewGround } from "./layout-ground";

const proposal = [
  { x: 0.03, y: 0.12 },
  { x: 0.96, y: 0.12 },
  { x: 0.96, y: 0.94 },
  { x: 0.03, y: 0.94 },
];
const model: LayoutAnalysis = {
  views: [{ index: 0, note: "교사동 앞", groundLine: 0.62, usable: true }],
  sites: [
    {
      name: "본관",
      photos: [0],
      x: 0.55,
      y: 0.48,
      certainty: "estimated",
      note: "계단 앞",
      areas: [{ name: "화단", points: proposal }],
    },
  ],
  satelliteNote: "",
  landmarks: [],
  summary: "",
  northUp: false,
};
async function fixture(bare: boolean) {
  const samples = Buffer.alloc(96 * 64 * 3, 185);
  if (bare)
    for (let row = 34; row < 64; row++)
      for (let col = 8; col < 105 - row / 2; col++)
        samples.set([136, 105, 81], 3 * (96 * row + col));
  const raw = await sharp(samples, {
    raw: { width: 96, height: 64, channels: 3 },
  })
    .png()
    .toBuffer();
  return "data:image/png;base64," + raw.toString("base64");
}
it("keeps the visible bare bed inside the proposal and away from walls and paving", async () => {
  const result = await reviewGround(model, [await fixture(true)]);
  const points = result.sites[0].areas[0].points;
  expect(points).toHaveLength(4);
  for (const p of points) {
    expect(p.y).toBeGreaterThan(0.52);
    expect(p.y).toBeLessThan(0.94);
    expect(p.x).toBeGreaterThan(8 / 96);
    expect(p.x).toBeLessThan((105 - p.y * 32) / 96);
  }
  expect(points[2].x).toBeLessThan(points[1].x);
});
it("asks for review when the model covers a wall and no soil is visible", async () => {
  const result = await reviewGround(model, [await fixture(false)]);
  expect(result.sites[0].areas).toEqual([]);
  expect(result.sites[0].note).toContain("직접 표시");
});
it("retains ordinary non-soil proposals and never infers new zones from colour", async () => {
  const data = await reviewGround(
    { ...model, views: [{ ...model.views[0], groundLine: 0.15 }] },
    [await fixture(false)],
  );
  expect(data.sites[0].areas[0].points).toEqual(proposal);
  const empty = await reviewGround(
    { ...model, sites: [{ ...model.sites[0], areas: [] }] },
    [await fixture(true)],
  );
  expect(empty.sites[0].areas).toEqual([]);
});
