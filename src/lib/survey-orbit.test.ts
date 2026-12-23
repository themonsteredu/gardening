import { expect, it } from "vitest";
import { fits, outlineZone } from "./florist";
import {
  photoPitch,
  surveyDrop,
  surveyMove,
  surveyPins,
  surveyView,
} from "./survey-orbit";

const zone = outlineZone("급식실 앞", [
  { x: 0.53, y: 0.64 },
  { x: 0.75, y: 0.64 },
  { x: 0.82, y: 0.93 },
  { x: 0.48, y: 0.93 },
])!;
const tree = { kind: 0, x: 0.5, y: 0.5, size: 0.38 };

it("matches the source photo at the initial whole-school view", () => {
  const v = surveyView(1200, 600, 2, 0.6, 0, photoPitch, 1);
  const ground = v.project(0.75, 0.85);
  expect(ground.x).toBeCloseTo(600 + 0.25 * 1200 * 0.96);
  expect(ground.y).toBeCloseTo(300 + 0.35 * 600 * 0.96);
  const roof = v.project(0.75, 0.6, v.height);
  expect(roof.x).toBeCloseTo(ground.x);
  expect(roof.y).toBeCloseTo(12);
});

it("recovers zone-local coordinates on every side of a school at any pitch", () => {
  let largestError = 0;
  for (const focus of [undefined, zone])
    for (const pitch of [8, 33, 68, 89])
      for (let angle = 0; angle <= 360; angle += 5) {
        const v = surveyView(750, 441, 2.3, 0.61, angle, pitch, 1.5, focus);
        const p = { x: 0.32, y: 0.65 };
        const recovered = v.local(zone, v.locate(zone, p));
        largestError = Math.max(
          largestError,
          Math.hypot(p.x - recovered.x, p.y - recovered.y),
        );
      }
  expect(largestError).toBeLessThan(1e-10);
});

it("keeps drags, drops and gravel within the same outline enforced by the server", () => {
  for (const kind of [0, 2, 6, 7, 18]) {
    const edge = { ...tree, kind, ...zone.outline![0], size: 0.6 };
    expect(surveyDrop(zone, edge, false)).toEqual(edge);
    expect(surveyDrop(zone, edge)).toEqual(edge);
    expect(fits(zone, edge)).toBe(true);
  }
  const moved = surveyMove(zone, tree, { x: 0.4, y: -0.3 });
  expect(moved.y).toBe(0);
  const slid = surveyMove(zone, moved, { x: 0.7, y: -0.3 });
  expect(slid.y).toBe(0);
  expect(slid.x).toBeCloseTo(0.7);
  expect(slid.size).toBe(tree.size);
  expect(surveyDrop(zone, { ...tree, y: -0.04 })).toBeUndefined();
  for (const x of [-10, 0.27, 0.8, 3])
    for (const y of [-4, 0.14, 0.79, 2]) {
      const moved = surveyMove(zone, tree, { x, y });
      expect(fits(zone, moved)).toBe(true);
      expect(moved.size).toBe(tree.size);
    }
});

it("keeps the two rows of zone labels separate on a phone", () => {
  const zones = Array.from({ length: 6 }, (_, i) => ({
    ...zone,
    x: 0.055 + (i % 3) * 0.3,
    y: 0.61 + Math.floor(i / 3) * 0.16,
    w: 0.27,
    h: 0.13,
  }));
  for (const angle of [0, 30, 90, 180, 270, 322]) {
    const v = surveyView(340, 295, 4, 0.56, angle, 33, 1);
    const pins = surveyPins(v, zones, 1);
    expect(pins).toHaveLength(6);
    for (const a of pins)
      for (const b of pins)
        if (a !== b)
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(37);
    expect(surveyPins(v, zones, 1, 3).map((p) => p.index)).toEqual([3]);
  }
});
