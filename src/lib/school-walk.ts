import { normalizeAngle, type OrbitCamera } from "./garden-orbit";

// Both campuses have their own origin. Interpolate in local metres so a turn
// or change of school never affects walking speed. Angles must be continuous.
type Waypoint = readonly [number, number, number, number];
export function makeFieldWalk(
  route: readonly Waypoint[],
  world: (x: number, z: number) => [number, number],
  stops: readonly (readonly [string, number])[],
) {
  const marks = [0];
  for (let i = 1; i < route.length; i++) {
    const [x, z] = route[i];
    marks.push(
      marks[i - 1] + Math.hypot(x - route[i - 1][0], z - route[i - 1][1]),
    );
  }
  const walkLength = marks[marks.length - 1];
  const walkStops = stops.map(([name, index]) => ({ name, at: marks[index] }));
  // Interpolate the camera position and gaze using distance-based tangents.
  // Looking around at any point only changes yaw and pitch, never the path.
  function walkPose(metres: number) {
    const at = Math.max(0, Math.min(metres || 0, walkLength));
    const i = marks.findIndex((v, j) => j > 0 && at <= v) - 1;
    const h = marks[i + 1] - marks[i];
    const t = (at - marks[i]) / h;
    const a = Math.max(0, i - 1),
      b = Math.min(route.length - 1, i + 2);
    function value(k: number) {
      const start = route[i][k],
        end = route[i + 1][k];
      const m = ((end - route[a][k]) * h) / (marks[i + 1] - marks[a]);
      const n = ((route[b][k] - start) * h) / (marks[b] - marks[i]);
      return (
        start +
        (end - start) * t * t * (3 - 2 * t) +
        t * (1 - t) * ((1 - t) * m - t * n)
      );
    }
    const [x, z] = world(value(0), value(1));
    return { x, z, angle: value(2), pitch: value(3) };
  }

  return {
    walkLength,
    walkStops,
    walkPose,
    fieldAngle: route[0][2],
    fieldPitch: route[0][3],
  };
}
export type FieldWalk = ReturnType<typeof makeFieldWalk>;

export function eyeLevelView(
  width: number,
  height: number,
  angle: number,
  pitch: number,
  zoom: number,
  { x: ex, z: ez }: { x: number; z: number },
): OrbitCamera {
  const orientation = { width, height, angle: normalizeAngle(angle) };
  const distance = 132,
    a = (angle * Math.PI) / 180,
    e = (pitch * Math.PI) / 180;
  return {
    ...orientation,
    fieldWalk: true,
    distance,
    elevation: pitch,
    x: ex - distance * Math.cos(e) * Math.sin(a),
    y: 5.15 - distance * Math.sin(e),
    z: ez + distance * Math.cos(e) * Math.cos(a),
    scale: Math.min(width / 225, height / 125) * zoom,
  };
}
