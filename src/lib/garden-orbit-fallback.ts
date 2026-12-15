import { groundAnchor } from "./campus-tour";
import { isGravel } from "./florist";
import {
  projectOrbit,
  isCutaway,
  type OrbitCamera,
  type OrbitItem,
} from "./garden-orbit";
import { getSiteCanvas, siteTrees } from "./garden-photo-site";
type Box = [number, number, number, number];
const main: Box = [0, 0, 359, 40],
  annex: Box = [115, 89, 305, 128],
  gym: Box = [305, -181, 377, -77],
  canopy: Box = [20, -36, 328, -17],
  link: Box = [175, 40, 191, 89];
type Photos = ReadonlyMap<string, HTMLImageElement>;
const noPhotos: Photos = new Map();
function layer(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d")!;
}
// Rectify the photographed elevations once. Each column follows the sill and
// roof lines of its source image, so the walls remain level as the camera turns.
function facade(
  photos: Photos,
  key: string,
  width: number,
  height: number,
  quad: [number, number, number, number, number, number, number, number],
) {
  const image = photos.get(key);
  if (!image?.naturalWidth) return;
  const [tl, top, tr, upper, br, bottom, bl, lower] = quad;
  const c = layer(width, height);
  for (let i = 0; i < width; i++) {
    const u = (i + 0.5) / width,
      v = 1 - u;
    const x = tl * v + tr * u,
      y = top * v + upper * u;
    const dx = bl * v + br * u - x,
      dy = lower * v + bottom * u - y;
    // The horizontal shift between top and bottom is small but visible on
    // enlarged frames. Sample it with a shear within each 1px destination strip.
    c.save();
    c.beginPath();
    c.rect(i, 0, 1, height);
    c.clip();
    const sx = width / (tr - tl);
    c.setTransform(
      sx,
      0,
      (-sx * dx) / dy,
      height / dy,
      i + 0.5 - sx * (x - (y * dx) / dy),
      (-y * height) / dy,
    );
    c.drawImage(image, 0, 0);
    c.restore();
  }
  return c.canvas;
}
function prepare(photos: Photos) {
  const rear = facade(
    photos,
    "f",
    320,
    234,
    [489, 289, 865, 247, 858, 511, 491, 641],
  );
  const gymBay = facade(
    photos,
    "b",
    180,
    338,
    [615, 67, 812, 126, 812, 409, 615, 438],
  );
  const bridge = facade(
    photos,
    "f",
    342,
    162,
    [1298, 73, 1650, 61, 1650, 239, 1296, 230],
  );
  const school = facade(
    photos,
    "front",
    1024,
    82,
    [363, 307, 1086, 374, 1078, 451, 366, 352],
  );
  const court = facade(
    photos,
    "b",
    140,
    100,
    [1226, 196, 1347, 193, 1347, 290, 1226, 290],
  );
  const fabric = facade(
    photos,
    "b",
    231,
    34,
    [1130, 292, 1330, 292, 1330, 315, 1130, 314],
  );
  const gymRoof = facade(
    photos,
    "front",
    256,
    42,
    [115, 315, 227, 312, 243, 337, 108, 350],
  );
  const steps = facade(
    photos,
    "a",
    396,
    215,
    [122, 338, 505, 306, 503, 471, 118, 536],
  );
  const skyline = facade(
    photos,
    "front",
    740,
    115,
    [285, 170, 934, 170, 934, 277, 285, 277],
  );
  if (skyline) {
    const c = skyline.getContext("2d")!;
    const mask = c.createLinearGradient(0, 0, 0, skyline.height);
    mask.addColorStop(0, "#fff");
    mask.addColorStop(0.8, "#fff");
    mask.addColorStop(1, "#fff0");
    c.globalCompositeOperation = "destination-in";
    c.fillStyle = mask;
    c.fillRect(0, 0, skyline.width, skyline.height);
  }
  const trees = ["tree", "pine", "crown"].map((key) => {
    const image = photos.get(key);
    if (!image?.naturalWidth) return;
    const c = layer(224, 224);
    c.imageSmoothingQuality = "high";
    c.drawImage(image, 0, 0, 224, 224);
    return c.canvas;
  });
  const terrain = layer(1200, 1200);
  let seed = 55990;
  const random = () =>
    ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  terrain.fillStyle = "#647054";
  terrain.fillRect(0, 0, 1200, 1200);
  const concrete = photos.get("concrete");
  if (concrete?.naturalWidth) {
    terrain.globalAlpha = 0.3;
    terrain.drawImage(concrete, 0, 0, 1200, 1200);
    terrain.globalAlpha = 1;
  }
  // Surround the edge with varied, fixed tree crowns. These are context, not
  // additional locations where a student can put a plant.
  const crown = trees[2] ?? trees[0];
  if (crown)
    for (let i = 0; i < 2300; i++) {
      const x = random() * 1200,
        z = random() * 1200,
        d = 24 + random() * 39;
      if (x > 419 && x < 781 && z > 445 && z < 759) continue;
      terrain.save();
      terrain.translate(x, z);
      terrain.rotate(random() * 6.28);
      terrain.fillStyle = "#1e281f66";
      terrain.beginPath();
      terrain.arc(2, 4, d * 0.45, 0, 2 * Math.PI);
      terrain.fill();
      terrain.drawImage(crown, -d / 2, -d / 2, d, d);
      terrain.restore();
    }
  const edgeTrees: [number, number, number][] = [];
  for (let i = 0; i < 43; i++) {
    const x = -48 + 11 * i,
      z = -253 + 10 * i;
    edgeTrees.push(
      [x, 150 + 18 * random(), 18 + 18 * random()],
      [x, -255 - 16 * random(), 13 + 19 * random()],
    );
    if (i < 40)
      edgeTrees.push(
        [-37 - random() * 16, z, 14 + 22 * random()],
        [404 + random() * 14, z, 14 + 20 * random()],
      );
  }
  return {
    rear,
    steps,
    skyline,
    gymBay,
    bridge,
    school,
    court,
    fabric,
    gymRoof,
    trees,
    terrain: terrain.canvas,
    edgeTrees,
    ground: getSiteCanvas(photos),
  };
}
const cache = new WeakMap<Photos, ReturnType<typeof prepare>>();
// Orthographic 3D faces in Canvas2D, for tablets without a WebGL2 context.
export function drawCampusFallback(
  ctx: CanvasRenderingContext2D,
  view: OrbitCamera,
  items: OrbitItem[],
  images: Map<number, HTMLImageElement>,
  editablePlace?: number,
  photos: Photos = noPhotos,
) {
  let textures = cache.get(photos);
  if (!textures) {
    textures = prepare(photos);
    cache.set(photos, textures);
  }
  const tex = textures;
  const p = (x: number, y: number, z: number) => projectOrbit(view, x, y, z);
  const rad = (view.angle * Math.PI) / 180;
  const east = Math.sin(rad) > 0,
    front = Math.cos(rad) > 0;
  ctx.save();
  ctx.resetTransform();
  ctx.fillStyle = "#65715a";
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
  plane(0);
  const groundTiles = ctx.createPattern(tex.terrain, "repeat");
  if (groundTiles) {
    ctx.save();
    ctx.translate(-413, -650);
    ctx.fillStyle = groundTiles;
    ctx.fillRect(-2400, -2400, 6000, 6000);
    ctx.restore();
  }
  // Wrap the apartment strip outside the site, using its mirrored image
  // on alternating spans to keep a continuous horizon at the 360° seam.
  if (tex.skyline && view.elevation < 46) {
    ctx.save();
    const rise = Math.sin((view.elevation * Math.PI) / 180);
    const centre = p(186, 0, -50);
    const y = centre.y - 227 * rise * view.scale;
    const span = 620 * view.scale;
    const first = (view.angle / 90 + 0.25556) % 2;
    ctx.setTransform(1, 0, 0, 1, centre.x + first * span, y);
    const h = Math.max(view.scale * 118, y + 1);
    ctx.globalAlpha = Math.min(1, (46 - view.elevation) / 15);
    // Keep the background on the far side of the school.
    if (y > 0) {
      const n = Math.min(12, Math.ceil(view.width / span) + 3);
      for (let i = -n; i <= n; i++) {
        ctx.save();
        ctx.translate(i * span, 0);
        if (i % 2 !== 0) ctx.scale(-1, 1);
        ctx.drawImage(tex.skyline, -span / 2 - 0.5, -h, span + 1, h);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  ctx.drawImage(tex.ground, -25, -238, 424, 376);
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
        if (!end) {
          fill("#514537", 0, 0, length, H);
          if (tex.steps) {
            ctx.save();
            ctx.translate(length, H);
            ctx.scale(-1, -1);
            for (let step = 0; step < n; step++)
              ctx.drawImage(
                tex.steps,
                (length * step) / n,
                0,
                length / n + 0.02,
                H,
              );
            fill("#2617065e", 0, 0, length, H);
            ctx.restore();
          } else
            for (let step = 0; step < 6; step++)
              fill("#c9b99b77", 0, step * 1.4, length, 0.23);
        }
        fill("#433d3296", 0, 0, length, 0.65);
        for (let i = 0; i <= n; i++) {
          const col = (i * (length - 0.68)) / n;
          fill("#6b5a46", col, 0, 0.68, H);
          fill("#c8bbaa", col, 0, 0.37, H);
        }
        fill("#366958", 0, H - 1, length, 1.7);
        continue;
      }
      const aWall = b === main && !end && front;
      const tile = passage
        ? tex.bridge
        : b === gym
          ? tex.gymBay
          : aWall && tex.school && (view.scale < 3.7 || !tex.rear)
            ? tex.school
            : tex.rear;
      if (tile) {
        ctx.save();
        // Texture origin is top left, while elevations here grow upward.
        const invert = end ? east : front;
        ctx.translate(invert ? length : 0, H);
        ctx.scale(invert ? -1 : 1, -1);
        if (passage) {
          ctx.drawImage(tile, 0, 0, length, H - low);
          fill("#c4bda8", length * 0.5 - 1, H - low, 2, low);
        } else if (b === gym) {
          const count = end ? 5 : 4;
          for (let i = 0; i < count; i++)
            ctx.drawImage(
              tile,
              (length * i) / count,
              0,
              length / count + 0.05,
              H,
            );
        } else if (aWall && tex.school && (view.scale < 3.7 || !tex.rear)) {
          for (let i = 0; i < 9; i++) {
            const source = tex.court ?? tex.school;
            ctx.drawImage(
              source,
              0,
              source.height * 0.54,
              source.width,
              source.height * 0.46,
              (length * i) / 9,
              26,
              length / 9 + 0.1,
              H - 26,
            );
          }
          ctx.drawImage(tile, 0, 0, length, 26.3);
        } else {
          for (let i = 0; i < n; i++)
            for (let storey = 0; storey < floors; storey++) {
              ctx.drawImage(
                tile,
                (length * i) / n,
                (H * storey) / floors,
                length / n + 0.06,
                H / floors + 0.08,
              );
            }
          fill("#dfd6bf", 0, 0, length, 1.4);
        }
        const light = ctx.createLinearGradient(0, 0, 0, H - low);
        light.addColorStop(0, "#110f1340");
        light.addColorStop(0.08, "#16131202");
        light.addColorStop(0.74, "#1313150b");
        light.addColorStop(1, "#13141560");
        ctx.fillStyle = light;
        ctx.fillRect(0, 0, length, H - low);
        if (end || !front) fill("#22272e25", 0, 0, length, H - low);
        ctx.restore();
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
    const concrete = photos.get("concrete");
    if (concrete?.naturalWidth) {
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.drawImage(concrete, l + 2, t + 2, w - 4, d - 4);
      ctx.restore();
    }
    if (awning || b === gym) {
      const cover = awning ? tex.fabric : tex.gymRoof;
      if (cover) {
        const count = awning ? 6 : 1;
        for (let i = 0; i < count; i++)
          ctx.drawImage(cover, l + (i * w) / count, t, w / count + 0.08, d);
        const arch = ctx.createLinearGradient(
          l,
          t,
          awning ? l : l + w,
          awning ? t + d : t,
        );
        arch.addColorStop(0, "#18211927");
        arch.addColorStop(0.36, "#fffffc3b");
        arch.addColorStop(0.6, "#fffffc0c");
        arch.addColorStop(1, "#1d342c6e");
        ctx.fillStyle = arch;
        ctx.fillRect(l, t, w, d);
        if (awning) {
          for (let i = 1; i < 50; i++)
            fill("#192c2535", l + (i * w) / 50, t, 0.12, d);
          fill("#44392e40", l + w / 2 - 13, t, 34, d);
          ctx.drawImage(cover, l + w / 2 - 14, t, 28, d);
          fill("#ffefda4d", l + w / 2 - 14, t, 28, 1.2);
        }
      } else {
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
      }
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
  const high = Math.max(0, Math.min(1, (view.elevation - 48) / 25));
  for (const [x, z, h] of [...siteTrees, ...tex.edgeTrees]) {
    const a = p(x, 0, z),
      c = p(x, h * 0.65, z),
      r = h * view.scale * 0.5;
    if (
      c.x + r < 0 ||
      c.x - r > view.width ||
      c.y - 2 * r > view.height ||
      a.y + r < 0
    )
      continue;
    sprites.push({
      x,
      z,
      depth: a.depth,
      draw() {
        ctx.resetTransform();
        const i = Math.abs(Math.floor(x * 9 + z * 2));
        const side = tex.trees[i % 4 === 0 ? 1 : 0] ?? tex.trees[0];
        const crown = tex.trees[2];
        if (side || crown) {
          ctx.save();
          if (side && (!crown || high < 1)) {
            ctx.globalAlpha = crown ? 1 - high : 1;
            ctx.translate(a.x, a.y);
            if (i % 2 === 1) ctx.scale(-1, 1);
            ctx.drawImage(side, -r, -r * 1.94, r * 2, r * 2);
          }
          if (crown && (!side || high > 0)) {
            ctx.setTransform(1, 0, 0, 1, c.x, c.y);
            ctx.rotate(rad + i);
            ctx.globalAlpha = side ? high : 1;
            ctx.drawImage(crown, -r, -r, r * 2, r * 2);
          }
          ctx.restore();
          return;
        }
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
  // Match the goal and basketball stands near the gym. Their shadows are
  // already in the shared surface map.
  type XYZ = [number, number, number];
  function line(from: XYZ, to: XYZ, color: string, width = 0.36) {
    const a = p(...from),
      b = p(...to);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineWidth = Math.max(0.55, width * view.scale);
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  sprites.push({
    x: 260,
    z: -108,
    depth: p(260, 0, -108).depth,
    draw() {
      ctx.resetTransform();
      for (const z of [-94, -122]) {
        line([265, 0, z], [265, 8, z], "#a3a297", 0.25);
        line([260, 8, z], [265, 8, z], "#bbbbad", 0.25);
        line([260, 0, z], [260, 8, z], "#fffdf7");
      }
      line([265, 8, -122], [265, 8, -94], "#bbbcae", 0.2);
      line([260, 8, -122], [260, 8, -94], "#fffdf7");
    },
  });
  for (const z of [-87, -168])
    sprites.push({
      x: 286,
      z,
      depth: p(286, 0, z).depth,
      draw() {
        ctx.resetTransform();
        line([286, 0, z], [286, 10, z], "#615f54", 0.54);
        line([284, 9.6, z], [288, 9.6, z], "#5e605a", 0.42);
        for (const dx of [-2, 2]) {
          const x = 286 + dx;
          line([x, 10.9, z - 3], [x, 10.9, z + 3], "#eeeae1", 3.4);
          line([x, 9.5, z - 0.5], [x + dx * 0.8, 9.5, z], "#8c4c30", 0.34);
        }
      },
    });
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
    if (
      !isCutaway(
        view,
        b === main
          ? "main"
          : b === gym
            ? "gym"
            : b === canopy
              ? "canopy"
              : b === annex
                ? "annex"
                : "link",
      )
    )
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
