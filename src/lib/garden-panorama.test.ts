import { it, expect } from "vitest";
import sharp from "sharp";
import {
  wrapYaw,
  viewport,
  backUrl,
  overlap,
  backOverlap,
  photoFov,
} from "./garden-panorama";
import { sceneUrl } from "./campus-tour";

it("retains the entire garden after full turns in either direction", () => {
  expect(wrapYaw(-20)).toBe(340);
  for (const angle of [-720, 0, 360, 720]) {
    expect(viewport(angle)).toMatchObject({ start: 0, first: 1672, rest: 0 });
  }
});

it("scrolls continuously across both joins, including the reported 306° view", () => {
  const { total } = viewport(0);
  expect(viewport(photoFov).start).toBe(1672);
  expect(viewport(306).rest).toBeGreaterThan(0);
  for (let a = 0; a < 360; a++) {
    const { start, first, rest } = viewport(a);
    expect(first + rest).toBe(1672);
    expect(start + first).toBeLessThanOrEqual(total);
    if (rest) expect(start + first).toBe(total);
    const step = (viewport(a + 1).start - start + total) % total;
    expect(Math.abs(step - total / 360)).toBeLessThan(1);
  }
});

// A loop can match at 0° and 360° while cutting a building in half during a
// drag. Check the actual photographic overlaps on both sides of every site.
it.each([0, 1, 2, 3, 4, 5])(
  "shares the same scene landmarks at both ends of site %i",
  async (place) => {
    const front = sharp("public" + sceneUrl(place));
    const rear = sharp("public" + backUrl(place).split("?")[0]);
    const { width: w, height: h } = await front.metadata();
    const { width: b, height: k } = await rear.metadata();
    expect([w, h, b, k]).toEqual([1672, 941, 2172, 724]);
    for (const left of [false, true]) {
      const downsample = (
        img: typeof front,
        x: number,
        width: number,
        height: number,
      ) =>
        img
          .clone()
          .extract({ left: x, top: 0, width, height })
          .resize(18, 40, { fit: "fill" })
          .removeAlpha()
          .raw()
          .toBuffer();
      const [a, z] = await Promise.all([
        downsample(front, left ? 0 : w - overlap, overlap, h),
        downsample(rear, left ? b - backOverlap : 0, backOverlap, k),
      ]);
      const mean = a.reduce((n, v, i) => n + Math.abs(v - z[i]), 0) / a.length;
      expect(mean).toBeLessThan(20);
    }
  },
);
