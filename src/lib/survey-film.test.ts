import { expect, it } from "vitest";
import { createSurveyFilm, surveyFilmFrame, surveyShots } from "./survey-film";
import type { CampusModel } from "./campus-model";
import type { Plan } from "./florist";

const campus: CampusModel = {
  id: "sample",
  kind: "generated",
  schoolName: "학교",
  region: "지역",
  floors: 2,
  bays: 6,
  roofColor: "#444",
  wallColor: "#eee",
  layout: {
    summary: "",
    northUp: true,
    mapPhoto: 0,
    landmarks: [],
    views: ["map", "field", "gate", "side"].map((image) => ({
      image,
      groundLine: 0.5,
      note: "",
    })),
    sites: [
      [3, 2],
      [2, 3],
      [3, 1],
    ].map((photos) => ({
      name: "정원",
      x: 0.5,
      y: 0.6,
      note: "",
      certainty: "matched",
      photos,
    })),
    assignments: [1, 0, 2, 0, 1, 2],
  },
};
const plans: Plan[] = [0, 2, 3].map((place) => ({
  place,
  x: 0.1,
  y: 0.7,
  w: 0.2,
  h: 0.15,
  mood: 0,
  items: [{ kind: 1, x: 0.5, y: 0.5, size: 0.3 }],
}));
it("opens on the first non-map view and only combines beds drawn on the same primary photo", () => {
  const { groups, views } = surveyShots(campus, plans);
  expect([...groups.keys()]).toEqual(["field", "gate", "side"]);
  expect(groups.get("field")).toEqual([]);
  expect(views.get(-2)).toBe("field");
  expect(views.get(-1)).toBe("side");
  expect(views.get(0)).toBe("gate");
  expect(views.has(1)).toBe(false);
  expect(groups.get("gate")).toEqual([plans[0]]);
  expect(groups.get("side")).toEqual(plans.slice(1));
});
it("uses only the uploaded photo in a single-photo class", () => {
  const single = { ...campus, layout: undefined, frontPhoto: "front" };
  const shots = surveyShots(single, plans);
  expect(shots.groups.get("front")).toEqual(plans);
  expect(new Set(shots.views.values())).toEqual(new Set(["front"]));
  expect(() =>
    surveyShots({ ...single, frontPhoto: undefined }, plans),
  ).toThrow("전경 사진");
});
it("retains photo proportions and keeps edge beds framed in landscape and portrait views", () => {
  for (const [w, h] of [
    [1024, 576],
    [480, 920],
    [1440, 580],
  ]) {
    for (const x of [0, 0.4, 0.8]) {
      const zone = { name: "장미", x, y: 0.65, w: 0.2, h: 0.22 };
      for (const t of [0, 0.35, 0.7, 1]) {
        const frame = surveyFilmFrame(1280, 720, w, h, t, zone);
        expect(frame.w / frame.h).toBeCloseTo(w / h, 8);
        expect(frame.x + zone.x * frame.w).toBeGreaterThanOrEqual(-1e-6);
        expect(frame.x + (zone.x + zone.w) * frame.w).toBeLessThanOrEqual(
          1280.000001,
        );
        expect(frame.y + zone.y * frame.h).toBeGreaterThanOrEqual(0);
        expect(frame.y + (zone.y + zone.h) * frame.h).toBeLessThanOrEqual(720);
      }
    }
  }
});
it("honors cancellation before allocating an image or canvas", async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(
    createSurveyFilm(
      {} as HTMLCanvasElement,
      campus,
      [],
      plans,
      controller.signal,
    ),
  ).rejects.toMatchObject({ name: "AbortError" });
});

it("keeps the crown of a tall tree in the close-up", () => {
  const zone = { name: "나무", x: 0.1, y: 0.66, w: 0.28, h: 0.22 };
  const items = [{ kind: 8, x: 0.4, y: 0.4, size: 0.6 }];
  const frame = surveyFilmFrame(1280, 720, 1200, 780, 1, zone, items);
  const treeTop = zone.y + zone.h * 0.4 - 0.28 * (1200 / 780) * 0.6 * 0.975;
  expect(frame.y + frame.h * treeTop).toBeGreaterThan(0);
  expect(frame.y + frame.h * (zone.y + zone.h)).toBeLessThan(720 * 0.82);
});
