import type { Group, Matrix4, Vector3 } from "three";
import {
  field,
  fieldAngle,
  goalBases,
  fieldPoint,
  world,
} from "./boseong-layout";

// Both goals and the low guardrail use a single batch of tubular steel.
// A second draw renders the netting, including the tapered end panels.
export function addFieldDetails(
  T: typeof import("three"),
  campus: Group,
): void {
  const fixtures = new T.Group();
  fixtures.name = "field-fixtures";
  campus.add(fixtures);

  // Match the canvas lap() exactly. The ground texture supplies the distant
  // markings; this single mesh keeps them crisp at a pupil's eye level.
  const paint: number[] = [],
    triangles: number[] = [];
  const halfWidth = 0.31 / 2;
  // Each pair spans the width of a stroke, wound upward in the XZ plane.
  function strip(
    pairCount: number,
    point: (i: number, side: number) => [number, number],
  ) {
    for (let i = 0; i < pairCount; i++) {
      const k = paint.length / 3;
      for (const side of [1, -1]) {
        const [x, z] = point(i, side);
        paint.push(x, 0.018, z);
      }
      if (i > 0) triangles.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  const steps = 112;
  for (let edge = 0; edge <= 4; edge++) {
    const radius = 36.3 + edge * 3.2;
    strip(2 * (steps + 1) + 1, (i, side) => {
      // Include both ends of each semicircle. The two connecting quads
      // span the full 64-unit straights, with no gaps at their tangents.
      const n = i % (2 * (steps + 1));
      const right = n <= steps;
      const angle =
        ((n % (steps + 1)) * Math.PI) / steps + (right ? -0.5 : 0.5) * Math.PI;
      const r = radius + side * halfWidth;
      return [(right ? 32 : -32) + Math.cos(angle) * r, Math.sin(angle) * r];
    });
  }
  for (const x of [-26, 26]) {
    for (const sign of [-1, 1]) {
      strip(2, (i, side) => [
        x + (i ? halfWidth : -halfWidth),
        sign * 42.5 - side * 6.5,
      ]);
    }
  }
  const tracks = new T.BufferGeometry();
  tracks.setAttribute("position", new T.Float32BufferAttribute(paint, 3));
  tracks.setIndex(triangles);
  const lines = new T.Mesh(
    tracks,
    new T.MeshBasicMaterial({
      color: 0xfff9ec,
      polygonOffset: true,
      polygonOffsetFactor: -0.25,
      polygonOffsetUnits: -1,
    }),
  );
  const [centerX, centerZ] = fieldPoint(0, 0);
  lines.position.set(centerX, 0, centerZ);
  lines.rotation.y = -fieldAngle;
  lines.name = "running-lanes";
  fixtures.add(lines);

  const members: [Matrix4, number][] = [];
  const up = new T.Vector3(0, 1, 0);
  const pose = new T.Object3D();
  function tube(a: Vector3, b: Vector3, radius: number, color = 0xfffdf3) {
    const axis = b.clone().sub(a);
    pose.position.lerpVectors(a, b, 0.5);
    pose.scale.set(radius, axis.length() + radius * 0.56, radius);
    pose.quaternion.setFromUnitVectors(up, axis.normalize());
    pose.updateMatrix();
    members.push([pose.matrix.clone(), color]);
  }

  const vertices: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  // In world units so each patch has the same mesh pitch. The top of a
  // trapezoidal end panel is narrower than the depth along the ground.
  function net(a: Vector3, b: Vector3, c: Vector3, d: Vector3) {
    const start = vertices.length / 3;
    const pitch = 0.415;
    const rows = a.distanceTo(d) / pitch;
    for (const p of [a, b, c, d]) vertices.push(p.x, p.y, p.z);
    uvs.push(
      0,
      0,
      a.distanceTo(b) / pitch,
      0,
      d.distanceTo(c) / pitch,
      rows,
      0,
      rows,
    );
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  for (const [index, [left, right]] of goalBases.entries()) {
    const sign = index === 0 ? 1 : -1;
    function at(end: number, depth: number, height: number) {
      const [x, z] = end === 0 ? left : right;
      return new T.Vector3(
        x + depth * sign * Math.cos(fieldAngle),
        height,
        z + depth * sign * Math.sin(fieldAngle),
      );
    }
    for (const end of [0, 1]) {
      const toe = at(end, 0, 0.12),
        heel = at(end, 3, 0.12);
      const upper = at(end, 0, 6.4),
        back = at(end, 1.2, 6.4);
      tube(toe, upper, 0.17);
      tube(toe, heel, 0.12);
      tube(upper, back, 0.13);
      tube(heel, back, 0.105);
      net(toe, heel, back, upper);
    }
    tube(at(0, 0, 6.4), at(1, 0, 6.4), 0.17);
    tube(at(0, 3, 0.12), at(1, 3, 0.12), 0.115);
    tube(at(0, 1.2, 6.4), at(1, 1.2, 6.4), 0.085);
    net(at(0, 3, 0.12), at(1, 3, 0.12), at(1, 1.2, 6.4), at(0, 1.2, 6.4));
    net(at(0, 0, 6.4), at(1, 0, 6.4), at(1, 1.2, 6.4), at(0, 1.2, 6.4));
  }

  // The driveway guard begins south of the entrance, on the outside
  // of the surveyed blue verge. Leave the turn to the walkway open.
  for (const i of [1, 4, 5]) {
    const driveway = i === 1;
    const [startX, startZ] = field[i],
      [endX, v] = field[i + 1];
    const z = driveway ? world(0, -12)[1] : startZ;
    const offset = driveway ? 0.34 : 0;
    const x = startX + offset + ((endX - startX) * (z - startZ)) / (v - startZ);
    const u = endX + offset;
    const n = Math.ceil(Math.hypot(x - u, z - v) / 7.8);
    const at = (t: number, h: number) =>
      new T.Vector3(x + t * (u - x), h, z + t * (v - z));
    for (const h of [0.52, 1.5])
      tube(at(0, h), at(1, h), 0.095, driveway ? 0x36704e : 0xf3f0dd);
    if (driveway) {
      for (let k = 1; k < n * 6; k++) {
        if (k % 6 !== 0)
          tube(at(k / (n * 6), 0.54), at(k / (n * 6), 1.48), 0.043, 0x528654);
      }
    }
    for (let j = i === 5 ? 1 : 0; j <= n; j++) {
      const t = j / n;
      tube(at(t, 0.08), at(t, 1.62), 0.143, 0x498260);
      tube(at(t, 1.58), at(t, 1.77), 0.162, 0xe8e7dc);
      tube(at(t, 0.92), at(t, 1.2), 0.158, 0xbc5037);
    }
  }
  const frame = new T.InstancedMesh(
    new T.CylinderGeometry(1, 1, 1, 8),
    new T.MeshLambertMaterial(),
    members.length,
  );
  const color = new T.Color();
  members.forEach(([matrix, tint], i) => {
    frame.setMatrixAt(i, matrix);
    frame.setColorAt(i, color.setHex(tint));
  });
  fixtures.add(frame);

  // Mipmaps blend fine twine into the background without a moiré pattern.
  const pixels = new Uint8Array(32 * 32 * 4).fill(255);
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++)
      pixels[(y * 32 + x) * 4 + 3] = x < 2 || y < 2 ? 186 : 0;
  const weave = new T.DataTexture(pixels, 32, 32);
  weave.wrapS = weave.wrapT = T.RepeatWrapping;
  weave.generateMipmaps = true;
  weave.minFilter = T.LinearMipmapLinearFilter;
  weave.magFilter = T.LinearFilter;
  weave.needsUpdate = true;
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const twine = new T.MeshBasicMaterial({
    map: weave,
    color: 0xf8f7ee,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
  });
  twine.forceSinglePass = true;
  fixtures.add(new T.Mesh(geometry, twine));
}
