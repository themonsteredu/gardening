import { it, expect } from "vitest";
import {
  wrapYaw,
  rayAngle,
  photoSample,
  photoFov,
  backCrop,
} from "./garden-panorama";
it("retains the original framing and ground positions after full rotations", () => {
  for (let i = 0; i <= 100; i++) {
    const x = i / 100;
    for (const turn of [-720, 0, 360]) {
      const p = photoSample(turn + rayAngle(x));
      expect(p.front).toBe(true);
      expect(p.u).toBeCloseTo(x, 9);
    }
  }
});
it("continues from right to left through the opposite view", () => {
  expect(wrapYaw(-20)).toBe(340);
  expect(photoSample(180)).toEqual({ front: false, u: 0.5 });
  expect(photoSample(photoFov / 2 + 0.001).u).toBeCloseTo(0, 4);
  expect(photoSample(-photoFov / 2 - 0.001).u).toBeCloseTo(1, 4);
  for (let p = 0; p < 6; p++) {
    let previous = 0;
    for (let i = 0; i <= 100; i++) {
      const { x, y, height } = backCrop(p, i / 100);
      expect(x).toBeGreaterThan(previous);
      expect(x).toBeLessThanOrEqual(1);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y + height).toBeLessThanOrEqual(1.00001);
      previous = x;
    }
  }
});
