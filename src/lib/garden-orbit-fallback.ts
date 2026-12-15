import { groundAnchor } from "./campus-tour";
import { isGravel } from "./florist";
import {
  gardenBeds,
  projectOrbit,
  type OrbitCamera,
  type OrbitItem,
} from "./garden-orbit";

type Box = [number, number, number, number];
const main: Box = [0, 0, 359, 40],
  annex: Box = [115, 89, 305, 128],
  gym: Box = [305, -181, 377, -77],
  canopy: Box = [20, -36, 328, -17],
  link: Box = [175, 40, 191, 89];
const treeline: [number, number, number][] = [];
for (let i = 0; i < 22; i++)
  if (![6, 7, 13].includes(i))
    treeline.push([-9 + i * 18.4, -228, 17 + ((i * 7) % 9)]);
for (let i = 0; i < 9; i++)
  treeline.push([387, -207 + i * 15, 17 + ((i * 5) % 8)]);
for (let i = 0; i < 6; i++)
  treeline.push(
    [369, 13 + i * 19, 16 + ((i * 5) % 8)],
    [7 + i * 19, 126, 18 + ((i * 7) % 9)],
    [-17, -61 + i * 23, 15 + ((i * 3) % 7)],
  );
treeline.push(
  [-14, -208, 19],
  [-14, -190, 22],
  [324, 53, 17],
  [346, 71, 23],
  [288, -155, 19],
  [290, -134, 18],
  [295, -108, 22],
);

// The paving and the unmarked sand field do not need to be repainted on every drag.
let ground: HTMLCanvasElement | undefined;
function groundTexture() {
  if (ground) return ground;
  const canvas = document.createElement("canvas");
  canvas.width = 1272;
  canvas.height = 1128;
  const c = canvas.getContext("2d");
  if (!c) return;
  c.scale(3, 3);
  c.translate(25, 238);
  c.fillStyle = "#d9d9ce";
  c.fillRect(-25, -238, 424, 376);
  c.strokeStyle = "#c6c5bb";
  c.lineWidth = 0.2;
  c.beginPath();
  for (let x = -25; x < 399; x += 5) {
    c.moveTo(x, -238);
    c.lineTo(x, 138);
  }
  for (let z = -238; z < 138; z += 5) {
    c.moveTo(-25, z);
    c.lineTo(399, z);
  }
  c.stroke();
  const sand = c.createLinearGradient(60, -228, 190, -32);
  sand.addColorStop(0, "#dcc198");
  sand.addColorStop(0.63, "#efdaba");
  sand.addColorStop(1, "#dfc29e");
  c.fillStyle = sand;
  c.beginPath();
  for (const [x, z] of [
    [-5, -225],
    [386, -228],
    [391, -191],
    [292, -187],
    [316, -36],
    [6, -34],
  ])
    c.lineTo(x, z);
  c.fill();
  for (const [x, z, h] of treeline) {
    c.beginPath();
    c.arc(x, z, h * 0.43, 0, 2 * Math.PI);
    c.fillStyle = "#9cab7a";
    c.fill();
  }
  c.beginPath();
  for (const [x, z, X, Z] of [
    [15, -20, 374, -20],
    [183, 33, 183, 92],
    [34, 83, 358, 83],
    [358, 83, 358, -28],
    [105, 47, 105, 131],
    [290, -184, 302, -44],
  ]) {
    c.moveTo(x, z);
    c.lineTo(X, Z);
  }
  c.lineWidth = 12;
  c.strokeStyle = "#b8b8a8";
  c.stroke();
  c.lineWidth = 10;
  c.strokeStyle = "#efece0";
  c.stroke();
  for (const [x, z, u, v] of gardenBeds) {
    c.fillStyle = "#eee6d1";
    c.fillRect(x - 1, z - 1, u - x + 2, v - z + 2);
    c.fillStyle = "#725945";
    c.fillRect(x, z, u - x, v - z);
    c.fillStyle = "#a2876b";
    c.fillRect(x + 1, z + 1, u - x - 2, v - z - 2);
  }
  let seed = 247;
  function rand() {
    return ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  }
  for (let i = 0; i < 64000; i++) {
    c.fillStyle = i % 2 ? "#82613a17" : "#fffcea31";
    c.fillRect(
      rand() * 424 - 25,
      rand() * 376 - 238,
      0.2 + rand(),
      0.2 + rand(),
    );
  }
  c.fillStyle = "#20302632";
  c.shadowColor = "#2d382e78";
  c.shadowBlur = 15;
  for (const [x, z, X, Z] of [main, annex, gym, canopy, link]) {
    const d = x === 20 ? 5 : 12;
    c.beginPath();
    c.moveTo(x, z);
    c.lineTo(X, z);
    c.lineTo(X + d, z + d);
    c.lineTo(X + d, Z + d);
    c.lineTo(x + d, Z + d);
    c.lineTo(x, Z);
    c.fill();
  }
  for (const [x, z, h] of treeline) {
    c.beginPath();
    c.arc(x + h * 0.19, z + h * 0.19, h * 0.47, 0, Math.PI * 2);
    c.fill();
  }
  ground = canvas;
  return canvas;
}

// Orthographic 3D faces in Canvas2D, for tablets without a WebGL2 context.
export function drawCampusFallback(
  ctx: CanvasRenderingContext2D,
  view: OrbitCamera,
  items: OrbitItem[],
  images: Map<number, HTMLImageElement>,
  editablePlace?: number,
) {
  const p = (x: number, y: number, z: number) => projectOrbit(view, x, y, z);
  const rad = (view.angle * Math.PI) / 180;
  const east = Math.sin(rad) > 0,
    front = Math.cos(rad) > 0;
  ctx.save();
  ctx.resetTransform();
  ctx.fillStyle = "#f1f1e9";
  ctx.fillRect(0, 0, view.width, view.height);
  const origin = p(0, 0, 0),
    px = p(1, 0, 0),
    py = p(0, 1, 0),
    pz = p(0, 0, 1);
  const x1 = px.x - origin.x,
    x2 = px.y - origin.y,
    y2 = py.y - origin.y,
    z1 = pz.x - origin.x,
    z2 = pz.y - origin.y;
  function plane(h: number) {
    ctx.setTransform(x1, x2, z1, z2, origin.x, origin.y + h * y2);
  }
  function outline() {
    ctx.beginPath();
    ctx.moveTo(-25, 117);
    for (const [x, z, u, v] of [
      [-24, -222, -10, -235],
      [378, -238, 398, -218],
      [395, -80, 383, 5],
      [379, 119, 355, 138],
      [-10, 137, -25, 117],
    ]) {
      ctx.lineTo(x, z);
      ctx.quadraticCurveTo(u, z, u, v);
    }
    ctx.closePath();
  }
  plane(-5);
  ctx.fillStyle = "#b2ad9a";
  outline();
  ctx.fill();
  plane(0);
  ctx.save();
  outline();
  ctx.clip();
  const texture = groundTexture();
  if (texture) ctx.drawImage(texture, -25, -238, 424, 376);
  ctx.restore();
  function fill(color: string, x: number, y: number, w: number, h: number) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function block(b: Box, floors: number, bays: number) {
    const [l, t, r, bottom] = b,
      w = r - l,
      d = bottom - t,
      H = floors * 12 + 2;
    const passage = b === link,
      awning = b === canopy;
    const low = passage ? 13 : 0;
    for (const end of [false, true]) {
      const a = p(end && east ? r : l, 0, !end && !front ? bottom : t);
      if (Math.abs(end ? z1 : x1) < 0.0001) continue;
      ctx.setTransform(end ? z1 : x1, end ? z2 : x2, 0, y2, a.x, a.y);
      const length = end ? d : w;
      const n = end ? (b === gym ? 7 : passage ? 12 : 3) : bays;
      if (awning) {
        fill("#97836a", 0, 0, length, 2.5);
        for (let i = 0; i <= n; i++)
          fill("#877e69", (i * (length - 1)) / n, 2, 1.05, H - 2);
        fill("#366958", 0, H - 1, length, 1.7);
        continue;
      }
      fill(end ? "#8e5541" : "#ae6f56", 0, low, length, H - low);
      fill("#d9c7ae", 0, low, length, 1.9);
      if (passage) fill("#b6a995", length * 0.5 - 1, 0, 2, low);
      const gap = (length - 4) / n;
      for (let i = 0; i < n; i++) {
        const x = 2 + (i + 0.5) * gap;
        if (i % 4 === 0) fill("#d4c0a5", 2 + i * gap - 0.9, low, 1.8, H - low);
        for (let j = passage ? 1 : 0; j < floors; j++) {
          if (
            (b === gym && j === 1) ||
            (end && !passage && b !== gym && i === 1)
          )
            continue;
          const door = !j && i === Math.floor(n / 2);
          const ww = gap * (b === gym ? 0.63 : 0.79),
            y = door ? 0.3 : 3.6 + j * 12,
            h = door ? 10 : 7.3;
          fill("#eae4d2", x - ww / 2, y, ww, h);
          fill(
            door
              ? "#354d4e"
              : ["#648384", "#789699", "#526e73", "#617f85"][(i + 3 * j) % 4],
            x - ww / 2 + 0.43,
            y + 0.55,
            ww - 0.86,
            h - 1.1,
          );
          fill("#e1e0d3", x - 0.18, y, 0.36, h);
          fill("#d8dfd5", x - ww / 2, y + h * 0.68, ww, 0.32);
          fill("#76534278", x - ww / 2, y + h - 0.7, ww, 0.75);
        }
      }
      fill("#ebdfc9", 0, H - 1.5, length, 2);
      if (end || !front) fill("#272f3730", 0, low, length, H - low);
    }
    plane(H + 0.5);
    fill("#e6e0cd", l - 0.7, t - 0.7, w + 1.4, d + 1.4);
    fill("#356454", l, t, w, d);
    fill("#82a69a", l + 2, t + 2, w - 4, d - 4);
    if (awning || b === gym) {
      const stripes = awning ? 62 : 14;
      for (let i = 0; i < stripes; i++) {
        fill(
          awning
            ? i % 2
              ? "#c6d6ad"
              : "#64a275"
            : i % 2
              ? "#709b83"
              : "#658f7c",
          l + 1 + (i * (w - 2)) / stripes,
          t + 1,
          (w - 2) / stripes,
          d - 2,
        );
      }
      fill("#fff9dc66", l, t + d * 0.4, w, 1.7);
    } else if (!passage) {
      fill("#cbd6c6", l + 9, t + 27, w - 18, 1);
      for (const q of [0.25, 0.75])
        for (let i = 0; i < 4; i++) {
          const x = l + w * q + i * 5 - 9;
          fill("#4c695e", x + 1, t + 18, 4.4, 8);
          fill("#ced7c8", x, t + 16, 4.4, 7);
          fill("#63736e", x + 0.6, t + 17, 3.2, 4.5);
        }
      fill("#476d626e", l + w / 2 - 12, t + 16, 33, 16);
      fill("#e3dcc5", l + w / 2 - 16, t + 12, 32, 16);
      fill("#4f7d6b", l + w / 2 - 15, t + 13, 30, 14);
    }
  }
  // Ground-contact depth, not centre of crown, determines occlusion.
  const sprites: { x: number; z: number; depth: number; draw: () => void }[] =
    [];
  const editingGravel: (() => void)[] = [];
  const editingPlants: typeof sprites = [];
  for (const item of items) {
    const { x, z, kind, size, rotation } = item;
    const image = images.get(kind);
    if (!image?.naturalWidth) continue;
    const gravel = isGravel(kind),
      pos = p(x, gravel ? 0.68 : 1.1, z);
    const side = gravel ? size : size * view.scale,
      ratio = side / Math.max(image.naturalWidth, image.naturalHeight);
    const w = image.naturalWidth * ratio,
      h = image.naturalHeight * ratio;
    function draw() {
      ctx.save();
      if (gravel) {
        plane(0.68);
        ctx.translate(x, z);
      } else {
        plane(0.85);
        ctx.translate(x, z);
        ctx.scale(size * 0.42, size * 0.255);
        const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        shade.addColorStop(0, "#241d0c9c");
        shade.addColorStop(0.5, "#241d0c53");
        shade.addColorStop(1, "#241d0c00");
        ctx.fillStyle = shade;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.setTransform(1, 0, 0, 1, pos.x, pos.y);
      }
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(
        image!,
        -w / 2,
        side * (0.5 - groundAnchor(kind)) - h / 2,
        w,
        h,
      );
      ctx.restore();
    }
    const editing = item.place === editablePlace;
    if (gravel) {
      if (editing) editingGravel.push(draw);
      else draw();
    } else
      (editing ? editingPlants : sprites).push({
        x,
        z,
        depth: pos.depth,
        draw,
      });
  }
  for (const [x, z, h] of treeline) {
    const a = p(x, 0, z),
      c = p(x, h * 0.65, z),
      r = h * view.scale * 0.44;
    sprites.push({
      x,
      z,
      depth: a.depth,
      draw() {
        ctx.resetTransform();
        fill("#735d42", a.x - r * 0.075, c.y, r * 0.15, a.y - c.y);
        const leaves = ctx.createRadialGradient(
          c.x - r * 0.4,
          c.y - r * 0.55,
          r * 0.1,
          c.x,
          c.y,
          r,
        );
        leaves.addColorStop(0, "#b5c979");
        leaves.addColorStop(0.62, x % 3 > 1 ? "#75975a" : "#64865a");
        leaves.addColorStop(1, "#385c44");
        ctx.fillStyle = leaves;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.arc(
            c.x + Math.cos(i * 1.05) * r * 0.42,
            c.y + Math.sin(i * 1.05) * r * 0.42,
            r * 0.55,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      },
    });
  }
  // The campus is separable along the courtyard and facade planes.
  // Traverse these bands far-to-near, with the raised link splitting the rear bed.
  sprites.sort((a, b) => a.depth - b.depth);
  function band(lo: number, hi: number, wall?: number, west?: boolean) {
    for (const s of sprites)
      if (s.z >= lo && s.z < hi && (wall === undefined || s.x < wall === west))
        s.draw();
  }
  function building(b: Box, floors: number, bays: number) {
    const mid = (b[0] + b[2]) / 2;
    band(b[1], b[3], mid, east);
    block(b, floors, bays);
    band(b[1], b[3], mid, !east);
  }
  const layers = [
    () => band(-Infinity, -181),
    () => building(gym, 3, 5),
    () => band(-77, -36),
    () => building(canopy, 1, 20),
    () => band(-17, 0),
    () => building(main, 3, 26),
    () => building(link, 2, 3),
    () => building(annex, 4, 14),
    () => band(128, Infinity),
  ];
  if (front) layers.reverse();
  for (const draw of layers) draw();
  for (const draw of editingGravel) draw();
  editingPlants.sort((a, b) => a.depth - b.depth);
  for (const sprite of editingPlants) sprite.draw();
  ctx.restore();
}
