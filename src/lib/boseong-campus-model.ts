import type { Group, Matrix4, Texture } from "three";
import { boseongBeds, boseongBlocks } from "./boseong-orbit";
import { boseongTrees, boseongGround, boseongSoil } from "./boseong-site";

type Three = typeof import("three");
type Photos = ReadonlyMap<string, HTMLImageElement>;
type Tree = [number, number, number];
const facades = new WeakMap<Photos, Map<boolean, HTMLCanvasElement>>();

function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// A contains the tall round-headed gym windows. C and D supply the running
// bond brickwork and reflected trees in the classroom glazing. Use only these
// school-specific details for both the WebGL and Canvas versions.
export function boseongFacade(photos: Photos, gym = false): HTMLCanvasElement {
  const cache = facades.get(photos) ?? new Map<boolean, HTMLCanvasElement>();
  const cached = cache.get(gym);
  if (cached) return cached;
  const canvas = surface(1024, 512);
  const c = canvas.getContext("2d")!;
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  rect("#ab7052", 0, 0, 1024, 512);
  const brick = photos.get("c"),
    glazing = photos.get("d"),
    arch = photos.get("a");
  if (brick?.naturalWidth) {
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 8; j++)
        c.drawImage(brick, 434, 88, 86, 73, i * 86, j * 73, 86, 73);
  }
  const shade = c.createLinearGradient(0, 0, 0, 512);
  shade.addColorStop(0, "#08233580");
  shade.addColorStop(0.08, "transparent");
  shade.addColorStop(0.85, "transparent");
  shade.addColorStop(1, "#33281875");
  c.fillStyle = shade;
  c.fillRect(0, 0, 1024, 512);
  if (gym) {
    for (let i = 0; i < 6; i++) {
      const x = ((i + 0.5) * 1024) / 6;
      const outline = (r: number, bottom: number) => {
        c.beginPath();
        c.arc(x, 141, r, Math.PI, 2 * Math.PI);
        c.lineTo(x + r, bottom);
        c.lineTo(x - r, bottom);
        c.closePath();
      };
      outline(73, 323);
      c.fillStyle = "#edd3a7";
      c.fill();
      c.save();
      outline(63, 310);
      c.clip();
      rect("#1a4948", x - 64, 70, 128, 240);
      if (arch?.naturalWidth)
        c.drawImage(arch, 492, 135, 108, 154, x - 64, 72, 128, 238);
      c.restore();
      rect("#c9d693", x - 65, 324, 130, 47);
      rect("#f3e0c1", x - 71, 372, 142, 10);
      rect("#294443", x - 58, 382, 116, 104);
      if (brick?.naturalWidth)
        c.drawImage(brick, 646, 205, 142, 99, x - 58, 382, 116, 104);
    }
  } else {
    for (let j = 0; j < 3; j++) {
      const y = 10 + j * 166;
      rect(j === 2 ? "#344454" : "#ddd2ba", 0, y, 1024, j === 2 ? 31 : 9);
      rect("#1c14164f", 0, y + (j === 2 ? 31 : 9), 1024, 7);
      for (let i = 0; i < 6; i++) {
        const x = ((i + 0.5) * 1024) / 6;
        rect("#664636", x - 71, y + 39, 142, 96);
        rect("#d7dbd7", x - 68, y + 40, 136, 91);
        rect("#375053", x - 65, y + 42, 130, 86);
        if (glazing?.naturalWidth && (i + j) % 3 === 0) {
          c.drawImage(glazing, 1290, 53, 272, 187, x - 65, y + 42, 130, 86);
        } else if (brick?.naturalWidth) {
          c.drawImage(
            brick,
            641 + ((i + j) % 2) * 99,
            206,
            194,
            100,
            x - 65,
            y + 42,
            130,
            86,
          );
        }
        rect("#f4eadb", x - 71, y + 131, 142, 5);
        rect("#37201c47", x - 71, y + 136, 142, 4);
      }
    }
  }
  rect("#978a7b", 0, 496, 1024, 16);
  rect("#f6e6d3", 0, 496, 1024, 3);
  cache.set(gym, canvas);
  facades.set(photos, cache);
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

function building(
  T: Three,
  campus: Group,
  photos: Photos,
  name: "main" | "gym",
) {
  const group = new T.Group();
  group.name = name;
  campus.add(group);
  const [l, t, r, b, , h] = boseongBlocks[name];
  const cx = (l + r) / 2,
    cz = (t + b) / 2,
    w = r - l,
    d = b - t;
  const gym = name === "gym",
    n = gym ? 1 : 4;
  const { add: box, finish } = batch(T, group);
  const blue = 0x31485d,
    white = 0xe8dfce;
  const map = texture(T, boseongFacade(photos, gym));
  map.wrapS = T.RepeatWrapping;
  const mat = new T.MeshBasicMaterial({ map });
  for (let side = 0; side < 4; side++) {
    const along = side % 2 === 0,
      length = along ? w : d,
      sign = side < 2 ? 1 : -1;
    const x = along ? cx : cx + (sign * w) / 2,
      z = along ? cz + (sign * d) / 2 : cz;
    const pane = new T.PlaneGeometry(length, h);
    const uv = pane.getAttribute("uv");
    if (along) for (let j = 0; j < uv.count; j++) uv.setX(j, uv.getX(j) * n);
    const wall = new T.Mesh(pane, mat);
    wall.rotation.y = (side * Math.PI) / 2;
    wall.position.set(x, h / 2, z);
    group.add(wall);
    const band = (color: number, y: number, height: number, depth: number) =>
      box(
        color,
        x,
        y,
        z,
        along ? length : depth,
        height,
        along ? depth : length,
      );
    band(blue, h - 0.56, 2.2, 1.05);
    band(white, h + 0.66, 0.28, 1.2);
    band(0xada091, 0.55, 1.1, 0.52);
    if (!gym) {
      band(blue, h * 0.306, 2.17, 0.65);
      for (let j = 0; j < 3; j++)
        band(white, h * (0.085 + j * 0.325), 0.25, 0.77);
      const count = along ? 8 : 2;
      for (let j = 0; j <= count; j++) {
        const shift = (j / count - 0.5) * length;
        box(
          j % 2 ? 0xc9c2b1 : blue,
          x + (along ? shift : 0),
          h / 2,
          z + (along ? 0 : shift),
          0.92,
          h,
          0.92,
        );
      }
    }
  }
  const roof = photos.get("concrete");
  const roofMap = roof?.naturalWidth ? texture(T, roof) : null;
  if (roofMap) {
    roofMap.wrapS = roofMap.wrapT = T.RepeatWrapping;
    roofMap.repeat.set(w / 45, d / 45);
  }
  const deck = new T.Mesh(
    new T.PlaneGeometry(w, d),
    new T.MeshLambertMaterial({
      map: roofMap,
      color: gym ? 0x7799a1 : 0x8a9da1,
    }),
  );
  deck.position.set(cx, h - 0.7, cz);
  deck.rotation.x = -Math.PI / 2;
  group.add(deck);
  for (let j = 0; j < (gym ? 2 : 6); j++) {
    const x = l + 14 + Math.floor(j / 2) * 92 + (j % 2) * 8;
    box(0xb7b8ae, x, h + 0.6, t + 9, 6, 2.4, 5);
    box(0x525f64, x, h + 1.85, t + 9, 5.4, 0.18, 4.2);
    for (let k = -2; k <= 2; k++)
      box(0xb4b5ae, x + k, h + 1.97, t + 9, 0.09, 0.12, 4.22);
  }
  if (!gym) {
    // Entrance canopy and recessed glass doors, clear of the C and D beds.
    const doorX = l + w * 0.32;
    box(0x354d55, doorX, 5, b + 0.25, 18, 10, 0.6);
    box(0xe5dcc5, doorX, 10.2, b + 4, 28, 0.72, 9);
    box(blue, doorX, 10.8, b + 4, 28.5, 0.9, 9.4);
    for (const shift of [-12, 12])
      box(white, doorX + shift, 5, b + 7, 0.82, 10, 0.82);
    for (let i = -3; i <= 3; i++)
      box(0xc4c6bb, doorX + i * 2.9, 5, b + 0.65, 0.16, 10, 0.18);
    for (let i = 0; i < 3; i++)
      box(0xc9c2b2, doorX, 1 - i * 0.34, b + 1.5 + i * 1.1, 24, 0.68, 2.9);
    // Ochre cladding and the black handrail near the garden by the windows.
    box(0xdcb463, r - 19, 12, b + 0.47, 38, 3, 1);
    for (let i = 0; i < 27; i++)
      box(0x9d7740, r - 37 + i * 1.4, 12, b + 1.02, 0.07, 3, 0.09);
    const rail = 0x323031;
    box(0xb7ae9b, r - 36, 0.41, b + 6, 72, 0.82, 1.1);
    for (let i = 0; i <= 72; i++) box(rail, r - i, 2.1, b + 6, 0.14, 3.5, 0.14);
    for (const y of [1, 3.6, 4.1]) box(rail, r - 36, y, b + 6, 72, 0.19, 0.2);
  }
  finish();
}

function grounds(T: Three, campus: Group, photos: Photos) {
  const yard = new T.Mesh(
    new T.PlaneGeometry(600, 400),
    new T.MeshBasicMaterial({ map: texture(T, boseongGround(photos)) }),
  );
  yard.name = "courtyard";
  yard.rotation.x = -Math.PI / 2;
  yard.position.set(300, 0, 200);
  campus.add(yard);

  // Keep texel density when the camera approaches a bed. The additional
  // vertex rows darken only the narrow band of earth touching the kerb.
  const soilDetail = surface(1024, 1024);
  const earth = soilDetail.getContext("2d")!;
  earth.drawImage(boseongSoil(photos), 0, 0, 1024, 1024);
  const topsoil = photos.get("c");
  if (topsoil?.naturalWidth) {
    earth.globalAlpha = 0.45;
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        earth.setTransform(x, 0, 0, y, 512, 512);
        earth.drawImage(topsoil, 470, 426, 988, 495, 0, 0, 512, 512);
      }
  }
  const soil = texture(T, soilDetail);
  soil.wrapS = soil.wrapT = T.RepeatWrapping;
  const tiles = new T.MeshBasicMaterial({ map: soil, vertexColors: true });
  const fence = batch(T, campus);
  const concrete = photos.get("concrete");
  const stone = concrete?.naturalWidth ? texture(T, concrete) : undefined;
  const rocks = batch(T, campus, true, stone);
  for (const [id, [x, z, X, Z]] of boseongBeds.entries()) {
    const w = X - x,
      d = Z - z;
    const geom = new T.PlaneGeometry(w, d, 4, 4);
    const pos = geom.getAttribute("position"),
      uv = geom.getAttribute("uv");
    const tint = [];
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 5; i++) {
        const index = i + j * 5;
        const u = [0, 1.3, w * 0.5, w - 1.3, w][i],
          v = [0, 1.3, d * 0.5, d - 1.3, d][j];
        pos.setXYZ(index, u - w / 2, d / 2 - v, 0);
        uv.setXY(index, (x + u) / 37, 1 - (z + v) / 37);
        const edge = i === 0 || j === 0 || i === 4 || j === 4;
        const tone = (edge ? 0.57 : 1) * (id === 0 ? 0.81 : 1);
        tint.push(tone, tone, tone);
      }
    geom.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    const bed = new T.Mesh(geom, tiles);
    bed.position.set(x + w / 2, 0.4, z + d / 2);
    bed.rotation.x = -Math.PI / 2;
    bed.name = "courtyard";
    campus.add(bed);
    for (let side = 0; side < 4; side++) {
      const along = side % 2 === 0;
      const length = along ? w + 2.6 : d;
      const count = Math.ceil(length / (id >= 4 ? 3.9 : 4.6));
      for (let i = 0; i < count; i++) {
        const offset = ((i + 0.5) * length) / count;
        const a = along ? x - 1.3 + offset : side === 1 ? X + 0.65 : x - 0.65;
        const b = along ? (side === 0 ? z - 0.65 : Z + 0.65) : z + offset;
        const seed = i * 31 + side * 81 + id * 27;
        if (id >= 4) {
          const shade = [0xe2dacf, 0xede8d8, 0xc9c2b1, 0xfff5df][seed % 4];
          const h = 1.85 + Math.sin(seed * 4.91) * 0.9;
          rocks.add(
            shade,
            a,
            0.09,
            b,
            along ? 4.31 : 1.89,
            h,
            along ? 1.9 : 4.27,
            Math.sin(seed * 5.71) * 0.21,
          );
        } else {
          const shade = [0xd1c6b6, 0xc8bcae, 0xd9cfc0, 0xcfc8bd][seed % 4];
          fence.add(
            shade,
            a,
            0.32,
            b,
            along ? length / count - 0.061 : 1.25,
            0.64,
            along ? 1.25 : length / count - 0.061,
          );
        }
      }
    }
  }
  // A single rounded, uninscribed school marker at the E approach.
  const marker = new T.Mesh(
    new T.IcosahedronGeometry(1, 2),
    new T.MeshLambertMaterial({ color: 0xfaf8ec, map: stone ?? null }),
  );
  marker.position.set(515, 3.05, 139);
  marker.scale.set(6, 4.1, 1.9);
  marker.rotation.set(0, -0.21, -0.12);
  campus.add(marker);
  fence.add(0x9b9589, 515, 0.56, 139, 13, 1.12, 4.1, -0.21);
  // The low green boundary mesh along the east side of the stone garden.
  for (let i = 0; i <= 13; i++)
    fence.add(0x286642, 584, 3.2, 45 + i * 9.5, 0.37, 6.4, 0.37);
  for (let j = 0; j < 6; j++)
    fence.add(0x478057, 584, j + 1, 106.75, 0.092, 0.083, 123.5);
  for (let i = 0; i < 124; i++)
    fence.add(0x478057, 584, 3.13, 45 + i, 0.066, 5.7, 0.067);
  rocks.finish();
  fence.finish();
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
  const far: Tree[] = [];
  // A planted boundary keeps the terrain continuous past the school gate.
  // Vary the height of the distant treeline without inventing nearby streets.
  for (let i = 0; i < 245; i++) {
    const a = (i * 2 * Math.PI) / 245,
      wave = Math.sin(i * 35);
    const radius = 465 + wave * 102;
    const h = 48 + 24 * Math.sin(i * 17.7);
    far.push([300 + Math.cos(a) * radius, 200 + Math.sin(a) * radius, h]);
  }
  grove("woodland", rim.concat(far), leaf);
  const shrubs: Tree[] = [];
  for (const [x, z, n] of [
    [50, 127, 10],
    [451, 252, 10],
    [486, 58, 8],
    [187, 105, 8],
    [302, 154, 8],
    [397, 218, 6],
  ]) {
    for (let i = 0; i < n; i++)
      shrubs.push([
        x + i * 7,
        z + Math.sin(i * 5) * 2,
        5 + Math.cos(i * 7) * 1.4,
      ]);
  }
  grove("plantings", shrubs, pine ?? leaf);
  // These ground shadows stay fixed when a foreground tree is cut away.
  // Use the actual foliage alpha so light still reaches the bed underneath.
  if (crown) {
    const trees = [...boseongTrees.slice(0, 10), ...shrubs, ...far];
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

function backdrop(T: Three, campus: Group, photos: Photos) {
  const textureSource = photos.get("concrete");
  const map = textureSource?.naturalWidth ? texture(T, textureSource) : null;
  if (map) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(8.7, 8.7);
  }
  const terrain = new T.PlaneGeometry(2400, 2400, 84, 84);
  const pos = terrain.getAttribute("position");
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getY(i);
    const radius = Math.hypot(x, z);
    const rise = T.MathUtils.smoothstep(radius, 490, 960);
    const wave =
      Math.sin(x * 0.02) +
      Math.sin(z * 0.019) +
      Math.cos(x * 0.012 + z * 0.031) * 0.45;
    pos.setZ(i, -0.55 + (87 + wave * 24) * rise);
    const value = 0.6 + wave * 0.047;
    colors.push(
      0.36 * value + 0.08 * rise,
      0.55 * value,
      0.19 * value + 0.19 * rise,
    );
  }
  terrain.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  const hill = new T.Mesh(
    terrain,
    new T.MeshBasicMaterial({ map, vertexColors: true }),
  );
  hill.rotation.x = -Math.PI / 2;
  hill.position.set(300, 0, 200);
  campus.add(hill);
}

export function createBoseongCampus(T: Three, photos: Photos): Group {
  const campus = new T.Group();
  campus.name = "보성초등학교 · 사진 기반 수업용 모형";
  campus.userData.school = "boseong";
  backdrop(T, campus, photos);
  grounds(T, campus, photos);
  building(T, campus, photos, "main");
  building(T, campus, photos, "gym");
  treeLine(T, campus, photos);
  return campus;
}
