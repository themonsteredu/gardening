import { it, expect } from "vitest";
import { clusterGardenPixels, analyzeGardenColors } from "./garden-colors";

it("learns material colors while ignoring transparent background and weighting partial pixels", () => {
  const pixels = new Uint8ClampedArray([
    0, 120, 0, 255, 0, 130, 0, 255, 255, 0, 0, 128, 255, 255, 255, 0,
  ]);
  expect(clusterGardenPixels(pixels, 2)).toEqual([
    { name: "초록", hex: "#007d00", percent: 80 },
    { name: "빨강", hex: "#ff0000", percent: 20 },
  ]);
});
it("returns stable swatches without hallucinating extra colors or losing percentage points", () => {
  const pixels = new Uint8ClampedArray([
    255, 0, 0, 255, 0, 0, 255, 255, 255, 255, 0, 255,
  ]);
  const colors = clusterGardenPixels(pixels, 5);
  expect(colors.map((p) => p.name)).toEqual(["빨강", "파랑", "노랑"]);
  expect(colors.reduce((acc, p) => acc + p.percent, 0)).toBe(100);
  expect(clusterGardenPixels(pixels, 5)).toEqual(colors);
  expect(clusterGardenPixels(new Uint8ClampedArray([123, 10, 20, 0]))).toEqual(
    [],
  );
});
it("handles empty designs before touching browser image APIs", async () => {
  expect(
    await analyzeGardenColors(
      { place: 2, mood: 1, x: 0, y: 0, w: 1, h: 1, items: [] },
      true,
    ),
  ).toEqual([]);
});
