import { eyeLevelView, makeFieldWalk } from "./school-walk";
import { schoolView } from "./garden-photo-view";

// Stay on the sand in front of the covered stand. Model coordinates use
// three units per metre. The walk stays on the field side of the goal.
export const bongsunWalk = makeFieldWalk(
  [
    [60, -69, -9, -5],
    [70, -57, -12, -6],
    [76, -44, -22, -6],
    [76, -35, -10, -7],
    [72, -28, 20, -8],
    [63, -23, 27, -10],
    [54, -23, 52, -7],
    [45, -26, 60, -4],
    [36, -30, 37, -5],
    [27, -34, 4, -5],
  ],
  (x, z) => [x * 3, z * 3],
  [
    ["출발점", 0],
    ["골대 옆", 2],
    ["본관 앞", 4],
    ["중앙 계단", 5],
    ["앞 화단", 9],
  ],
);

export function bongsunFieldView(
  width: number,
  height: number,
  angle: number,
  pitch: number,
  zoom: number,
  perspective: boolean,
  metres = 0,
) {
  if (!perspective)
    return schoolView(
      width,
      height,
      angle,
      Math.max(8, 21 + pitch),
      zoom,
      -1,
      false,
    );
  return eyeLevelView(
    width,
    height,
    angle,
    pitch,
    zoom,
    bongsunWalk.walkPose(metres),
  );
}
