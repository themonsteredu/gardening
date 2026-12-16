import type { Group, Matrix4 } from "three";
import { addSchoolBuildings } from "./garden-photo-buildings";
import { addGardenSite } from "./garden-photo-site";

type Three = typeof import("three");
type Photos = ReadonlyMap<string, HTMLImageElement>;

export function createGardenCampus(T: Three, photos: Photos): Group {
  const campus = new T.Group();
  campus.name = "봉선중학교 · 사진 기반 수업용 모형";
  addGardenSite(T, campus, photos);
  addSchoolBuildings(T, campus, photos);
  addStand(T, campus, photos);
  addSurroundings(T, campus, photos);
  return campus;
}

function boxes(T: Three, parent: Group) {
  const shapes: [Matrix4, number][] = [];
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
      pitch = 0,
      roll = 0,
    ) {
      pose.position.set(x, y, z);
      pose.rotation.set(pitch, 0, roll);
      pose.scale.set(w, h, d);
      pose.updateMatrix();
      shapes.push([pose.matrix.clone(), color]);
    },
    finish() {
      const b = new T.InstancedMesh(
        new T.BoxGeometry(),
        new T.MeshLambertMaterial(),
        shapes.length,
      );
      const tint = new T.Color();
      shapes.forEach(([mat, c], i) => {
        b.setMatrixAt(i, mat);
        b.setColorAt(i, tint.setHex(c));
      });
      parent.add(b);
    },
  };
}

type Point = [number, number, number];
// A single texture and draw call for all visible panels from one photograph.
// Each crop is given by its top-left, top-right, bottom-right, bottom-left pixels.
function panels(T: Three, parent: Group, photo?: HTMLImageElement) {
  const pos: number[] = [],
    uv: number[] = [],
    tint: number[] = [],
    indices: number[] = [];
  return {
    add(crop: number[], points: Point[], light: number[]) {
      if (!photo?.naturalWidth) return;
      const n = pos.length / 3;
      for (let i = 0; i < 4; i++) {
        pos.push(...points[i]);
        uv.push(
          crop[2 * i] / photo.naturalWidth,
          1 - crop[2 * i + 1] / photo.naturalHeight,
        );
        tint.push(light[i], light[i], light[i]);
      }
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    },
    finish() {
      if (!photo || !indices.length) return;
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      geo.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
      geo.setIndex(indices);
      const map = new T.Texture(photo);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      map.needsUpdate = true;
      const m = new T.Mesh(
        geo,
        new T.MeshBasicMaterial({
          map,
          side: T.DoubleSide,
          vertexColors: true,
        }),
      );
      parent.add(m);
    },
  };
}

// A is an oblique view of the actual materials used in this teaching scene.
// Follow the stripe seams on its curved fabric and the joints in its concrete.
function addStand(T: Three, parent: Group, photos: Photos) {
  const stand = new T.Group();
  stand.name = "canopy";
  parent.add(stand);
  const metal = boxes(T, stand),
    box = metal.add;
  const photo = photos.get("a"),
    sheet = panels(T, stand, photo);
  const seams = [
    [493, 520, 50],
    [645, 693, 67],
    [759, 829, 81],
    [849, 941, 92],
    [920, 1027, 100],
  ];
  const risers = [
    [5, 384, 490, 348, 490, 377, 5, 421],
    [5, 440, 490, 392, 490, 420, 5, 475],
    [5, 501, 490, 436, 490, 465, 5, 535],
    [5, 576, 490, 499, 490, 511, 5, 598],
  ];
  for (const [l, r, h] of [
    [20, 159, 12],
    [190, 328, 12],
    [159, 190, 15],
  ]) {
    const length = r - l,
      center = (l + r) / 2,
      mid = l === 159;
    const bays = mid ? 2 : 8;
    // Bow the side awnings across the aisle. The raised centre arch faces
    // the pitch, perpendicular to the two long awnings.
    const count = mid ? 6 : 32;
    const pitch = (mid ? 19 : length) / count;
    const point = (u: number, t: number): Point => {
      const y =
        h + (mid ? 5.4 : 3.4) * (1 - t * t) - 0.06 * Math.sin(1.2 * u) ** 2;
      return mid
        ? [center + (t * length) / 2, y, -36 + u * pitch]
        : [r - u * pitch, y, -26.5 - t * 9.5];
    };
    for (let i = 0; i < count; i++) {
      const source = (i + 2 * Math.floor(i / 6)) % 4;
      const edge = (j: number, t: number) => {
        const [x, x2, y] = seams[j];
        return [
          x + (x2 - x) * Math.abs(t) + (j === 0 ? 6 : j === 4 ? -6 : 0),
          4 + (y - 6) * Math.abs(t),
        ];
      };
      for (let j = -10; j < 10; j++) {
        const t = j / 10,
          v = (j + 1) / 10;
        const a = point(i, t),
          b = point(i + 1, t),
          d = point(i, v),
          e = point(i + 1, v);
        const shade = (s: number) =>
          (1 - 0.33 * s * s + 0.08 * s) * (0.96 + 0.04 * Math.sin(29 * i));
        if (photo)
          sheet.add(
            [
              ...edge(source, t),
              ...edge(source + 1, t),
              ...edge(source + 1, v),
              ...edge(source, v),
            ],
            [a, b, e, d],
            [shade(t), shade(t), shade(v), shade(v)],
          );
        else
          box(
            i % 2 ? 0xe7e8dc : 0x80b394,
            (a[0] + e[0]) / 2,
            (a[1] + e[1]) / 2,
            (a[2] + e[2]) / 2,
            mid ? length / 20 : pitch,
            0.15,
            mid ? pitch : 1.1,
          );
        if (!mid && i % 2 === 0) {
          const dy = d[1] - a[1];
          box(
            0x867452,
            a[0],
            (a[1] + d[1]) / 2 - 0.14,
            (a[2] + d[2]) / 2,
            0.14,
            0.22,
            Math.hypot(0.95, dy) + 0.03,
            Math.atan2(dy, 0.95),
          );
        }
        if (mid && (i === 0 || i === count - 1)) {
          box(
            0x9d8358,
            (a[0] + d[0]) / 2,
            (a[1] + d[1]) / 2 - 0.18,
            i === 0 ? -36 : -17,
            Math.hypot(length / 20, d[1] - a[1]) + 0.03,
            0.27,
            0.32,
            0,
            Math.atan2(d[1] - a[1], length / 20),
          );
        }
      }
    }
    // Wider landing at the classroom wall and four individual risers.
    // Recesses and the edges of each tread have different exposure.
    const steps = mid ? 7 : 4;
    for (let i = 0; i < steps; i++) {
      const rise = mid ? 0.89 : 0.92,
        y = (steps - i) * rise;
      const z = mid ? -20.1 - 2.65 * i : -26.25 - 3.25 * i;
      const back = i === 0 ? -17 : z + (mid ? 2.65 : 3.25);
      box(
        mid ? 0xb9ab98 : 0x665d51,
        center,
        y / 2 - 0.03,
        (z + back) / 2,
        length,
        y - 0.02,
        back - z,
      );
      if (mid) continue;
      for (let b = 0; b < bays; b++) {
        const x = r - (b * length) / bays,
          x2 = x - length / bays;
        const light =
          [0.49, 0.65, 0.82, 1.03][i] * (1 + 0.06 * Math.cos(b * 11));
        sheet.add(
          risers[i],
          [
            [x, y, z - 0.02],
            [x2, y, z - 0.02],
            [x2, y - rise, z - 0.02],
            [x, y - rise, z - 0.02],
          ],
          [light, light, 0.61 * light, 0.61 * light],
        );
        sheet.add(
          i === 0
            ? [9, 349, 460, 320, 460, 345, 9, 375]
            : [17, 542, 469, 480, 469, 496, 17, 569],
          [
            [x, y, back],
            [x2, y, back],
            [x2, y, z],
            [x, y, z],
          ],
          [0.27 * light, 0.27 * light, 0.83 * light, 0.83 * light],
        );
      }
      box(0xb3a896, center, y - 0.01, z - 0.02, length, 0.045, 0.068);
    }
    if (mid) {
      box(0xc0b29a, 174.5, 2.5, -36, 23, 5, 4.2);
      box(0x796952, 174.5, 5.1, -36, 23.6, 0.24, 4.6);
      for (const x of [164, 185]) {
        box(0x867768, x, 7.2, -36, 0.4, 4.4, 0.4);
        box(0x867768, x, 9.4, -26, 0.37, 0.35, 20);
      }
    }
    for (let i = 0; i <= bays; i++) {
      const x = l + (length * i) / bays;
      for (const z of [-34.6, -18.3]) {
        const foot = mid ? 0 : z < -30 ? 0.92 : 3.68;
        box(0xb79f79, x, (h + foot) / 2, z, 0.48, h - foot, 0.56);
        box(0x665239, x, foot + 0.11, z, 0.66, 0.22, 0.67);
        sheet.add(
          [509, 70, 528, 70, 542, 470, 521, 471],
          [
            [x + 0.25, h, z - 0.29],
            [x - 0.25, h, z - 0.29],
            [x - 0.25, foot, z - 0.29],
            [x + 0.25, foot, z - 0.29],
          ],
          [0.38, 0.4, 1, 0.83],
        );
        box(
          0x856e49,
          x,
          h - 0.64,
          z + Math.sign(-26 - z) * 1.35,
          0.21,
          4.3,
          0.22,
          Math.sign(-26 - z) * 0.79,
        );
        box(0x493e30, x, h - 0.6, z, 0.64, 0.14, 0.84);
      }
      box(0x77603e, x, h - 0.4, -26.5, 0.34, 0.34, 19);
    }
    for (const z of [-36, -17]) {
      box(0x8d7554, center, h - 0.14, z, length, 0.22, 0.28);
      box(0xded8bf, center, h - 0.04, z, length, 0.09, 0.35);
      box(
        0x756346,
        center,
        h - 0.82,
        z + Math.sign(-26 - z) * 1.44,
        length,
        0.32,
        0.32,
      );
    }
  }
  sheet.finish();
  metal.finish();
  const rails = boxes(T, parent);
  // Field-side railing, with a stone base and slim uprights beside garden C.
  for (let i = 0; i <= 120; i++) {
    const z = -189 + i * 1.2;
    rails.add(
      i % 10 === 0 ? 0x4b504d : 0x63645b,
      -21,
      3.9,
      z,
      0.15,
      6.7,
      i % 10 === 0 ? 0.28 : 0.11,
    );
  }
  rails.add(0xa9a597, -21, 0.5, -117, 0.92, 1, 144);
  for (const h of [1.35, 6.55, 7.1])
    rails.add(0x545851, -21, h, -117, 0.14, 0.16, 144);
  rails.finish();
}

// The streets and roof lines outside the photographed grounds are illustrative.
// The distant skyline uses only the housing band above the school in the reference.
// Its cylindrical UVs sweep with the camera, independent of the near buildings.
function addSurroundings(T: Three, parent: Group, photos: Photos) {
  let seed = 761;
  const rand = () =>
    ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const photo = photos.get("front");
  if (photo) {
    // Feather the edges of neighbouring strips rather than mirror the towers.
    // Each crop starts on a different building. Repeat the first overlap at
    // the far edge for continuous motion through north.
    const panorama = document.createElement("canvas");
    panorama.width = 3072;
    panorama.height = 112;
    const context = panorama.getContext("2d")!;
    for (let i = -1; i < 8; i++) {
      const x = i * 384,
        source = [301, 367, 323, 353, 307, 379, 341, 303][(i + 8) % 8];
      context.drawImage(photo, source + 24, 169, 384, 112, x + 24, 0, 384, 112);
      for (let n = 0; n < 24; n++) {
        context.globalAlpha = n / 24;
        context.drawImage(photo, source + n, 169, 1, 112, x + n, 0, 1, 112);
      }
      context.globalAlpha = 1;
    }
    const map = new T.CanvasTexture(panorama);
    map.colorSpace = T.SRGBColorSpace;
    map.wrapS = T.RepeatWrapping;
    // A soft upper band keeps the panorama continuous on tall tablet screens.
    const geom = new T.CylinderGeometry(460, 460, 360, 168, 2, true);
    const uv = geom.attributes.uv,
      pos = geom.attributes.position;
    const colors = [];
    for (let i = 0; i < uv.count; i++) {
      const row = Math.round(uv.getY(i) * 2);
      pos.setY(i, [-4, 101, 255][row]);
      uv.setXY(i, uv.getX(i), [0, 0.86, 1][row]);
      colors.push(1, 1, 1, row === 2 ? 0 : 1);
    }
    geom.setAttribute("color", new T.Float32BufferAttribute(colors, 4));
    const ring = new T.Mesh(
      geom,
      new T.MeshBasicMaterial({
        map,
        side: T.BackSide,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
      }),
    );
    ring.name = "skyline";
    ring.position.set(186, 0, -50);
    parent.add(ring);
  }
  const texture = document.createElement("canvas");
  texture.width = texture.height = 1536;
  const c = texture.getContext("2d")!;
  c.translate(768, 768);
  c.translate(-186, 50);
  c.fillStyle = "#868c69";
  c.fillRect(-590, -830, 1550, 1550);
  const concrete = photos.get("concrete");
  if (concrete) {
    c.globalCompositeOperation = "multiply";
    c.globalAlpha = 0.62;
    c.drawImage(concrete, -590, -830, 1550, 1550);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }
  for (const [x, z, w, h] of [
    [-64, -265, 495, 432],
    [-245, -432, 839, 776],
  ]) {
    c.strokeStyle = "#b5afa0";
    c.lineWidth = 24;
    c.strokeRect(x, z, w, h);
    c.strokeStyle = "#666961";
    c.lineWidth = 17;
    c.strokeRect(x, z, w, h);
    c.strokeStyle = "#dbc291";
    c.lineWidth = 0.85;
    c.setLineDash([6, 3]);
    c.strokeRect(x, z, w, h);
    c.setLineDash([]);
  }
  // Beyond the near houses the high camera sees only roofs, roads and tree crowns.
  // Bake that outer band into the ground instead of adding more geometry.
  const topView = photos.get("crown");
  let edgeSeed = 3209;
  const noise = () =>
    ((edgeSeed = (Math.imul(edgeSeed, 1664525) + 1013904223) | 0) >>> 0) /
    4294967296;
  for (let row = -18; row <= 18; row++) {
    for (let col = -18; col <= 18; col++) {
      const x = 186 + col * 44 + noise() * 8,
        z = -50 + row * 44 + noise() * 8;
      if (Math.hypot(x - 186, z + 50) < 445) continue;
      if (row % 5 === 0 || col % 5 === 0) {
        c.fillStyle = "#777b70";
        c.fillRect(x - 28, z - 26, 52, 51);
      }
      if (noise() < 0.58) {
        const width = 24 + noise() * 12,
          depth = 21 + noise() * 14;
        c.fillStyle = "#3c4538";
        c.fillRect(x - 8, z - 11, width + 5, depth + 5);
        c.fillStyle = ["#70817a", "#758776", "#91725d", "#b0a58e", "#7a8d94"][
          Math.floor(noise() * 5)
        ];
        c.fillRect(x - 15, z - 15, width, depth);
        c.fillStyle = "#d1cdbd";
        c.fillRect(x - 10, z - 10, 9, 6);
      }
      if (topView) {
        c.drawImage(topView, x - 33, z - 32, 31, 34);
        c.drawImage(topView, x - 20, z - 39, 28, 27);
      }
    }
  }
  // Mix roof and window details from nearby buildings in the school
  // photograph. Positions outside the grounds are illustrative. Use
  // real depth for the houses nearest the camera, then let the distant row
  // transition into the photographic background behind them.
  const houses = panels(T, parent, photo);
  const walls = [
    [139, 388, 222, 379, 225, 421, 141, 430],
    [87, 392, 126, 387, 128, 423, 89, 428],
    [791, 303, 849, 308, 848, 329, 791, 325],
    [879, 374, 954, 380, 949, 431, 875, 420],
    [708, 298, 760, 301, 759, 326, 708, 323],
    [602, 293, 651, 296, 651, 317, 602, 313],
  ];
  const roofs = [
    [96, 323, 201, 317, 216, 339, 96, 346],
    [173, 265, 196, 262, 206, 267, 168, 266],
    [258, 276, 272, 275, 284, 279, 254, 280],
    [324, 252, 337, 252, 340, 254, 321, 254],
    [112, 319, 212, 313, 231, 337, 123, 345],
  ];
  const trees: [number, number, number][] = [];
  function tree(x: number, z: number, size: number) {
    trees.push([x, z, size]);
    c.fillStyle = "#182c18aa";
    c.beginPath();
    c.ellipse(x + 7, z + 6, 0.54 * size, 0.37 * size, 0.6, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = -5; i <= 5; i++) {
    for (let j = -4; j <= 4; j++) {
      // Different street angles break up the uniform grid of identical boxes.
      const u = 186 + i * 87,
        v = -50 + j * 96;
      const angle = 0.48 * (rand() - 0.5);
      const cs = Math.cos(angle),
        sn = Math.sin(angle);
      for (let k = 0; k < 4; k++) {
        const x = u + (k % 2 ? 19 : -19) + rand() * 10,
          z = v + (k < 2 ? 21 : -21) + rand() * 10;
        if (x > -95 && x < 459 && z > -294 && z < 197) continue;
        if (Math.hypot(x - 186, z + 50) > 460) continue;
        if (rand() < 0.31 || !photo) {
          tree(x, z, 27 + rand() * 19);
          tree(x + rand() * 18, z + rand() * 18, 24 + rand() * 12);
          continue;
        }
        const w = 25 + rand() * 14,
          d = 19 + rand() * 12,
          h = 11 + rand() * 11;
        const at = (a: number, b: number, y: number): Point => [
          x + a * cs + b * sn,
          y,
          z - a * sn + b * cs,
        ];
        const corners = (y: number, dx: number, dz: number) => [
          at(-dx, -dz, y),
          at(dx, -dz, y),
          at(dx, dz, y),
          at(-dx, dz, y),
        ];
        const top = corners(h, w / 2, d / 2),
          bottom = corners(-1, w / 2, d / 2);
        const wall = Math.floor(rand() * walls.length);
        const tint = 0.55 + rand() * 0.34;
        for (let side = 0; side < 4; side++) {
          const next = (side + 1) % 4;
          const lit = tint * [1, 0.61, 0.53, 0.94][side];
          houses.add(
            walls[(wall + side) % walls.length],
            [top[side], top[next], bottom[next], bottom[side]],
            [lit, lit, lit * 0.56, lit * 0.45],
          );
        }
        const material = roofs[Math.floor(rand() * roofs.length)];
        const overhang = corners(h + 0.05, w / 2 + 0.83, d / 2 + 0.83);
        const pitch = 2 + rand() * 4;
        const ridge = corners(h + pitch, w / 2 - pitch * 1.2, 0.05);
        for (let side = 0; side < 4; side++) {
          const next = (side + 1) % 4;
          const lit = tint * [0.85, 0.46, 0.42, 0.73][side];
          houses.add(
            [93, 382, 183, 373, 183, 378, 93, 387],
            [
              overhang[side],
              overhang[next],
              [overhang[next][0], h - 0.7, overhang[next][2]],
              [overhang[side][0], h - 0.7, overhang[side][2]],
            ],
            [0.34, 0.34, 0.19, 0.19],
          );
          houses.add(
            material,
            [ridge[side], ridge[next], overhang[next], overhang[side]],
            [lit, lit, 0.89 * lit, 0.91 * lit],
          );
        }
        c.fillStyle = "#242b22c4";
        c.fillRect(x - w / 2, z - d / 2, w + 12, d + 11);
        tree(x - 20 + rand() * 9, z + 14, 19 + rand() * 15);
        if (rand() < 0.74) tree(x + 16, z - 16, 18 + rand() * 14);
      }
    }
  }
  houses.finish();
  for (let i = 0; i < 44; i++) {
    const x = -46 + 10.7 * i,
      z = -250 + 9.2 * i;
    tree(x, 143 + rand() * 14, 21 + rand() * 21);
    tree(x, -252 + rand() * 11, 18 + rand() * 15);
    tree(-44 + rand() * 14, z, 19 + rand() * 20);
    tree(403 + rand() * 10, z, 18 + rand() * 19);
  }
  const map = new T.CanvasTexture(texture);
  map.colorSpace = T.SRGBColorSpace;
  const ground = new T.Mesh(
    new T.PlaneGeometry(1536, 1536),
    new T.MeshBasicMaterial({ map }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(186, -1, -50);
  parent.add(ground);
  const foliage = photos.get("tree");
  if (!foliage) return;
  const soft = document.createElement("canvas");
  soft.width = soft.height = 320;
  soft.getContext("2d")!.drawImage(foliage, 0, 0, 320, 320);
  const leaves = new T.CanvasTexture(soft);
  leaves.colorSpace = T.SRGBColorSpace;
  leaves.needsUpdate = true;
  const sides = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: leaves,
      side: T.DoubleSide,
      alphaTest: 0.36,
    }),
    trees.length * 2,
  );
  const o = new T.Object3D(),
    color = new T.Color();
  for (const [i, [x, z, h]] of trees.entries()) {
    o.position.set(x, h * 0.46 - 1, z);
    o.scale.set(h * 1.12, h, 1);
    const angle = rand() * Math.PI;
    const tint = color.setRGB(
      0.36 + rand() * 0.41,
      0.48 + rand() * 0.36,
      0.46 + rand() * 0.38,
    );
    for (let j = 0; j < 2; j++) {
      o.rotation.set(0, angle + (j * Math.PI) / 2, 0);
      o.updateMatrix();
      sides.setMatrixAt(i * 2 + j, o.matrix);
      sides.setColorAt(i * 2 + j, tint);
    }
  }
  parent.add(sides);
  const crown = photos.get("crown");
  if (crown) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    c.getContext("2d")!.drawImage(crown, 0, 0, 256, 256);
    const top = new T.CanvasTexture(c);
    top.colorSpace = T.SRGBColorSpace;
    const canopy = new T.InstancedMesh(
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({ map: top, alphaTest: 0.4 }),
      trees.length,
    );
    for (const [i, [x, z, h]] of trees.entries()) {
      o.position.set(x, h * 0.69, z);
      o.scale.set(h * 0.91, h * 0.91, 1);
      o.rotation.set(-Math.PI / 2, 0, i * 2.4);
      o.updateMatrix();
      canopy.setMatrixAt(i, o.matrix);
      canopy.setColorAt(i, color.setRGB(0.46, 0.57 + rand() * 0.26, 0.44));
    }
    parent.add(canopy);
  }
}
