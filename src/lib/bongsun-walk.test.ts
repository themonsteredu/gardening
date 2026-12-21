import { expect, it } from "vitest";
import { bongsunWalk, bongsunFieldView } from "./bongsun-walk";
import { centerOfBed, projectOrbit } from "./garden-orbit";

it("keeps the Bongsun walk on the sand away from the goal, stand and beds", () => {
  const { walkLength, walkPose, walkStops, fieldAngle, fieldPitch } =
    bongsunWalk;
  expect(walkStops).toHaveLength(5);
  expect(walkStops[0].at).toBe(0);
  expect(walkStops[4].at).toBe(walkLength);
  expect(walkPose(0)).toMatchObject({ angle: fieldAngle, pitch: fieldPitch });
  const step = walkLength / 400;
  let previous = walkPose(0);
  for (let i = 1; i <= 400; i++) {
    const pose = walkPose(i * step);
    expect(pose.x).toBeGreaterThan(12);
    expect(pose.x).toBeLessThan(254);
    expect(pose.z).toBeGreaterThan(-220);
    expect(pose.z).toBeLessThan(-64);
    const speed =
      Math.hypot(pose.x - previous.x, pose.z - previous.z) / (step * 3);
    expect(speed).toBeGreaterThan(0.85);
    expect(speed).toBeLessThan(1.15);
    expect(Math.abs(pose.angle - previous.angle)).toBeLessThan(1.5);
    previous = pose;
  }
});
it("turns in place and shows the front bed at the end of the walk", () => {
  const { walkPose, walkStops, walkLength } = bongsunWalk;
  for (const { at } of walkStops) {
    const { x, z } = walkPose(at);
    for (const angle of [0, 97, 180, 270, 359]) {
      const v = bongsunFieldView(1024, 540, angle, -15, 1.4, true, at);
      const e = (v.elevation * Math.PI) / 180;
      const a = (angle * Math.PI) / 180;
      const d = v.distance! * Math.cos(e);
      expect(v.x + d * Math.sin(a)).toBeCloseTo(x, 6);
      expect(v.z - d * Math.cos(a)).toBeCloseTo(z, 6);
      expect(v.y + v.distance! * Math.sin(e)).toBeCloseTo(5.15, 6);
      expect(v.editBed).toBeUndefined();
      expect(v.fieldWalk).toBe(true);
    }
  }
  const { angle, pitch } = walkPose(walkLength);
  const { x, z } = centerOfBed(0);
  for (const [w, h] of [
    [1024, 540],
    [358, 362],
  ]) {
    const v = bongsunFieldView(w, h, angle, pitch, 1, true, walkLength);
    const mark = projectOrbit(v, x, 0, z);
    expect(mark.scale).toBeGreaterThan(0);
    expect(Math.abs(mark.x / w - 0.5)).toBeLessThan(0.25);
    expect(Math.abs(mark.y / h - 0.5)).toBeLessThan(0.35);
  }
  expect(
    bongsunFieldView(1024, 540, 0, -5, 1, false).fieldWalk,
  ).toBeUndefined();
});
