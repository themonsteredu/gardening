import { makeFieldWalk } from "./school-walk";
import { world } from "./boseong-layout";

// Metres in the same local axes as the school plan. The first pose is the
// existing photo-matched field view. Intermediate points round the goal.
const route = [
  [54.6, 14.8, 183, -7.2],
  [56.4, 5, 181, -8],
  [57.1, -2.4, 165, -10],
  [54.3, -8.8, 169, -12],
  [50.1, -12.4, 157, -11],
  [46, -14, 143, -8],
  [40.4, -14.1, 149, -6],
  [30, -12.3, 137, -7],
  [19.1, -10.4, 125, -5],
  [12.5, -10.9, 140, -5],
] as const;

export const boseongWalk = makeFieldWalk(route, world, [
  ["출발점", 0],
  ["골대 옆", 2],
  ["본관 앞", 3],
  ["창가 화단", 6],
  ["큰나무", 9],
]);
export const { fieldAngle, fieldPitch, walkLength, walkStops, walkPose } =
  boseongWalk;
