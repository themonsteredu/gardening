import { expect, it } from "vitest";
import { field, goalBases, plots, world } from "./boseong-layout";
import { boseongFieldView } from "./boseong-orbit";
import { walkLength, walkPose, walkStops } from "./boseong-walk";
import { projectOrbit } from "./garden-orbit";

it("starts at the photo-matched field view and clamps to the route", () => {
  const [x, z] = world(54.6, 14.8);
  expect(walkPose(0)).toEqual({ x, z, angle: 183, pitch: -7.2 });
  expect(walkPose(-1)).toEqual(walkPose(0));
  expect(walkPose(walkLength + 1)).toEqual(walkPose(walkLength));
  expect(walkStops[0].at).toBe(0);
  expect(walkStops.at(-1)?.at).toBe(walkLength);
});

it("moves smoothly inside the field and stays clear of both goals", () => {
  let prev = walkPose(0);
  const step = walkLength / 300;
  for (let i = 1; i <= 300; i++) {
    const pose = walkPose(i * step);
    const { x, z } = pose;
    // The field is convex with its edges ordered clockwise in plan view.
    for (const [j, [a, b]] of field.entries()) {
      const [c, d] = field[(j + 1) % field.length];
      expect((c - a) * (z - b) - (d - b) * (x - a)).toBeGreaterThan(0);
    }
    for (const [[a, b], [c, d]] of goalBases) {
      const dx = c - a,
        dz = d - b;
      const t = ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz);
      const u = Math.max(0, Math.min(1, t));
      expect(Math.hypot(x - a - dx * u, z - b - dz * u)).toBeGreaterThan(6);
    }
    const speed = Math.hypot(x - prev.x, z - prev.z) / (3 * step);
    expect(speed).toBeGreaterThan(0.85);
    expect(speed).toBeLessThan(1.15);
    expect(Math.abs(pose.angle - prev.angle)).toBeLessThan(1.2);
    expect(Math.abs(pose.pitch - prev.pitch)).toBeLessThan(0.4);
    prev = pose;
  }
});

it("keeps the eye fixed when turning at any stop", () => {
  for (const { at } of walkStops) {
    const { x, z } = walkPose(at);
    for (const angle of [0, 93, 180, 272]) {
      const view = boseongFieldView(960, 540, angle, -25, 1.2, true, at);
      const a = (view.angle * Math.PI) / 180,
        e = (view.elevation * Math.PI) / 180;
      const horizontal = view.distance! * Math.cos(e);
      expect(view.x + horizontal * Math.sin(a)).toBeCloseTo(x, 6);
      expect(view.y + view.distance! * Math.sin(e)).toBeCloseTo(5.15, 6);
      expect(view.z - horizontal * Math.cos(a)).toBeCloseTo(z, 6);
      expect(view.fieldWalk).toBe(true);
      expect(view.editBed).toBeUndefined();
    }
  }
  expect(boseongFieldView(960, 540, 90, 0, 1, false).fieldWalk).toBeUndefined();
});

it("frames the window and tree beds on desktop and mobile", () => {
  for (const [index, bed] of [
    [3, 3],
    [4, 0],
  ]) {
    const { at } = walkStops[index];
    const { angle, pitch } = walkPose(at);
    const plot = plots[bed];
    const x = plot.reduce((sum, pt) => sum + pt[0], 0) / plot.length;
    const z = plot.reduce((sum, pt) => sum + pt[1], 0) / plot.length;
    for (const [width, height] of [
      [1082, 530],
      [358, 362],
    ]) {
      const view = boseongFieldView(width, height, angle, pitch, 1, true, at);
      const center = projectOrbit(view, x, 1, z);
      expect(center.scale).toBeGreaterThan(0);
      expect(Math.abs(center.x / width - 0.5)).toBeLessThan(0.25);
      expect(Math.abs(center.y / height - 0.5)).toBeLessThan(0.35);
    }
  }
});
