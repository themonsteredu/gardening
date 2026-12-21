import { expect, it } from "vitest";
import { boseongFieldView, boseongOrbit } from "./boseong-orbit";
import { walkLength, walkPose } from "./boseong-walk";
import { bongsunFieldView, bongsunWalk } from "./bongsun-walk";
import { plots } from "./boseong-layout";
import { filmCamera } from "./garden-film-camera";
import { gardenBeds, projectOrbit, isCutaway } from "./garden-orbit";
import { makeBoseongDraft } from "./scene-packs";

const { zones } = makeBoseongDraft()!;
const order = [3, 0, 4, 5, 2, 1];
const rig = boseongOrbit(
  order.map((i) => zones[i]),
  order,
);

it("reproduces the field walks and keeps opening and closing shots free of edit overlays", () => {
  for (const progress of [0, 0.4, 1]) {
    const at = walkLength * progress;
    const { angle, pitch } = walkPose(at);
    expect(filmCamera(rig, 1280, 720, -2, progress)).toEqual(
      boseongFieldView(1280, 720, angle, pitch, 1, true, at),
    );
    const atMain = bongsunWalk.walkStops[2].at * progress;
    const pose = bongsunWalk.walkPose(atMain);
    expect(filmCamera(undefined, 1280, 720, -2, progress)).toEqual(
      bongsunFieldView(1280, 720, pose.angle, pose.pitch, 1, true, atMain),
    );
    for (const school of [rig, undefined]) {
      for (const shot of [-2, -1]) {
        const view = filmCamera(school, 1280, 720, shot, progress);
        expect(view.editBed).toBeUndefined();
        expect(view.distance).toBeGreaterThan(0);
      }
    }
  }
});

it("keeps the team's planting area visible during each shot, even after reassignment", () => {
  for (const school of [rig, undefined]) {
    for (let place = 0; place < 6; place++) {
      const site = school?.sites[place] ?? place;
      const [l, t, r, b] = gardenBeds[place];
      const corners = school
        ? plots[site]
        : [
            [l, t],
            [r, t],
            [r, b],
            [l, b],
          ];
      for (const u of [0, 0.25, 0.5, 0.75, 1]) {
        const v = filmCamera(school, 1280, 720, place, u);
        expect(v.editBed).toBe(site);
        for (const [x, z] of corners) {
          const p = projectOrbit(v, x, 1.1, z);
          expect(p.scale).toBeGreaterThan(0);
          expect(Math.abs(p.x / v.width - 0.5)).toBeLessThan(0.48);
          expect(Math.abs(p.y / v.height - 0.5)).toBeLessThan(0.48);
        }
      }
    }
  }
});

it("restores the exact same starting frame after another shot", () => {
  for (const school of [rig, undefined]) {
    const start = filmCamera(school, 960, 540, 0, 0);
    expect(filmCamera(school, 960, 540, 0, 1).angle).not.toBe(start.angle);
    expect(filmCamera(school, 960, 540, 0, 0)).toEqual(start);
    expect(filmCamera(school, 960, 540, 0, -0.1)).toEqual(start);
  }
});

it("does not make the main building pop into view during the gym shot", () => {
  for (let i = 0; i <= 20; i++) {
    const view = filmCamera(undefined, 1280, 720, 1, i / 20);
    expect(isCutaway(view, "main")).toBe(true);
  }
});
