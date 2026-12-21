import {
  boseongFieldView,
  boseongView,
  type BoseongOrbit,
} from "./boseong-orbit";
import { boseongWalk } from "./boseong-walk";
import { bongsunFieldView, bongsunWalk } from "./bongsun-walk";
import type { OrbitCamera } from "./garden-orbit";
import { bedAngle, bedElevation, schoolView } from "./garden-photo-view";

export type FilmRig = BoseongOrbit | undefined;

/** -2 opens at the field, -1 shows the campus, 0–5 are the team's A–F beds. */
export function filmCamera(
  rig: FilmRig,
  width: number,
  height: number,
  place: number,
  progress: number,
): OrbitCamera {
  const t = Math.max(0, Math.min(1, progress));
  const ease = t * t * (3 - 2 * t);
  if (place === -2) {
    // The shorter middle-school opening ends at the main entrance.
    const route = rig ? boseongWalk : bongsunWalk;
    const metres = (rig ? route.walkLength : route.walkStops[2].at) * t;
    const { angle, pitch } = route.walkPose(metres);
    const fieldView = rig ? boseongFieldView : bongsunFieldView;
    return fieldView(width, height, angle, pitch, 1, true, metres);
  }
  if (place === -1) {
    return rig
      ? boseongView(width, height, 156 + 14 * ease, 34 + 7 * ease, 1, -1, true)
      : schoolView(
          width,
          height,
          329 + 14 * ease,
          32 + 7 * ease,
          0.94,
          -1,
          true,
        );
  }

  // Aim at the physical plot when a teacher changes the order of the zones.
  const offset = 14 * ease - 7;
  // The default gym angle straddles the main building cutaway threshold.
  const heading = place === 1 ? 202 : bedAngle(place);
  return rig
    ? boseongView(
        width,
        height,
        rig.angle(place) + offset,
        rig.pitch(place),
        0.82,
        rig.sites[place],
        true,
      )
    : schoolView(
        width,
        height,
        heading + offset,
        bedElevation(place),
        0.9,
        place,
        true,
      );
}
