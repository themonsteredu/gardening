import type { Group, Matrix4, Texture } from "three";
import { addBoseongBuildings } from "./boseong-buildings";
import { addFieldDetails } from "./boseong-field";
import { markerFoot, plots, world, campusBorder, contour, type XZ } from "./boseong-layout";
import { boseongTrees, boseongGround, boseongSoil } from "./boseong-site";

type Three = typeof import("three");
type Photos = ReadonlyMap<string, HTMLImageElement>;
type Tree = [number, number, number];
function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Each structure has its own batch so that the foreground cutaway can hide
// the entire wall, including lintels and handrails, with a single toggle.
function batch(T: Three, parent: Group, rock = false, map?: Texture) {
  const entries: [Matrix4, number][] = [];
  const pose = new T.Object3D();
  return {
    add(
      color: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      yaw = 0,
    ) {
      pose.position.set(x, y, z);
      pose.scale.set(w, h, d);
      pose.rotation.set(0, yaw, 0);
      pose.updateMatrix();
      entries.push([pose.matrix.clone(), color]);
    },
    finish() {
      if (!entries.length) return;
      const geometry = rock
        ? new T.DodecahedronGeometry(0.58, 0)
        : new T.BoxGeometry();
      if (rock) {
        // Flatten the granite faces without losing their chipped corners.
        const positions = geometry.getAttribute("position");
        const plane = (v: number) =>
          Math.sign(v) * 0.5 * Math.pow(Math.abs(v) / 0.54, 0.62);
        for (let i = 0; i < positions.count; i++)
          positions.setXYZ(
            i,
            plane(positions.getX(i)),
            plane(positions.getY(i)),
            plane(positions.getZ(i)),
          );
        geometry.computeVertexNormals();
      }
      const material = new T.MeshLambertMaterial({ map: map ?? null });
      const mesh = new T.InstancedMesh(geometry, material, entries.length);
      const color = new T.Color();
      entries.forEach(([matrix, tint], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.setHex(tint));
      });
      parent.add(mesh);
    },
  };
}

function texture(T: Three, source: HTMLCanvasElement | HTMLImageElement) {
  const map = new T.Texture(source);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// At ground level the broad campus map only has a few pixels per metre.
// Put the lawn rims and approach on their own repeating, world-scale UVs.
function gardenSurfaces(T: Three, campus: Group, photos: Photos) {
  function patch(
    key: string, regions: XZ[][], tile: number, tint: number, y: number,
  ) {
    const image = photos.get(key);
    if (!image?.naturalWidth) return;
    const positions: number[] = [], uvs: number[] = [], triangles: number[] = [];
    for (const points of regions) {
      const offset = positions.length / 3;
      const [[x0, z0], [x1, z1]] = points;
      const angle = Math.atan2(z1 - z0, x1 - x0);
      const c = Math.cos(angle) / tile, s = Math.sin(angle) / tile;
      for (const [x, z] of points) {
        positions.push(x, y, z);
        uvs.push((x - x0) * c + (z - z0) * s, (x - x0) * s - (z - z0) * c);
      }
      for (let i = 2; i < points.length; i++)
        triangles.push(offset, offset + i, offset + i - 1);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(triangles);
    const map = texture(T, image);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    const material = new T.MeshLambertMaterial({
      map, color: tint, transparent: true,
      opacity: key === "lawn" ? 0.56 : 0.74,
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.receiveShadow = true;
    campus.add(mesh);
  }
  const borders = plots.map((plot) => plot.map(([x, z], i): XZ => {
    const [u, v] = plot[(i + 2) % 4];
    const length = Math.hypot(x - u, z - v);
    return [x + 2.4 * (x - u) / length, z + 2.4 * (z - v) / length];
  }));
  patch("lawn", borders, 12, 0xb8e99a, 0.08);
  patch("paving", [
    contour([-1, -26.4], [16.2, -29.6], [17.1, -25.4], [-0.2, -22.2]),
    contour([1.6, -30.5], [9.2, -31.9], [10, -28.4], [2.3, -27]),
  ], 7.5, 0xfff7f0, 0.06);
}

function grounds(T: Three, campus: Group, photos: Photos) {
  const yard = new T.Mesh(
    new T.PlaneGeometry(1200, 1200),
    new T.MeshBasicMaterial({ map: texture(T, boseongGround(photos)) }),
  );
  yard.name = "courtyard";
  yard.rotation.x = -Math.PI / 2;
  yard.position.set(300, 0, 300);
  campus.add(yard);
  gardenSurfaces(T, campus, photos);

  // An individual editing layer clears just the requested patch, leaving the
  // whole-school landscape and the track intact.
  const soil = texture(T, boseongSoil(photos));
  soil.wrapS = soil.wrapT = T.RepeatWrapping;
  const mat = new T.MeshBasicMaterial({ map: soil, side: T.DoubleSide });
  // Pale granite edging belongs to each teaching plot. The same toggle
  // hides soil and stones, and no part of the rim limits placement.
  const grain = surface(128, 128);
  const brush = grain.getContext("2d")!;
  brush.fillStyle = "#eeeae2";
  brush.fillRect(0, 0, 128, 128);
  const cement = photos.get("concrete");
  if (cement?.naturalWidth) {
    brush.globalAlpha = 0.38;
    brush.drawImage(cement, 0, 0, 128, 128);
  }
  let seed = 21;
  const roll = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  brush.globalAlpha = 0.26;
  for (let j = 0; j < 950; j++) {
    brush.fillStyle = j % 3 === 0 ? "#6f665d" : "#fffdf8";
    brush.fillRect(128 * roll(), 128 * roll(), 1 + roll(), 1 + roll());
  }
  const granite = texture(T, grain);
  const tones = [0xdcdad3, 0xcccac4, 0xd9d4c8, 0xc1c1b8, 0xcccac2];
  for (const [i, ps] of plots.entries()) {
    const geometry = new T.BufferGeometry();
    // Continue the earth down between the stones, even at eye level.
    const positions = ps.flatMap(([x, z]) => [x, 0.4, z]);
    const uv = ps.flatMap(([x, z]) => [x / 23, -z / 23]);
    const indices = [0, 2, 1, 2, 0, 3];
    ps.forEach(([x, z], j) => {
      const [u, v] = ps[(j + 1) % ps.length];
      const start = positions.length / 3;
      const w = Math.hypot(u - x, v - z) / 23;
      positions.push(x, 0, z, u, 0, v, u, 0.4, v, x, 0.4, z);
      uv.push(0, 0, w, 0, w, 0.018, 0, 0.018);
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    });
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    const mesh = new T.Mesh(geometry, mat);
    const bed = new T.Group();
    bed.name = "plot-" + i;
    bed.visible = false;
    bed.add(mesh);
    campus.add(bed);
    const curb = batch(T, bed, true, granite);
    // Survey outlines run clockwise on the plan. Offset the row along
    // each segment's outward normal rather than shrinking the soil.
    ps.forEach(([x, z], j) => {
      const [u, v] = ps[(j + 1) % ps.length];
      const length = Math.hypot(u - x, v - z),
        n = Math.ceil(length / 1.63);
      const nx = (v - z) / length,
        nz = (x - u) / length;
      const angle = Math.atan2(z - v, u - x);
      for (let k = 0; k < n; k++) {
        const offset = 0.45 + 0.07 * roll(),
          t = (k + 0.5) / n;
        const h = 0.51 + 0.1 * roll();
        curb.add(
          tones[Math.floor(roll() * tones.length)],
          x + (u - x) * t + nx * offset,
          h * 0.46,
          z + (v - z) * t + nz * offset,
          (length / n) * (1.05 + roll() * 0.15),
          h,
          0.86 + 0.1 * roll(),
          angle + roll() * 0.12 - 0.06,
        );
      }
    });
    curb.finish();
  }
  const masonry = batch(T, campus);
  const [mx, mz] = markerFoot;
  const marker = new T.Mesh(
    new T.IcosahedronGeometry(1, 2),
    new T.MeshLambertMaterial({ map: granite, color: 0xc0b6a1 }),
  );
  marker.position.set(mx, 2.8, mz);
  marker.scale.set(5.7, 3.5, 1.6);
  marker.rotation.set(0, -0.27, -0.13);
  campus.add(marker);
  masonry.add(0x918b7d, mx, 0.56, mz, 12, 1.15, 4, -0.27);
  for (let i = 0; i < campusBorder.length; i++) {
    const [x, z] = campusBorder[i],
      [u, v] = campusBorder[(i + 1) % campusBorder.length];
    const len = Math.hypot(u - x, v - z),
      yaw = Math.atan2(z - v, u - x);
    if (i === 1 || i === 0) continue;
    masonry.add(0xbcb7a6, (x + u) / 2, 0.86, (z + v) / 2, len, 1.72, 0.9, yaw);
    for (let j = 0; j < len; j += 8)
      masonry.add(
        0x515d55,
        x + ((u - x) * j) / len,
        2.7,
        z + ((v - z) * j) / len,
        0.25,
        4.4,
        0.25,
        yaw,
      );
    for (const y of [3, 4.8])
      masonry.add(0x536758, (x + u) / 2, y, (z + v) / 2, len, 0.18, 0.18, yaw);
  }
  // Gate pillars follow the driveway from the county offices.
  for (const [east, south] of [
    [74, 25],
    [68, 35],
  ]) {
    const [x, z] = world(east, south);
    masonry.add(0x997359, x, 3.5, z, 3.6, 7, 3.6, -0.55);
    masonry.add(0xdbd1be, x, 7.25, z, 3.9, 0.5, 3.9, -0.55);
  }
  // A green fence borders the narrow uphill drive, on the far side
  // of the large tree. The gate and road remain open to the south.
  for (let j = 0; j <= 12; j++) {
    const [x, z] = world(77.5 - j * 0.08, -41 + j * 2.7);
    masonry.add(0x27674d, x, 2.15, z, 0.33, 4.3, 0.33);
    if (j === 12) break;
    for (const y of [0.39, 3.89])
      masonry.add(0x3c785c, x - 0.12, y, z + 4.05, 0.22, 0.25, 8.15, -0.03);
    for (let k = 1; k < 12; k++)
      masonry.add(
        0x428466,
        x - 0.02 * k,
        2.13,
        z + 0.675 * k,
        0.105,
        3.35,
        0.105,
      );
  }
  // Seat around the trunk shown at the edge of the sports ground.
  const [tx, tz] = world(73.9, -8.3);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      x = tx + Math.sin(a) * 3.2,
      z = tz + Math.cos(a) * 3.2;
    masonry.add(0x4d3830, x, 0.62, z, 0.65, 1.24, 1.2, a);
    for (let k = -1; k <= 1; k++)
      masonry.add(
        0x875644,
        x + 0.51 * k * Math.sin(a),
        1.23,
        z + 0.51 * k * Math.cos(a),
        2.62,
        0.24,
        0.47,
        a,
      );
  }
  masonry.finish();
  const boulders = batch(T, campus, true, granite);
  for (const [east, south, scale] of [
    [60.6, -23.6, 1.5],
    [61.3, -23.3, 1.1],
    [64.9, -23.3, 1.2],
    [65.7, -23.8, 1.9],
    [56, -23.8, 1.3],
    [56.6, -23.9, 0.91],
    [57.1, -24, 1.2],
  ]) {
    const [x, z] = world(east, south);
    boulders.add(
      0xb4b0a5,
      x,
      0.36 * scale,
      z,
      1.57 * scale,
      scale,
      1.08 * scale,
      south,
    );
  }
  boulders.finish();
}

function neighbourhood(T: Three, campus: Group) {
  const base = new T.Mesh(
    new T.PlaneGeometry(4200, 4200),
    new T.MeshBasicMaterial({ color: 0xc2c5b9 }),
  );
  base.rotation.x = -Math.PI / 2;
  base.position.set(300, -0.42, 300);
  campus.add(base);
  // Approximate surrounding buildings. All façades and services share the
  // same instanced draw call so they stay inexpensive on a tablet.
  const district = new T.Group();
  district.name = "district";
  campus.add(district);
  const context = batch(T, district);
  // North and west residential streets, south-facing school buildings,
  // and the neighbouring L-shaped offices on the east.
  const blocks = [
    // © OpenStreetMap contributors, ODbL. Northern roof spans and bearings
    // from ways 536849484/487/488/492/493 and 537103150/151/154/155.
    [-19.9, -92.08, 11.73, 7.02, 5, -0.0683, 0xa6bcb8],
    [-7.22, -91.5, 11.63, 8.41, 5, -0.0689, 0x8eacb7],
    [8.95, -89.42, 17.61, 11.51, 6, -0.0398, 0x9cb3bc],
    [51, -77.12, 13.8, 8.8, 5, -0.0072, 0x8c9f97],
    [33, -86.75, 14.43, 9.62, 5, 0.0624, 0xb4b2a8],
    [90.25, -96.05, 13.78, 9.78, 5, 0.9244, 0x8099a8],
    [101.78, -80.88, 10.71, 10.13, 4, -0.9647, 0x7e959f],
    [118.25, -101.8, 11.9, 11.81, 5, 1.2012, 0xc4c6bb],
    [121.7, -85.22, 12.19, 8.01, 5, 0.8551, 0x91a99a],
    // The long southwest school and two northward returns, way 1061936453.
    [-62.7, 60.68, 99.65, 11.64, 10, -0.39672, 0xc6c4bb],
    [-101.2, 36.14, 9.65, 3.87, 10.2, -0.39672, 0xabb5ae],
    [-88.31, 40.43, 10.29, 5.93, 10.2, -0.39672, 0xc4c4bc],
    // Additional approximate masses seen in the aerial view.
    [69, -78, 19, 11, 5, 0.35, 0xafa697],
    [55, 73, 18, 12, 6, 0.71, 0x9fae9a],
    [80, 60, 19, 14, 10, 0.71, 0xb7b7ae],
    [95, -20, 22, 65, 13, 0, 0xd2d2ca],
    [137, -44, 62, 19, 13, 0, 0xdadbd1],
  ];
  const shade = surface(128, 128);
  const pen = shade.getContext("2d")!;
  pen.fillStyle = "#302c22";
  pen.filter = "blur(4px)";
  pen.fillRect(10, 10, 108, 108);
  const shadows = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: texture(T, shade),
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
    blocks.length,
  );
  const pose = new T.Object3D();
  blocks.forEach(([e, s, w, d, h, a, tint], index) => {
    const [x, z] = world(e, s),
      co = Math.cos(a),
      si = Math.sin(a);
    pose.position.set(x + 2, 0.08, z - 2);
    pose.rotation.y = a;
    pose.scale.set(3.6 * w + 5, 1, 3.6 * d + 5);
    pose.updateMatrix();
    shadows.setMatrixAt(index, pose.matrix);
    // Local coordinates are metres from the centre, following each street.
    const box = (
      color: number,
      u: number,
      y: number,
      v: number,
      width: number,
      height: number,
      depth: number,
    ) =>
      context.add(
        color,
        x + 3 * (co * u + si * v),
        3 * y,
        z + 3 * (co * v - si * u),
        3 * width,
        3 * height,
        3 * depth,
        a,
      );
    const office = h === 13;
    const stone = office
      ? 0xc5c4b8
      : [0xc1b9ab, 0xcac7b9, 0xb6b6aa, 0xbfae9d][index % 4];
    box(stone, 0, h / 2 - 0.1, 0, w, h + 0.2, d);
    box(0x928f82, 0, 0.27, 0, w + 0.2, 0.56, d + 0.2);
    const floors = Math.max(1, Math.round(h / 3.3)),
      level = h / floors;
    for (const alongZ of [false, true]) {
      const span = alongZ ? d : w,
        half = (alongZ ? w : d) / 2;
      const bays = Math.max(2, Math.round(span / (office ? 3.15 : 4.3)));
      const pitch = (span - 1.6) / bays;
      for (const side of [-1, 1]) {
        const face = (
          color: number,
          u: number,
          y: number,
          width: number,
          height: number,
          depth: number,
        ) =>
          alongZ
            ? box(color, half * side, y, u, depth, height, width)
            : box(color, u, y, half * side, width, height, depth);
        for (let f = 0; f < floors; f++) {
          face(
            f % 2 ? 0x788989 : 0x697d7f,
            0,
            (f + 0.53) * level,
            span - 1.6,
            level * 0.5,
            0.22,
          );
          face(0xb8b5a8, 0, (f + 0.27) * level, span - 1.2, 0.14, 0.42);
        }
        for (let b = 1; b < bays; b++) {
          const u = (b - bays / 2) * pitch;
          face(
            stone,
            u,
            h * 0.53,
            office ? 0.44 : 0.26 * pitch,
            h * 0.91,
            0.32,
          );
        }
        face(0xededde, 0, h + 0.24, span + 0.3, 0.32, 0.25);
      }
    }
    box(tint, 0, h + 0.03, 0, w + 0.42, 0.25, d + 0.42);
    // Stair housing and low vents break up otherwise flat roofs.
    const u = -w * 0.28,
      v = -d * 0.36;
    box(stone, u, h + 0.75, v, 4.1, 1.3, 2.6);
    box(0xb2b2a7, u, h + 1.45, v, 4.4, 0.16, 2.9);
    for (let i = 0; i < (office ? 4 : 2); i++) {
      box(0xe1dfcf, u + 3.3 + i * 1.35, h + 0.55, v, 0.96, 0.82, 0.86);
      box(0x888c87, u + 3.3 + i * 1.35, h + 1, v, 0.71, 0.11, 0.6);
    }
    if (office) {
      const vertical = d > w;
      for (let r = 0; r < 6; r++)
        for (let c = 0; c < 6; c++) {
          const cross = (c - 2.5) * 2.15 - 1.6,
            run = (r - 2.5) * 7.2 + 4;
          box(
            (c + r) % 3 ? 0x61767a : 0x697e81,
            vertical ? cross : run,
            h + 0.39,
            vertical ? run : cross,
            vertical ? 2.07 : 6.55,
            0.32,
            vertical ? 6.55 : 2.07,
          );
        }
    }
  });
  district.add(shadows);
  context.finish();
}

function treeLine(T: Three, campus: Group, photos: Photos) {
  // Two crossed leaves and one crown for distant trees. The side and top
  // textures keep their silhouettes from low, oblique and overhead views.
  function leaves(key: string, size: number) {
    const photo = photos.get(key);
    if (!photo?.naturalWidth) return;
    const c = surface(size, size);
    c.getContext("2d")!.drawImage(photo, 0, 0, size, size);
    return texture(T, c);
  }
  const leaf = leaves("tree", 640),
    pine = leaves("pine", 512),
    crown = leaves("crown", 384);
  const wood = photos.get("a");
  const bark = surface(128, 312);
  const g = bark.getContext("2d")!;
  g.fillStyle = "#5c483a";
  g.fillRect(0, 0, bark.width, bark.height);
  if (wood?.naturalWidth) g.drawImage(wood, 44, 75, 128, 312, 0, 0, 128, 312);
  const trunkTexture = texture(T, bark);
  function grove(name: string, positions: Tree[], map?: Texture) {
    const group = new T.Group();
    group.name = name;
    campus.add(group);
    const one = name === "bos-tree";
    const stem = new T.InstancedMesh(
      new T.CylinderGeometry(0.38, 0.53, 1, one ? 16 : 6),
      new T.MeshLambertMaterial({ map: trunkTexture, color: 0xffe2c2 }),
      positions.length,
    );
    const planes = one ? 4 : name === "bos-inner" ? 3 : 2;
    const side = map
      ? new T.InstancedMesh(
          new T.PlaneGeometry(),
          new T.MeshBasicMaterial({ map, side: T.DoubleSide, alphaTest: 0.36 }),
          positions.length * planes,
        )
      : undefined;
    // The crown is a top view. From below it would cut a flat disc
    // across the branches when looking up from the running track.
    const top = new T.InstancedMesh(
      crown ? new T.PlaneGeometry() : new T.SphereGeometry(0.5, 8, 6),
      crown
        ? new T.MeshBasicMaterial({
            map: crown,
            side: T.FrontSide,
            alphaTest: 0.32,
          })
        : new T.MeshLambertMaterial({ color: 0x577039 }),
      positions.length,
    );
    const o = new T.Object3D(),
      color = new T.Color();
    for (const [i, [x, z, h]] of positions.entries()) {
      const angle = x * 0.652 + z * 0.341;
      o.rotation.set(0, angle, 0);
      o.position.set(x, h * 0.211, z);
      const diameter = h * (one ? 0.071 : 0.04);
      o.scale.set(diameter, h * 0.432, diameter);
      o.updateMatrix();
      stem.setMatrixAt(i, o.matrix);
      const light = 0.84 + Math.sin(angle) * 0.13;
      color.setRGB(light, 0.94 * light + 0.14, 0.84 * light + 0.11);
      for (let j = 0; side && j < planes; j++) {
        o.rotation.set(0, angle + (j * Math.PI) / planes, 0);
        o.position.set(x, h * 0.465, z);
        o.scale.set(h * (one ? 1.15 : 1.01), h, 1);
        o.updateMatrix();
        side.setMatrixAt(i * planes + j, o.matrix);
        side.setColorAt(i * planes + j, color);
      }
      o.rotation.set(crown ? -Math.PI / 2 : 0, 0, angle);
      o.position.set(x, h * 0.64, z);
      o.scale.set(h * 0.68, h * 0.68, h * 0.64);
      o.updateMatrix();
      top.setMatrixAt(i, o.matrix);
      top.setColorAt(i, color);
    }
    group.add(stem, top);
    if (side) group.add(side);
  }
  grove("bos-tree", boseongTrees.slice(0, 1), leaf);
  grove("bos-inner", boseongTrees.slice(1, 10), leaf);
  const rim = boseongTrees.slice(10);
  grove("avenue", rim, leaf);
  const shrubs: Tree[] = [];
  for (const [east, south, count, dx, dz] of [
    [21, -54, 10, 3, 0.12],
    [63, -39, 6, 0.08, 2.4],
    [-44, -59, 7, 3, -0.3],
    [-65, -42, 7, 1.3, 2.55],
    [-32, -15, 6, 0.6, 2],
    [78.6, -18, 8, -0.09, 2.15],
    [12, 26, 5, 2.13, -0.22],
    [26, 36, 8, 2.4, -0.42],
    [51, 20, 6, 1.8, -0.38],
  ]) {
    for (let i = 0; i < count; i++)
      shrubs.push([
        ...world(east + dx * i, south + dz * i),
        4 + Math.cos(i * 7) * 1.1,
      ]);
  }
  grove("plantings", shrubs, pine ?? leaf);
  // The low, clipped planting bordering the track leaves the classroom
  // doors and the southeast driveway clear. Crop only dense foliage.
  const trims: Tree[] = [];
  for (const [e, s, count, dx, dz] of [
    [-3.4, -27.5, 6, 0.85, -0.16],
    [14.3, -30.6, 9, 0.88, 0.1],
    [44.9, -27.1, 7, 0.78, 0.1],
    [51.9, -26, 5, 0.75, 0.09],
    [56.5, -25.6, 5, 0.7, 0.09],
    [59.3, -23.8, 3, 0.54, -0.13],
    [64.7, -24.6, 3, 0.5, -0.06],
    [69.2, -25.2, 5, 0.19, -0.8],
  ])
    for (let j = 0; j < count; j++) {
      const d = 1.76 + 0.35 * Math.sin(e + j * 3.7);
      trims.push([
        ...world(e + j * dx, s + j * dz + 0.08 * Math.sin(j * 3.1 + e)),
        d,
      ]);
    }
  const foliage = surface(128, 128);
  const ctx = foliage.getContext("2d")!;
  ctx.fillStyle = "#536a36";
  ctx.fillRect(0, 0, 128, 128);
  const plant = photos.get("tree");
  if (plant?.naturalWidth) {
    const w = plant.naturalWidth,
      h = plant.naturalHeight;
    ctx.drawImage(plant, w * 0.3, h * 0.18, w * 0.31, h * 0.31, 0, 0, 128, 128);
  }
  const hedge = new T.InstancedMesh(
    new T.SphereGeometry(0.5, 10, 6),
    new T.MeshLambertMaterial({ map: texture(T, foliage) }),
    trims.length,
  );
  const form = new T.Object3D();
  const hue = new T.Color();
  trims.forEach(([x, z, d], i) => {
    form.position.set(x, d * 0.32, z);
    form.scale.set(d * 1.56, d, d * 1.27);
    form.rotation.set(
      0.1 * Math.cos(x),
      0.37 * Math.sin(z),
      0.16 * Math.sin(x),
    );
    form.updateMatrix();
    hedge.setMatrixAt(i, form.matrix);
    hedge.setColorAt(
      i,
      hue.setHex([0xd8daa4, 0xededa8, 0xaabc82, 0xd9d59c][i % 4]),
    );
  });
  campus.add(hedge);
  // These ground shadows stay fixed when a foreground tree is cut away.
  // Use the actual foliage alpha so light still reaches the bed underneath.
  if (crown) {
    const trees = [...boseongTrees, ...shrubs, ...trims];
    const shadows = new T.InstancedMesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({
        map: crown,
        color: 0x151628,
        depthWrite: false,
        transparent: true,
        opacity: 0.38,
      }),
      trees.length,
    );
    const pose = new T.Object3D();
    trees.forEach(([x, z, h], i) => {
      pose.rotation.set(-Math.PI / 2, 0, i * 3.9);
      pose.scale.set(h * 1.15, h, 1);
      pose.position.set(x + h * 0.41, 0.48, z + h * 0.34);
      pose.updateMatrix();
      shadows.setMatrixAt(i, pose.matrix);
    });
    shadows.renderOrder = -2;
    campus.add(shadows);
  }
}

export function createBoseongCampus(T: Three, photos: Photos): Group {
  const campus = new T.Group();
  campus.name = "보성초등학교 · 지도 기반 수업용 모형";
  campus.userData.school = "boseong";
  addSky(T, campus);
  neighbourhood(T, campus);
  grounds(T, campus, photos);
  addFieldDetails(T, campus, photos);
  addBoseongBuildings(T, campus, photos);
  treeLine(T, campus, photos);
  return campus;
}

// The sky and distant tree line are illustrative. Sample a wrapped grid
// along the azimuth, so a full turn has no visible start or end.
export function addSky(T: Three, campus: Group) {
  const sky = surface(2048, 512);
  const g = sky.getContext("2d")!;
  const ramp = g.createLinearGradient(0, 0, 0, sky.height);
  ramp.addColorStop(0, "#7493b3");
  ramp.addColorStop(0.7, "#92afcb");
  ramp.addColorStop(1, "#d0d9dc");
  g.fillStyle = ramp;
  g.fillRect(0, 0, sky.width, sky.height);
  let seed = 34871;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const clouds = surface(sky.width, sky.height);
  const brush = clouds.getContext("2d")!;
  for (let level = 0; level < 7; level++) {
    const nx = 12 << level, ny = 5 << level;
    const tile = surface(nx + 2, ny);
    const c = tile.getContext("2d")!;
    for (let y = 0; y < ny; y++) {
      for (let x = 1; x <= nx; x++) {
        const value = Math.floor(random() * 256);
        c.fillStyle = `rgb(${value},${value},${value})`;
        c.fillRect(x, y, 1, 1);
      }
    }
    c.drawImage(tile, nx, 0, 1, ny, 0, 0, 1, ny);
    c.drawImage(tile, 1, 0, 1, ny, nx + 1, 0, 1, ny);
    brush.globalAlpha = 1 / (1 + level * 1.75);
    const unit = sky.width / nx;
    brush.drawImage(tile, -unit, 0, sky.width + 2 * unit, sky.height);
  }
  const pixels = brush.getImageData(0, 0, sky.width, sky.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const tone = data[i];
    data[i] = 218 + (tone - 100) * 0.45;
    data[i + 1] = 222 + (tone - 100) * 0.4;
    data[i + 2] = 228 + (tone - 100) * 0.34;
    data[i + 3] = 2.8 * (tone - 75);
  }
  brush.putImageData(pixels, 0, 0);
  g.drawImage(clouds, 0, 0);
  for (let x = 0; x < sky.width; x++) {
    const a = (x / sky.width) * 2 * Math.PI;
    const rise = 29 + 10 * Math.cos(5 * a) + 4 * Math.sin(17 * a)
      + 2 * Math.sin(31 * a) + random() * 3;
    g.fillStyle = "#788d7e";
    g.fillRect(x, sky.height - rise, 1, rise);
    g.fillStyle = "#576e58";
    g.fillRect(x, sky.height - rise * 0.74 - 3 * Math.sin(9 * a), 1, rise);
  }
  const map = texture(T, sky);
  map.wrapS = T.RepeatWrapping;
  const dome = new T.Mesh(
    new T.SphereGeometry(1550, 48, 20, 0, Math.PI * 2, 0, Math.PI * 0.505),
    new T.MeshBasicMaterial({ map, side: T.BackSide, depthWrite: false }),
  );
  dome.position.set(300, -2, 300);
  dome.renderOrder = -10;
  campus.add(dome);
  return dome;
}
