import { expect, it } from "vitest";
import {
  filmName,
  filmRate,
  filmShots,
  shotProgress,
  teamFilmPlans,
} from "./garden-film-script";
import { type Plan, type Seat } from "./florist";
import { makeBoseongDraft } from "./scene-packs";
import { boseongOrbit } from "./boseong-orbit";

const { zones, campus } = makeBoseongDraft()!;
const rig = boseongOrbit(zones, campus.layout!.assignments);
function plan(place: number, kind = 0): Plan {
  const { x, y, w, h } = zones[place];
  return {
    x,
    y,
    w,
    h,
    place,
    mood: 0,
    items: [{ kind, x: 0.5, y: 0.5, size: 0.25 }],
  };
}
const seat = (zone: number, team: number, design?: Plan): Seat => ({
  zone,
  seat: team,
  plan: design,
  nickname: "예시 학생",
});

it("collects only the assigned team's saved beds and the owner's newest work", () => {
  const seats = [
    seat(4, 0, plan(4)),
    seat(0, 1, plan(0)),
    seat(2, 1, plan(2)),
    seat(3, 0, plan(3)),
    seat(3, 1, plan(3, 7)),
    seat(5, 0, plan(0)),
    seat(1, 0),
  ];
  const local = plan(3, 10);
  expect(teamFilmPlans(seats, 0, local, 3)).toEqual([local, plan(4)]);
  expect(teamFilmPlans(seats, 0, { ...local, items: [] }, 3)).toEqual([
    plan(4),
  ]);
  expect(teamFilmPlans(seats, 0, local, 1)).toEqual([plan(3), plan(4)]);
  expect(teamFilmPlans(seats, 1, local)).toEqual([
    plan(0),
    plan(2),
    plan(3, 7),
  ]);
  expect(teamFilmPlans([], 3, local, 3)).toEqual([local]);
  expect(teamFilmPlans([], 3, local)).toEqual([]);
});
it("shows each occupied area once and holds the camera through the reveal", () => {
  const settings = { school: "보성초등학교", team: 1, zones, rig };
  const shots = filmShots({
    ...settings,
    plans: [plan(3), plan(0), plan(3), { ...plan(4), items: [] }],
  });
  expect(shots.map((shot) => shot.place)).toEqual([-2, 0, 0, 3, 3, -1]);
  expect(shots.map((shot) => shot.before)).toEqual([
    false,
    true,
    false,
    true,
    false,
    false,
  ]);
  expect(shotProgress(shots[1], shots[1].frames - 1)).toEqual(
    shotProgress(shots[2], 0),
  );
  expect(shotProgress(shots[2], shots[2].frames - 1)).toEqual(1);
  expect(shots.reduce((n, s) => n + s.frames, 0) / filmRate).toBe(25);
  expect(shots[0].title).toContain("2모둠");
  expect(filmShots({ ...settings, plans: [] })).toEqual([]);
});
it("uses only school and team for the download name", () => {
  expect(filmName("보성초등학교", 0)).toBe("보성초등학교_1모둠_정원산책");
  expect(filmName("중학교 / 한울")).toBe("중학교 _ 한울_나의정원_정원산책");
});
