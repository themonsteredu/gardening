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

// Two continuous barrel awnings and the raised central landing as seen from the field.
function addStand(T: Three, parent: Group, photos: Photos) {
  const stand = new T.Group();
  stand.name = "canopy";
  parent.add(stand);
  const metal = boxes(T, stand),
    box = metal.add;
  const roof = document.createElement("canvas");
  roof.width = 512;
  roof.height = 512;
  const c = roof.getContext("2d")!;
  c.fillStyle = "#ebe6d8";
  c.fillRect(0, 0, 512, 512);
  c.fillStyle = "#83c19b";
  c.fillRect(0, 0, 256, 512);
  const concrete = photos.get("concrete");
  if (concrete) {
    c.globalCompositeOperation = "multiply";
    c.globalAlpha = 0.29;
    c.drawImage(concrete, 0, 0, 512, 512);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }
  const shade = c.createLinearGradient(0, 0, 0, 512);
  shade.addColorStop(0, "#49341e6b");
  shade.addColorStop(0.16, "#fff6de00");
  shade.addColorStop(0.43, "#fffceb48");
  shade.addColorStop(0.72, "#d8ebda0e");
  shade.addColorStop(1, "#18271966");
  c.fillStyle = shade;
  c.fillRect(0, 0, 512, 512);
  for (const x of [0, 256, 510]) {
    c.fillStyle = "#27261755";
    c.fillRect(x, 0, 4, 512);
    c.fillStyle = "#ffffff66";
    c.fillRect(x + 4, 0, 4, 512);
  }
  const map = new T.CanvasTexture(roof);
  map.wrapS = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const fabric = new T.MeshBasicMaterial({ map, side: T.DoubleSide });
  for (const [l, r, h] of [
    [20, 159, 12],
    [190, 328, 12],
    [159, 190, 15],
  ]) {
    const length = r - l,
      center = (l + r) / 2;
    const canopy = new T.PlaneGeometry(length, 19, 1, 14);
    const p = canopy.attributes.position,
      uv = canopy.attributes.uv;
    for (let j = 0; j < p.count; j++) {
      const t = p.getY(j) / 9.5;
      p.setXYZ(j, p.getX(j) + center, h + 3.4 * (1 - t * t), -26.5 + t * 9.5);
      uv.setX(j, uv.getX(j) * Math.round(length / 7.0));
    }
    canopy.computeVertexNormals();
    stand.add(new T.Mesh(canopy, fabric));
    const mid = l === 159;
    for (let i = 0; i < 7; i++) {
      const y = mid ? 6.2 - i * 0.8 : 3.1 - i * 0.42;
      box(
        mid ? 0xb9ab98 : 0x3b3027,
        center,
        y / 2,
        -18.6 - i * 2.65,
        length,
        y,
        2.68,
      );
      box(
        mid ? 0xdcd0b9 : 0x73614d,
        center,
        y - 0.05,
        -19.93 - i * 2.65,
        length,
        0.13,
        0.24,
      );
    }
    if (mid) {
      box(0xc0b29a, 174.5, 2.5, -36, 23, 5, 4.2);
      box(0x796952, 174.5, 5.1, -36, 23.6, 0.24, 4.6);
      for (const x of [164, 185]) {
        box(0x867768, x, 7.2, -36, 0.4, 4.4, 0.4);
        box(0x867768, x, 9.4, -26, 0.37, 0.35, 20);
      }
    }
    const n = Math.round(length / 11.6);
    for (let i = 0; i <= n; i++) {
      const x = l + (length * i) / n;
      for (const z of [-35.5, -17.6]) {
        box(0xbda984, x, h / 2, z, 0.47, h, 0.47);
        box(0x735235, x, 1.5, z, 0.58, 3, 0.58);
        box(
          0xa89169,
          x,
          10.9,
          z + Math.sign(-26 - z) * 1.4,
          0.27,
          4.6,
          0.24,
          Math.sign(-26 - z) * 0.74,
        );
      }
      box(0x88785e, x, h - 0.22, -26.5, 0.34, 0.38, 19);
    }
    for (const z of [-36, -17])
      box(0xe8dbc3, center, h - 0.28, z, length, 0.58, 0.51);
  }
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
    const map = new T.Texture(photo);
    map.colorSpace = T.SRGBColorSpace;
    map.needsUpdate = true;
    // A soft upper band keeps the panorama continuous on tall tablet screens
    // and when zooming out. The lower band maps the unaltered housing strip.
    const geom = new T.CylinderGeometry(460, 460, 360, 168, 2, true);
    const uv = geom.attributes.uv,
      pos = geom.attributes.position;
    const colors = [];
    for (let i = 0; i < uv.count; i++) {
      const j = (uv.getX(i) * 6 + 0.22) % 2;
      const row = Math.round(uv.getY(i) * 2);
      pos.setY(i, [-7, 148, 327][row]);
      uv.setXY(
        i,
        (295 + Math.abs(j - 1) * 512) / photo.naturalWidth,
        1 - [273, 178, 169][row] / photo.naturalHeight,
      );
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
  const suburb = boxes(T, parent);
  const trees: [number, number, number][] = [];
  function tree(x: number, z: number, size: number) {
    trees.push([x, z, size]);
    c.fillStyle = "#182c18aa";
    c.beginPath();
    c.ellipse(x + 7, z + 6, 0.54 * size, 0.37 * size, 0.6, 0, Math.PI * 2);
    c.fill();
  }
  // Row houses behind the campus are deliberately low to keep all six gardens visible.
  for (let i = -3; i < 21; i++)
    for (let j = -4; j < 21; j++) {
      const x = -205 + i * 48 + rand() * 8,
        z = -404 + j * 44 + rand() * 8;
      if (x > -86 && x < 448 && z > -289 && z < 196) continue;
      if (Math.hypot(x - 186, z + 50) > 460) continue;
      if (rand() < 0.34) {
        tree(x, z, 29 + rand() * 20);
        tree(x + 17, z + 14, 21 + rand() * 17);
        continue;
      }
      const w = 27 + rand() * 11,
        d = 23 + rand() * 11,
        h = 13 + rand() * 19;
      c.fillStyle = "#333329a6";
      c.fillRect(x - w / 2, z - d / 2, w + 11, d + 11);
      const wall = [0xb79a88, 0xc3b7a7, 0xd9d4c8, 0x986755][
        Math.floor(rand() * 4)
      ];
      const roof = [0x598271, 0x72787c, 0x6f7b6a, 0x9c503a, 0x4c717b][
        Math.floor(rand() * 5)
      ];
      suburb.add(wall, x, h / 2 - 1, z, w, h, d);
      suburb.add(roof, x, h - 0.8, z, w + 0.7, 1.4, d + 0.7);
      suburb.add(0xb1aa91, x + w * 0.2, h + 1, z + 6, 7, 4, 8);
      suburb.add(0x6d746b, x + w * 0.2, h + 3, z + 6, 7.4, 0.4, 8.4);
      for (let k = 4; k < h - 3; k += 7) {
        for (const side of [-1, 1]) {
          for (const dx of [-0.29, 0, 0.29]) {
            suburb.add(
              0x40484a,
              x + dx * w,
              k,
              z + (side * d) / 2,
              w * 0.19,
              3.7,
              0.26,
            );
            suburb.add(
              0xb4ad9d,
              x + dx * w,
              k - 1.9,
              z + (side * d) / 2,
              w * 0.22,
              0.38,
              0.75,
            );
          }
          for (const dz of [-0.23, 0.23])
            suburb.add(
              0x525a55,
              x + (side * w) / 2,
              k,
              z + dz * d,
              0.26,
              3,
              d * 0.19,
            );
        }
      }
      tree(x - 18, z + 8, 17 + rand() * 19);
    }
  suburb.finish();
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
