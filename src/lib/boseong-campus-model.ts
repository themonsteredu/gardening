import type { Group, Matrix4, Texture } from "three";
import { addBoseongBuildings, wallSheet } from "./boseong-buildings";
import { markerFoot, plots, world, campusBorder } from "./boseong-layout";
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

export const boseongFacade = (photos: Photos, gym = false) =>
  wallSheet(photos, gym ? "gym" : "front");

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

function grounds(T: Three, campus: Group, photos: Photos) {
  const yard = new T.Mesh(
    new T.PlaneGeometry(1200, 1200),
    new T.MeshBasicMaterial({ map: texture(T, boseongGround(photos)) }),
  );
  yard.name = "courtyard";
  yard.rotation.x = -Math.PI / 2;
  yard.position.set(300, 0, 300);
  campus.add(yard);

  // An individual editing layer clears just the requested patch, leaving the
  // whole-school landscape and the track intact.
  const soil = texture(T, boseongSoil(photos));
  soil.wrapS = soil.wrapT = T.RepeatWrapping;
  const mat = new T.MeshBasicMaterial({ map: soil, side: T.DoubleSide });
  for (const [i, ps] of plots.entries()) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        ps.flatMap(([x, z]) => [x, 0.4, z]),
        3,
      ),
    );
    geometry.setAttribute(
      "uv",
      new T.Float32BufferAttribute(
        ps.flatMap(([x, z]) => [x / 23, -z / 23]),
        2,
      ),
    );
    geometry.setIndex([0, 2, 1, 2, 0, 3]);
    const mesh = new T.Mesh(geometry, mat);
    mesh.name = "plot-" + i;
    mesh.visible = false;
    campus.add(mesh);
  }
  const masonry = batch(T, campus);
  const [mx, mz] = markerFoot;
  const marker = new T.Mesh(
    new T.IcosahedronGeometry(1, 2),
    new T.MeshLambertMaterial({ color: 0xbaae95 }),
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
  masonry.finish();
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
    const planes = one ? 4 : 2;
    const side = map
      ? new T.InstancedMesh(
          new T.PlaneGeometry(),
          new T.MeshBasicMaterial({ map, side: T.DoubleSide, alphaTest: 0.36 }),
          positions.length * planes,
        )
      : undefined;
    const top = new T.InstancedMesh(
      crown ? new T.PlaneGeometry() : new T.SphereGeometry(0.5, 8, 6),
      crown
        ? new T.MeshBasicMaterial({
            map: crown,
            side: T.DoubleSide,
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
      o.position.set(x, h * 0.69, z);
      o.scale.set(h * 0.84, h * 0.84, h * 0.64);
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
    [68, -11, 6, 0.31, 2.15],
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
  // These ground shadows stay fixed when a foreground tree is cut away.
  // Use the actual foliage alpha so light still reaches the bed underneath.
  if (crown) {
    const trees = [...boseongTrees, ...shrubs];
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
  neighbourhood(T, campus);
  grounds(T, campus, photos);
  addBoseongBuildings(T, campus, photos);
  treeLine(T, campus, photos);
  return campus;
}
