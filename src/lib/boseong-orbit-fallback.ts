import { groundAnchor } from "./campus-tour";
import { isGravel, isStone, isTree } from "./florist";
import {
  intersectsBuilding,
  projectOrbit,
  type OrbitCamera,
  type OrbitItem,
} from "./garden-orbit";
import { boseongBeds, boseongBlocks, boseongCutaway } from "./boseong-orbit";
import { boseongFacade } from "./boseong-campus-model";
import { boseongGround, boseongSoil, boseongTrees } from "./boseong-site";

type Photos = ReadonlyMap<string, HTMLImageElement>;
const noPhotos: Photos = new Map();

function surface(width: number, height: number) {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c.getContext("2d")!;
}

function prepare(photos: Photos) {
  const treeImages = ["tree", "pine", "crown"].map((id) => {
    const source = photos.get(id);
    if (!source?.naturalWidth) return;
    const c = surface(320, 320);
    c.drawImage(source, 0, 0, 320, 320);
    return c.canvas;
  });
  // The surrounding foothills repeat only outside the teaching model.
  const hills = surface(768, 768);
  hills.fillStyle = "#576847";
  hills.fillRect(0, 0, 768, 768);
  const crown = treeImages[2] ?? treeImages[0];
  let seed = 8602014;
  const random = () =>
    ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  if (crown)
    for (let i = 0; i < 1040; i++) {
      const x = random() * 768,
        z = random() * 768;
      const size = 31 + 58 * random();
      hills.save();
      hills.translate(x, z);
      hills.rotate(random() * 6.28);
      hills.fillStyle = "#10281785";
      hills.beginPath();
      hills.arc(3, 6, size * 0.47, 0, 2 * Math.PI);
      hills.fill();
      hills.drawImage(crown, -size / 2, -size / 2, size, size);
      hills.restore();
    }
  const shade = surface(100, 100);
  const grad = shade.createRadialGradient(50, 50, 0, 50, 50, 50);
  grad.addColorStop(0, "#190e04a6");
  grad.addColorStop(0.56, "#27160a55");
  grad.addColorStop(1, "#2d180a00");
  shade.fillStyle = grad;
  shade.fillRect(0, 0, 100, 100);
  // The photographed boulders retain their rough contours at small sizes.
  const rock = surface(96, 62);
  const f = photos.get("f");
  rock.beginPath();
  rock.moveTo(1, 39);
  for (const [x, y] of [
    [12, 13],
    [37, 2],
    [68, 4],
    [93, 19],
    [95, 47],
    [72, 59],
    [34, 61],
    [10, 55],
  ])
    rock.lineTo(x, y);
  rock.closePath();
  rock.clip();
  rock.fillStyle = "#a9a092";
  rock.fillRect(0, 0, 96, 62);
  if (f?.naturalWidth) rock.drawImage(f, 557, 280, 100, 61, 0, 0, 96, 62);
  const contour = rock.createLinearGradient(0, 0, 0, 62);
  contour.addColorStop(0, "#fff9e380");
  contour.addColorStop(1, "#160d06a6");
  rock.fillStyle = contour;
  rock.fillRect(0, 0, 96, 62);
  return {
    rock: rock.canvas,
    treeImages,
    hills: hills.canvas,
    contact: shade.canvas,
    ground: boseongGround(photos),
    soil: boseongSoil(photos),
    main: boseongFacade(photos),
    gym: boseongFacade(photos, true),
  };
}
const cache = new WeakMap<Photos, ReturnType<typeof prepare>>();

// WebGL-less devices use the parallel camera shared by hit testing and the
// bed outlines. Transform each wall and ground plane in world coordinates,
// keeping all textures fixed while the student turns around the school.
export function drawBoseongFallback(
  ctx: CanvasRenderingContext2D,
  view: OrbitCamera,
  items: OrbitItem[],
  images: Map<number, HTMLImageElement>,
  editablePlace?: number,
  photos: Photos = noPhotos,
) {
  if (!(view.width && view.height && view.scale > 0)) return;
  const tex = cache.get(photos) ?? prepare(photos);
  cache.set(photos, tex);
  const project = (x: number, y: number, z: number) =>
    projectOrbit(view, x, y, z);
  const o = project(0, 0, 0),
    sx = project(1, 0, 0),
    sz = project(0, 0, 1);
  const xx = sx.x - o.x,
    xy = sx.y - o.y,
    zx = sz.x - o.x,
    zy = sz.y - o.y;
  const up = project(0, 1, 0).y - o.y;
  const yaw = (view.angle * Math.PI) / 180;
  const east = Math.sin(yaw) > 0,
    north = Math.cos(yaw) > 0;
  const ground = (h: number) =>
    ctx.setTransform(xx, xy, zx, zy, o.x, o.y + h * up);
  const fill = (
    color: string,
    x: number,
    z: number,
    width: number,
    depth: number,
  ) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, z, width, depth);
  };
  ctx.save();
  ground(0);
  const hills = ctx.createPattern(tex.hills, "repeat");
  hills?.setTransform(new DOMMatrix().scale(0.5));
  ctx.fillStyle = hills ?? "#788c57";
  const radius =
    Math.hypot(view.width, view.height) /
    view.scale /
    Math.max(0.1, Math.sin((view.elevation * Math.PI) / 180));
  ctx.fillRect(view.x - radius, view.z - radius, 2 * radius, 2 * radius);
  ctx.drawImage(tex.ground, 0, 0, 600, 400);

  // Preserve detail in the foreground, where the ground atlas alone would
  // enlarge a single soil pixel to several screen pixels.
  const soil = ctx.createPattern(tex.soil, "repeat");
  soil?.setTransform(new DOMMatrix().scale(37 / tex.soil.width));
  ground(0.4);
  for (const [i, [l, t, r, b]] of boseongBeds.entries()) {
    const w = r - l,
      d = b - t;
    ctx.fillStyle = soil ?? "#986748";
    ctx.fillRect(l, t, w, d);
    const edge = ctx.createLinearGradient(l, t, l, b);
    edge.addColorStop(0, "#25180f76");
    edge.addColorStop(0.09, "#25180f09");
    edge.addColorStop(0.92, "#25180f00");
    edge.addColorStop(1, "#25180f42");
    ctx.fillStyle = edge;
    ctx.fillRect(l, t, w, d);
    if (i === 0) fill("#32251624", l, t, w, d);
    if (i >= 4) {
      for (let side = 0; side < 4; side++) {
        const horizontal = side % 2 === 0;
        const length = horizontal ? w + 2.6 : d;
        const count = Math.ceil(length / 3.9);
        for (let j = 0; j < count; j++) {
          const shift = ((j + 0.5) * length) / count;
          const x = horizontal
            ? l - 1.3 + shift
            : side === 1
              ? r + 0.65
              : l - 0.65;
          const z = horizontal ? (side === 0 ? t - 0.65 : b + 0.65) : t + shift;
          const variation = Math.sin((j * 31 + side * 81 + i * 27) * 5.71);
          ctx.save();
          ctx.translate(x, z);
          ctx.rotate((horizontal ? 0 : Math.PI / 2) + variation * 0.21);
          ctx.drawImage(tex.contact, -2.3, -1.2, 5.1, 3.4);
          ctx.drawImage(tex.rock, -2, -1, 4.1, 1.96 + variation * 0.29);
          ctx.restore();
        }
      }
    }
  }

  const blocks = (["gym", "main"] as const).filter(
    (name) => !boseongCutaway(view, name),
  );
  for (const name of blocks) {
    const [l, t, r, b, , height] = boseongBlocks[name];
    // The sun is fixed northwest of the classroom, as in campusLight.
    const dx = (height * 220) / 360,
      dz = height / 2;
    ctx.fillStyle = "#23252d52";
    ctx.beginPath();
    ctx.moveTo(l, t);
    ctx.lineTo(r, t);
    ctx.lineTo(r + dx, t + dz);
    ctx.lineTo(r + dx, b + dz);
    ctx.lineTo(l + dx, b + dz);
    ctx.lineTo(l, b);
    ctx.closePath();
    ctx.fill();
  }

  function building(name: keyof typeof boseongBlocks) {
    const [l, t, r, b, , height] = boseongBlocks[name];
    const w = r - l,
      d = b - t;
    const gym = name === "gym";
    const facade = tex[name];
    for (const end of [false, true]) {
      const horizontal = end ? zx : xx;
      if (Math.abs(horizontal * up) < 0.00001) continue;
      const a = project(end && east ? r : l, height, !end && !north ? b : t);
      const length = end ? d : w;
      ctx.setTransform(horizontal, end ? zy : xy, 0, -up, a.x, a.y);
      if (horizontal < 0) {
        ctx.translate(length, 0);
        ctx.scale(-1, 1);
      }
      const repeats = !gym && !end ? 4 : 1;
      for (let i = 0; i < repeats; i++) {
        ctx.drawImage(
          facade,
          (i * length) / repeats,
          0,
          length / repeats + 0.03,
          height,
        );
      }
      const wall = ctx.createLinearGradient(0, 0, 0, height);
      wall.addColorStop(0, "#16161780");
      wall.addColorStop(0.08, "#16161700");
      wall.addColorStop(0.78, "#16161703");
      wall.addColorStop(1, "#16161760");
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, length, height);
      if (end ? east : !north) fill("#0e17252c", 0, 0, length, height);
      if (!gym) {
        fill("#31485d", 0, height * 0.694 - 1.1, length, 2.2);
        const n = end ? 2 : 8;
        for (let i = 0; i <= n; i++)
          fill(
            i % 2 ? "#c9c2b1" : "#31485d",
            (i * length) / n - 0.42,
            0,
            0.84,
            height,
          );
        if (!end && !north) {
          const door = length * 0.32;
          fill("#354d55", door - 9, height - 10, 18, 10);
          for (let i = -3; i <= 3; i++)
            fill("#d4d1c6", door + i * 2.9, height - 10, 0.17, 10);
          fill("#dcb463", length - 38, height - 13.5, 38, 3);
          for (let i = 0; i < 27; i++)
            fill("#977042", length - 37 + i * 1.4, height - 13.5, 0.11, 3);
        }
      }
      fill(gym ? "#897a68" : "#46596c", 0, 0, length, 0.85);
      fill("#d2cab8", 0, 0, length, 0.28);
    }
    if (!gym && !north) {
      const door = l + w * 0.32;
      ground(0.52);
      fill("#c9c2b2", door - 12, b, 24, 4.4);
      for (const offset of [-12, 12]) {
        const a = project(door + offset, 0, b + 7);
        ctx.setTransform(xx, xy, 0, up, a.x, a.y);
        fill("#e8dfce", 0, 0, 0.82, 10.2);
      }
      const a = project(r - 72, 0, b + 6);
      ctx.setTransform(xx, xy, 0, up, a.x, a.y);
      fill("#a49985", 0, 0, 72, 0.8);
      for (let i = 0; i <= 72; i++) fill("#393637", i, 0.8, 0.13, 3.3);
      for (const h of [1, 3.6, 4.1]) fill("#292426", 0, h, 72, 0.16);
      ground(10.8);
      fill("#31485d", door - 14.25, b, 28.5, 8.7);
      fill("#647e92", door - 13.7, b + 0.6, 27.4, 7.5);
    }
    ground(height);
    fill("#f0e5d4", l - 0.5, t - 0.5, w + 1, d + 1);
    fill("#475c65", l, t, w, d);
    fill(gym ? "#658383" : "#91a39d", l + 1, t + 1, w - 2, d - 2);
    const concrete = photos.get("concrete");
    if (concrete?.naturalWidth) {
      ctx.globalAlpha = 0.34;
      ctx.drawImage(concrete, l + 1, t + 1, w - 2, d - 2);
      ctx.globalAlpha = 1;
    }
    if (gym) {
      const arch = ctx.createLinearGradient(l, t, l, b);
      arch.addColorStop(0, "#141f2b40");
      arch.addColorStop(0.36, "#fcffff3b");
      arch.addColorStop(1, "#1a2d3d6a");
      ctx.fillStyle = arch;
      ctx.fillRect(l + 1, t + 1, w - 2, d - 2);
      for (let i = l + 3; i < r - 1; i += 3.6)
        fill("#25343641", i, t + 1, 0.2, d - 2);
      return;
    }
    fill("#2b414d60", l + 1, t + 1, w - 2, 1.5);
    fill("#2b414d60", l + 1, t + 1, 1.5, d - 2);
    fill("#cbcbbf", l + 10, t + 18, w - 20, 1);
    for (const base of [l + 22, r - 45]) {
      for (let i = 0; i < 4; i++) {
        const x = base + 5.2 * i,
          z = t + 19;
        fill("#25373f80", x + 1.2, z + 1.3, 5, 8);
        fill("#6c7976", x, z, 4.6, 7.8);
        fill("#d6d7c9", x, z, 4.6, 6.6);
        fill("#65726f", x + 0.6, z + 0.6, 3.4, 5.4);
      }
    }
    fill("#26353665", l + w * 0.5 - 8, t + 16, 27, 18);
    fill("#dfdcc8", l + w * 0.5 - 13, t + 12, 26, 17);
    fill("#667978", l + w * 0.5 - 12, t + 13, 24, 15);
  }

  type Actor = { x: number; z: number; depth: number; draw: () => void };
  const actors: Actor[] = [],
    active: Actor[] = [];
  const activeGravel: (() => void)[] = [];
  const high = Math.min(1, Math.max(0, (view.elevation - 48) / 25));
  const [tree, pine, crown] = tex.treeImages;
  const bed =
    view.editBed === undefined ? undefined : boseongBeds[view.editBed];
  for (const [x, z, h] of boseongTrees) {
    const foot = project(x, 0, z),
      center = project(x, h * 0.64, z);
    const r = h * view.scale * 0.5;
    if (
      foot.x + r < 0 ||
      foot.x - r > view.width ||
      center.y - 2 * r > view.height ||
      foot.y + r < 0
    )
      continue;
    // Cut away foreground crowns the same way as an obstructing wall.
    const reach = h * 0.33;
    if (
      bed &&
      intersectsBuilding(view, bed, [
        x - reach,
        z - reach,
        x + reach,
        z + reach,
        h * 0.24,
        h * 0.96,
      ])
    )
      continue;
    const id = Math.floor(x + z * 3);
    const side = (id % 4 ? tree : pine) ?? tree ?? pine;
    actors.push({
      x,
      z,
      depth: foot.depth,
      draw() {
        ctx.save();
        if (side && (!crown || high < 1)) {
          ctx.globalAlpha = crown ? 1 - high : 1;
          ctx.setTransform(id % 2 ? -1 : 1, 0, 0, 1, foot.x, foot.y);
          ctx.drawImage(side, -r, -1.94 * r, 2 * r, 2 * r);
        }
        if (crown && (!side || high > 0)) {
          ctx.globalAlpha = side ? high : 1;
          ctx.setTransform(1, 0, 0, 1, center.x, center.y);
          ctx.rotate(yaw + id);
          ctx.drawImage(crown, -r, -r, 2 * r, 2 * r);
        }
        ctx.restore();
      },
    });
  }
  for (const item of items) {
    const { x, z, kind, size, rotation } = item;
    const source = images.get(kind);
    if (!source?.naturalWidth) continue;
    const gravel = isGravel(kind);
    const pos = project(x, gravel ? 0.68 : 1.1, z);
    const side = size * pos.scale;
    if (
      pos.x + side < 0 ||
      pos.x - side > view.width ||
      pos.y - side > view.height ||
      pos.y + side < 0
    )
      continue;
    const ratio =
      (gravel ? size : side) /
      Math.max(source.naturalWidth, source.naturalHeight);
    const w = source.naturalWidth * ratio,
      h = source.naturalHeight * ratio;
    const draw = () => {
      if (gravel) {
        ground(0.68);
        ctx.translate(x, z);
      } else {
        ctx.setTransform(1, 0, 0, 1, pos.x, pos.y);
      }
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(
        source,
        -w / 2,
        gravel ? -h / 2 : side * (0.5 - groundAnchor(kind)) - h / 2,
        w,
        h,
      );
    };
    const focus = item.place === editablePlace;
    if (gravel) {
      if (focus) activeGravel.push(draw);
      else draw();
    } else {
      const actor = { x, z, depth: pos.depth, draw };
      (focus ? active : actors).push(actor);
    }
  }
  for (const draw of activeGravel) draw();
  ground(0.85);
  for (const { x, z, kind, size } of items) {
    if (isGravel(kind) || !images.has(kind)) continue;
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(0.686);
    const length = size * (isTree(kind) ? 0.79 : isStone(kind) ? 0.24 : 0.46);
    ctx.drawImage(
      tex.contact,
      -size * 0.21,
      -size * 0.235,
      length + size * 0.22,
      size * 0.47,
    );
    ctx.drawImage(
      tex.contact,
      -size * 0.31,
      -size * 0.16,
      size * 0.62,
      size * 0.32,
    );
    ctx.restore();
  }

  // A wall may span hundreds of world units. Sorting by its centre would
  // hide trees on the near side of a long wall, so partition by face first.
  actors.sort((a, b) => a.depth - b.depth);
  function drawBand(front: boolean) {
    for (const a of actors) {
      const block = a.x < 156 ? boseongBlocks.gym : boseongBlocks.main;
      const [x0, z0, x1, z1] = block;
      const inFront =
        a.z < z0 ? north : a.z > z1 ? !north : a.x > (x0 + x1) / 2 === east;
      if (inFront === front) a.draw();
    }
  }
  drawBand(false);
  if (!east) blocks.reverse();
  for (const name of blocks) building(name);
  drawBand(true);
  // The editable layer always remains reachable, including against a tree.
  active.sort((a, b) => a.depth - b.depth);
  for (const a of active) a.draw();
  ctx.restore();
}
