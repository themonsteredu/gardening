import { gardenBeds } from "./garden-orbit";
import type { Group, Matrix4 } from "three";

type Photos = ReadonlyMap<string, HTMLImageElement>;
type Three = typeof import("three");
type Vec = [number, number, number];
const cache = new WeakMap<
  Photos,
  { size: number; canvas: HTMLCanvasElement }
>();

// Positions are shared with Canvas2D so that the contact shadows stay under trees.
export const siteTrees: Vec[] = [];
for (let i = 0; i < 25; i++) {
  if (i !== 6 && i !== 7 && i !== 19)
    siteTrees.push([
      -10 + i * 16.25 + Math.sin(i) * 3,
      -231 + 3 * Math.cos(i * 3),
      17 + ((i * 7) % 12),
    ]);
  if (i < 10)
    siteTrees.push([
      388 + Math.cos(i * 2) * 2,
      -213 + i * 15,
      17 + ((i * 5) % 13),
    ]);
  if (i < 5) siteTrees.push([-16, -219 + i * 11, 14 + ((i * 3) % 9)]);
  if (i < 8)
    siteTrees.push(
      [366 + Math.cos(i) * 6, 4 + 17 * i, 17 + ((i * 7) % 10)],
      [i * 15 - 7, 127 + Math.sin(i) * 3, 16 + ((i * 7) % 12)],
    );
  if (i < 9) siteTrees.push([-17, -53 + i * 20, 17 + ((i * 5) % 13)]);
}
siteTrees.push(
  [6, -20, 18],
  [349, -17, 17],
  [324, 53, 17],
  [348, 70, 23],
  [321, 121, 21],
  [341, 128, 20],
  [381, -45, 17],
);

function surface(w: number, h: number) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el;
}

// Read an unobstructed parallelogram of a photo as a rectangular ground texture.
// u and v are the two axes of that patch, in source image pixels.
function patch(
  photo: HTMLImageElement | undefined,
  x: number,
  y: number,
  ux: number,
  uy: number,
  vx: number,
  vy: number,
  w: number,
  h: number,
) {
  if (!photo?.naturalWidth) return;
  const tile = surface(w, h),
    c = tile.getContext("2d")!;
  const det = ux * vy - uy * vx;
  c.transform(
    (w * vy) / det,
    (-h * uy) / det,
    (-w * vx) / det,
    (h * ux) / det,
    0,
    0,
  );
  c.translate(-x, -y);
  c.drawImage(photo, 0, 0);
  return tile;
}
function tiles(
  c: CanvasRenderingContext2D,
  tile: HTMLCanvasElement | undefined,
  color: string,
  width: number,
  height: number,
) {
  if (!tile) return color;
  const joined = surface(tile.width * 2, tile.height * 2),
    ctx = joined.getContext("2d")!;
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      ctx.setTransform(sx, 0, 0, sy, tile.width, tile.height);
      ctx.drawImage(tile, 0, 0);
    }
  const repeat = c.createPattern(joined, "repeat")!;
  repeat.setTransform(
    new DOMMatrix().scale(width / tile.width, height / tile.height),
  );
  return repeat;
}
export function getSiteCanvas(photos: Photos): HTMLCanvasElement {
  const hit = cache.get(photos);
  if (hit && hit.size === photos.size) return hit.canvas;
  const canvas = surface(2048, 1816),
    c = canvas.getContext("2d")!;
  c.scale(canvas.width / 424, canvas.height / 376);
  c.translate(25, 238);
  const f = photos.get("f");
  const footpath = patch(f, 1490, 558, 120, 17, -37, 183, 110, 166);
  const soil = patch(f, 866, 580, 399, 0, -140, 282, 420, 336);
  c.fillStyle = tiles(c, footpath, "#c8c6bf", 12, 18);
  c.fillRect(-25, -238, 424, 376);
  const paving = photos.get("paving");
  if (paving) {
    const tile = patch(
      paving,
      0,
      0,
      paving.width,
      0,
      0,
      paving.height,
      170,
      170,
    );
    c.fillStyle = tiles(c, tile, "#9f978f", 18, 18);
    c.globalAlpha = footpath?.width ? 0.24 : 0.45;
    c.fillRect(-25, -238, 424, 376);
    c.globalAlpha = 1;
  }
  // Keep the unmarked pale sand. The centre patch is from the real school
  // photograph, between the goal and the spectators' canopy.
  c.save();
  c.beginPath();
  for (const [x, z] of [
    [-3, -224],
    [376, -224],
    [376, -193],
    [296, -193],
    [296, -74],
    [310, -74],
    [310, -35],
    [3, -35],
  ])
    c.lineTo(x, z);
  c.closePath();
  c.clip();
  c.fillStyle = "#f0dbbf";
  c.fillRect(-5, -229, 390, 200);
  const field = patch(
    photos.get("front"),
    415,
    446,
    529,
    103,
    -173,
    44,
    1100,
    650,
  );
  if (field) {
    c.save();
    c.translate(378, -34);
    c.scale(-1, -1);
    c.drawImage(field, 0, 0, 383, 196);
    c.restore();
  }
  const sand = photos.get("sand");
  if (sand) {
    c.globalAlpha = 0.23;
    c.fillStyle = tiles(
      c,
      patch(sand, 0, 0, sand.width, 0, 0, sand.height, 460, 460),
      "#dac29f",
      44,
      44,
    );
    c.fillRect(-5, -229, 390, 200);
    c.globalAlpha = 1;
  }
  const rim = c.createLinearGradient(0, -226, 0, -35);
  rim.addColorStop(0, "#9a6e3b56");
  rim.addColorStop(0.18, "#ac86530c");
  rim.addColorStop(0.61, "#fff6db20");
  rim.addColorStop(0.91, "#eecc9807");
  rim.addColorStop(1, "#a5794d4f");
  c.fillStyle = rim;
  c.fillRect(-5, -229, 390, 200);
  c.restore();
  // Raised planting beds, paving joints and the narrow strip of shaded earth
  // directly below each length of edging are visible even on the fallback.
  const earth = tiles(c, soil, "#876a54", 45, 42);
  // A second, offset layer breaks up mirroring on the longer beds.
  const topsoil = tiles(
    c,
    patch(f, 750, 640, 437, 0, -244, 268, 360, 280),
    "#876a54",
    35,
    27,
  );
  for (const [x, z, X, Z] of gardenBeds) {
    c.fillStyle = "#5a544c";
    c.fillRect(x - 1, z - 1, X - x + 2, Z - z + 2);
    c.fillStyle = "#d7cec0";
    c.fillRect(x - 0.8, z - 0.8, X - x + 1.6, Z - z + 1.6);
    c.fillStyle = earth;
    c.fillRect(x, z, X - x, Z - z);
    c.fillStyle = topsoil;
    c.globalAlpha = 0.33;
    c.fillRect(x, z, X - x, Z - z);
    c.globalAlpha = 1;
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
    ]) {
      const edge = c.createLinearGradient(x, z, dx ? X : x, dz ? Z : z);
      edge.addColorStop(0, "#26180d8e");
      edge.addColorStop(0.07, "#301e100d");
      edge.addColorStop(0.3, "#130f1300");
      edge.addColorStop(0.92, "#4a2d1806");
      edge.addColorStop(1, "#321e113a");
      c.fillStyle = edge;
      c.fillRect(x, z, X - x, Z - z);
    }
  }
  // Baked shade from the eaves, covered stand and connecting passage.
  c.save();
  for (const [x, z, X, Z, h] of [
    [0, 0, 359, 40, 38],
    [115, 89, 305, 128, 50],
    [305, -181, 377, -77, 41],
    [20, -36, 328, -17, 14],
    [175, 40, 191, 89, 25],
  ]) {
    const dx = (h * 220) / 360,
      dz = h / 2;
    c.shadowColor = "#0c162266";
    c.shadowBlur = 14;
    c.fillStyle = "#10162a47";
    c.beginPath();
    c.moveTo(x, z);
    c.lineTo(X, z);
    c.lineTo(X + dx, z + dz);
    c.lineTo(X + dx, Z + dz);
    c.lineTo(x + dx, Z + dz);
    c.lineTo(x, Z);
    c.closePath();
    c.fill();
    c.shadowColor = "#04090ea8";
    c.shadowBlur = 25;
    c.fillStyle = "#0c182556";
    c.fillRect(x, z, X - x, Z - z);
  }
  c.restore();
  const crown = photos.get("crown") ?? photos.get("tree");
  const silhouette = surface(176, 176);
  const shade = silhouette.getContext("2d")!;
  if (crown) {
    shade.drawImage(crown, 0, 0, 176, 176);
    shade.globalCompositeOperation = "source-in";
    shade.fillStyle = "#10212386";
    shade.fillRect(0, 0, 176, 176);
  }
  for (const [x, z, h] of siteTrees) {
    // The dense shadow at the trunk fades more rapidly than the crown.
    const trunk = c.createRadialGradient(x, z, 0, x, z, h * 0.19);
    trunk.addColorStop(0, "#191510bc");
    trunk.addColorStop(1, "#25231800");
    c.fillStyle = trunk;
    c.fillRect(x - h * 0.2, z - h * 0.2, h * 0.4, h * 0.4);
    const r = h * 0.52;
    const gradient = c.createRadialGradient(x, z, 0, x, z, r);
    gradient.addColorStop(0, "#14160de8");
    gradient.addColorStop(0.55, "#3d4a247c");
    gradient.addColorStop(1, "#1f2e0a00");
    c.fillStyle = gradient;
    c.fillRect(x - r, z - r, 2 * r, 2 * r);
    if (crown) {
      c.save();
      c.translate(x + h * 0.4, z + h * 0.33);
      c.rotate(x * 2.2 + z);
      c.drawImage(silhouette, -r * 1.08, -r * 1.08, r * 2.16, r * 2.16);
      c.restore();
    }
  }
  c.lineWidth = 0.28;
  c.strokeStyle = "#342e236f";
  c.beginPath();
  for (const z of [-94, -122]) {
    c.moveTo(260, z);
    c.lineTo(265, z + 4);
  }
  c.moveTo(265, -90);
  c.lineTo(265, -118);
  for (const z of [-87, -168]) {
    c.moveTo(286, z);
    c.lineTo(292, z + 5);
  }
  c.stroke();
  cache.set(photos, { size: photos.size, canvas });
  return canvas;
}

export function addGardenSite(T: Three, campus: Group, photos: Photos): void {
  const map = new T.CanvasTexture(getSiteCanvas(photos));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const surfaceMesh = new T.Mesh(
    new T.PlaneGeometry(424, 376),
    new T.MeshBasicMaterial({ map }),
  );
  surfaceMesh.name = "courtyard";
  surfaceMesh.rotation.x = -Math.PI / 2;
  surfaceMesh.position.set(187, 0, -50);
  campus.add(surfaceMesh);
  // The site canvas holds the broad colour and contact shadows. A second
  // frequency of texture keeps close views sharp without a huge site atlas.
  // Each surface uses one batch and the same UV scale across all six beds.
  function detail(
    photo: HTMLCanvasElement | HTMLImageElement | undefined,
    rects: readonly (readonly number[])[],
    metersX: number,
    metersZ: number,
    opacity: number,
    y: number,
  ) {
    if (!photo) return;
    const geometry = new T.BufferGeometry();
    const position: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    for (const [x, z, X, Z] of rects) {
      const i = position.length / 3;
      position.push(x, y, z, X, y, z, X, y, Z, x, y, Z);
      uv.push(
        x / metersX,
        -z / metersZ,
        X / metersX,
        -z / metersZ,
        X / metersX,
        -Z / metersZ,
        x / metersX,
        -Z / metersZ,
      );
      indices.push(i, i + 2, i + 1, i, i + 3, i + 2);
    }
    geometry.setIndex(indices);
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(position, 3),
    );
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    const texture = new T.Texture(photo);
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.MirroredRepeatWrapping;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    const layer = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    layer.renderOrder = -4;
    campus.add(layer);
  }
  const [ax, az, aX, aZ] = gardenBeds[0],
    [, cz, cX, cZ] = gardenBeds[2];
  detail(
    photos.get("sand"),
    [
      [2, -223, 294, cz],
      [cX, cz, 294, cZ],
      [2, cZ, 294, az],
      [2, az, ax, aZ],
      [aX, az, 294, aZ],
      [2, aZ, 294, -35],
    ],
    73,
    73,
    0.18,
    0.01,
  );
  const bedTexture =
    patch(photos.get("a"), 270, 585, 676, -103, 12, 292, 680, 392) ??
    patch(photos.get("d"), 464, 589, 599, 106, 54, 223, 600, 300);
  detail(bedTexture, gardenBeds, 46, 24, 0.43, 0.01);
  const parts: [Matrix4, number][] = [];
  const pose = new T.Object3D();
  function box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    pose.scale.set(w, h, d);
    pose.position.set(x, y, z);
    pose.updateMatrix();
    parts.push([pose.matrix.clone(), color]);
  }
  for (const [x, z, X, Z] of gardenBeds) {
    const blocks = (length: number) => Math.max(1, Math.round(length / 4.8));
    const tint = (n: number) =>
      [0xd8cfc1, 0xc9c4b7, 0xd4d1ca, 0xbebdb6, 0xd5cec2][(n * 3) % 5];
    for (const iz of [z - 0.44, Z + 0.44]) {
      const n = blocks(X - x),
        w = (X - x) / n;
      for (let i = 0; i < n; i++)
        box(tint(i), x + (i + 0.5) * w, 0.19, iz, w - 0.06, 0.38, 0.86);
    }
    for (const ix of [x - 0.44, X + 0.44]) {
      const n = blocks(Z - z + 1.72),
        d = (Z - z + 1.72) / n;
      for (let i = 0; i < n; i++)
        box(tint(i), ix, 0.19, z - 0.86 + (i + 0.5) * d, 0.86, 0.38, d - 0.06);
    }
  }
  // Small white goal and two basketball stands next to the gym as in the front reference.
  for (const z of [-94, -122]) {
    box(0xe9e7d7, 260, 4, z, 0.4, 8, 0.4);
    box(0xc8c9c1, 262.6, 0.22, z, 5.2, 0.26, 0.28);
    box(0xc8c9c1, 262.6, 7.8, z, 5.2, 0.22, 0.26);
    box(0x9a9e92, 265.2, 4, z, 0.21, 8, 0.21);
  }
  box(0xffffff, 260, 8, -108, 0.42, 0.42, 28.4);
  box(0xbdc1b4, 265.2, 0.25, -108, 0.29, 0.25, 28.4);
  box(0xbdc1b4, 265.2, 7.8, -108, 0.21, 0.21, 28.4);
  for (const z of [-87, -168]) {
    box(0x555d50, 286, 5, z, 0.5, 10, 0.5);
    for (const side of [-1, 1]) {
      const x = 286 + side * 2;
      box(0x655f5c, 286 + side, 9.6, z, 2, 0.42, 0.45);
      box(0xebe9db, x, 10.9, z, 0.32, 3.9, 6.1);
      box(0x8c4c30, x + side * 0.83, 9.45, z, 1.8, 0.19, 1.3);
      for (const dz of [-0.95, 0.95])
        box(0x77746a, x + side * 0.19, 10.2, z + dz, 0.06, 1.55, 0.17);
      box(0x77746a, x + side * 0.19, 11, z, 0.07, 0.17, 2);
    }
  }
  // Fence along the gym.
  for (let i = 0; i <= 14; i++)
    box(0x3b715a, 298, 4.2, -77 - i * 7, 0.32, 8.4, 0.32);
  for (let i = 0; i < 14; i++)
    box(0x4d8e77, 298, 0.54 + i * 0.6, -126, 0.17, 0.22, 98);
  const boxes = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshLambertMaterial(),
    parts.length,
  );
  parts.forEach(([matrix, color], i) => {
    boxes.setMatrixAt(i, matrix);
    boxes.setColorAt(i, new T.Color(color));
  });
  campus.add(boxes);
  // The crowns sit across the upright tree planes, so they stay full at steep camera angles.
  const foliage = new T.Object3D();
  for (const key of ["tree", "pine", "crown"]) {
    const photo = photos.get(key) ?? photos.get("tree");
    if (!photo) continue;
    const top = key === "crown";
    const image = surface(384, 384);
    image.getContext("2d")!.drawImage(photo, 0, 0, 384, 384);
    const texture = new T.CanvasTexture(image);
    texture.colorSpace = T.SRGBColorSpace;
    const transforms: [Matrix4, number][] = [];
    siteTrees.forEach(([x, z, h], i) => {
      if (!top && (i % 3 === 0) !== (key === "pine")) return;
      const rng = Math.sin(i * 17.64);
      const color = [0xd4e4cc, 0xadc4b0, 0xb1caab, 0xebefdb, 0x8ba78e][
        (i * 3) % 5
      ];
      for (let j = 0; j < (top ? 1 : 3); j++) {
        foliage.scale.set(h * (0.96 + rng * 0.13), top ? h * 0.91 : h, 1);
        foliage.rotation.set(top ? -Math.PI / 2 : 0, 0, 0);
        foliage.rotateOnWorldAxis(
          new T.Vector3(0, 1, 0),
          i * 2.4 + (j * Math.PI) / 3,
        );
        foliage.position.set(x, top ? h * 0.74 : h * 0.49, z);
        foliage.updateMatrix();
        transforms.push([foliage.matrix.clone(), color]);
      }
    });
    const trees = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        map: texture,
        alphaTest: 0.35,
        side: T.DoubleSide,
      }),
      transforms.length,
    );
    transforms.forEach(([matrix, color], i) => {
      trees.setMatrixAt(i, matrix);
      trees.setColorAt(i, new T.Color(color));
    });
    campus.add(trees);
  }
}
