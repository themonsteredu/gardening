import { expect, it } from "vitest";
import {
  gardenBeds,
  mapGarden,
  viewForBed,
  orbitCamera,
  projectOrbit,
  centerOfBed,
} from "./garden-orbit";
import { orbitToGarden } from "./garden-orbit-edit";
import { groundFrame, tourZones } from "./campus-tour";
it("maps each student's placements to the correct bed, preserving left and right in every local view", () => {
  for (const [place, [l, t, r, b]] of gardenBeds.entries()) {
    const camera = orbitCamera(1024, 690, viewForBed(place), 78, 1, place);
    // On a perspective photo equal screen y does not mean equal depth.
    const items = [0.12, 0.88].map((f) => ({
      ...orbitToGarden(
        camera,
        place,
        projectOrbit(
          camera,
          l + (r - l) * (place === 0 ? 1 - f : place === 2 ? 0.5 : f),
          1.1,
          t + (b - t) * (place === 2 ? 1 - f : 0.5),
        ),
      )!,
      kind: 9,
      size: 0.45,
      rotation: 325,
    }));
    const points = mapGarden({ ...groundFrame, place, mood: 0, items });
    for (const p of points) {
      expect(p.rotation).toBe(325);
      expect(p.x).toBeGreaterThan(l);
      expect(p.z).toBeGreaterThan(t);
      expect(p.x).toBeLessThan(r);
      expect(p.z).toBeLessThan(b);
    }
    expect(items[0].x).toBeLessThan(items[1].x);
    const xy = points.map((p) => projectOrbit(camera, p.x, 0, p.z));
    expect(xy[0].x).toBeLessThan(xy[1].x);
    expect(xy[0].y).toBeCloseTo(xy[1].y);
  }
});
it("projects one full turn back at identical screen positions and preserves previous designs", () => {
  const a = orbitCamera(800, 500, 15, 40, 1, -1);
  const b = orbitCamera(800, 500, 375, 40, 1, -1);
  const c = orbitCamera(800, 500, 195, 40, 1, -1);
  const p = centerOfBed(3);
  expect(projectOrbit(a, p.x, 1, p.z)).toEqual(projectOrbit(b, p.x, 1, p.z));
  expect(
    projectOrbit(a, p.x, 1, p.z).x + projectOrbit(c, p.x, 1, p.z).x,
  ).toBeCloseTo(800);
  const legacy = {
    ...tourZones[0],
    place: 0,
    mood: 0,
    items: [{ x: 0.5, y: 0.5, size: 0.25, kind: 0 }],
  };
  expect(mapGarden(legacy)[0]).toMatchObject({ kind: 0, rotation: 0 });
});
