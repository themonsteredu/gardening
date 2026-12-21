import type { CampusModel } from "./campus-model";
import type { Plan, Seat, Zone } from "./florist";
import type { BoseongOrbit } from "./boseong-orbit";

export type GardenFilmProps = {
  school: string;
  team?: number;
  plans: Plan[];
  zones: Zone[];
  rig?: BoseongOrbit;
  /** Only photo-based schools need the campus here. */
  campus?: CampusModel;
};

export function teamFilmPlans(
  seats: Seat[],
  team: number,
  current: Plan,
  reserved?: number,
) {
  const byPlace = new Map<number, Plan>();
  for (const member of seats) {
    const plan = member.plan;
    if (
      member.seat === team &&
      plan &&
      member.zone === plan.place &&
      plan.items.length
    )
      byPlace.set(plan.place, plan);
  }
  // Never insert a stale local draft from another reservation. An empty
  // current bed also overrides the last copy received from the server.
  if (reserved === current.place) {
    if (current.items.length) byPlace.set(current.place, current);
    else byPlace.delete(current.place);
  }
  return [...byPlace.values()].sort((a, b) => a.place - b.place);
}

export const filmRate = 24;

export type Shot = {
  place: number;
  frames: number;
  hold: number;
  before: boolean;
  title: string;
};

export function filmShots({
  plans,
  zones,
  rig,
  campus,
  team,
}: GardenFilmProps): Shot[] {
  const beds = [
    ...new Set(
      plans.filter((p) => p.items.length && zones[p.place]).map((p) => p.place),
    ),
  ].sort((a, b) => a - b);
  if (!beds.length) return [];
  const shots: Shot[] = [];
  const group = team === undefined ? "내가 만든" : team + 1 + "모둠이 만든";
  shots.push({
    place: -2,
    frames: (rig ? 12 : campus ? 3 : 6) * filmRate,
    hold: 0,
    before: false,
    title: group + " 학교 정원",
  });
  for (const place of beds) {
    const title = "ABCDEF"[place] + " · " + zones[place].name;
    shots.push({ place, title, before: true, frames: 30, hold: 30 });
    shots.push({ place, title, before: false, frames: 78, hold: 16 });
  }
  shots.push({
    place: -1,
    frames: filmRate * 4,
    hold: 0,
    before: false,
    title: campus ? "우리의 정원" : "학교 전경",
  });
  return shots;
}
export function shotProgress(shot: Shot, frame: number) {
  if (frame <= shot.hold) return 0;
  return Math.min(
    1,
    (frame - shot.hold) / Math.max(1, shot.frames - shot.hold - 1),
  );
}

export function filmName(school: string, team?: number) {
  const label = school
    .trim()
    .replace(/[\\/:*?"<>|]/g, "_")
    .slice(0, 70);
  return [
    label || "우리학교",
    team === undefined ? "나의정원" : team + 1 + "모둠",
    "정원산책",
  ].join("_");
}
