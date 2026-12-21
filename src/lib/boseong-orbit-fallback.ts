import { groundAnchor } from "./campus-tour";
import { isGravel, isStone, isTree } from "./florist";
import {
  intersectsBuilding,
  projectOrbit,
  type OrbitCamera,
  type OrbitItem,
} from "./garden-orbit";
import { boseongBeds, boseongCutaway } from "./boseong-orbit";
import {
  blockKeys,
  footprints,
  goalBases,
  fieldAngle,
  heights,
  plots,
  markerFoot,
  world,
  type XZ,
} from "./boseong-layout";
import { wallSheet } from "./boseong-buildings";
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
    contact: shade.canvas,
    ground: boseongGround(photos),
    soil: boseongSoil(photos),
    front: wallSheet(photos, "front"),
    main: wallSheet(photos, "main"),
    east: wallSheet(photos, "east"),
    gym: wallSheet(photos, "gym"),
    gymEnd: wallSheet(photos, "gymEnd"),
    rear: wallSheet(photos, "rear"),
    west: wallSheet(photos, "west"),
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
  const vx = Math.sin(yaw),
    vz = -Math.cos(yaw);
  const depthAt = ([x, z]: XZ) => x * vx + z * vz;
  const front = ([x, z]: XZ, [u, w]: XZ) => (w - z) * vx - (u - x) * vz;
  const polygon = (points: XZ[]) => {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    ctx.closePath();
  };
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
  ctx.fillStyle = "#c2c5b9";
  const radius =
    Math.hypot(view.width, view.height) /
    view.scale /
    Math.max(0.1, Math.sin((view.elevation * Math.PI) / 180));
  ctx.fillRect(view.x - radius, view.z - radius, 2 * radius, 2 * radius);
  ctx.drawImage(tex.ground, -300, -300, 1200, 1200);

  // Only the active teaching site gets a cleared-soil overlay.
  if (view.editBed !== undefined) {
    const plot = plots[view.editBed];
    const soil = ctx.createPattern(tex.soil, "repeat");
    soil?.setTransform(new DOMMatrix().scale(23 / tex.soil.width));
    ground(0.4);
    polygon(plot);
    ctx.fillStyle = soil ?? "#96694b";
    ctx.fill();
    ctx.lineWidth = 0.38;
    ctx.strokeStyle = "#58442ea8";
    ctx.stroke();
    if (view.editBed === 0) {
      ctx.fillStyle = "#32251624";
      ctx.fill();
    }
  }

  // Both sets of school wings share the footprint and orientation of the
  // WebGL model. Extrude the silhouette towards the southeast for shadows.
  const blocks = blockKeys.filter((name) => !boseongCutaway(view, name));
  ground(0.42);
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = "#131c2c";
  ctx.beginPath();
  for (const name of blocks) {
    const height = heights[name],
      pts = footprints[name];
    const dx = (height * 220) / 360,
      dz = height / 2;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length];
      const shift = (b[1] - a[1]) * dx > (b[0] - a[0]) * dz;
      const x = a[0] + (shift ? dx : 0),
        z = a[1] + (shift ? dz : 0);
      if (i === 0) ctx.moveTo(x, z);
      else ctx.lineTo(x, z);
      ctx.lineTo(b[0] + (shift ? dx : 0), b[1] + (shift ? dz : 0));
    }
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();

  // Elevated walkways linking both annexes to the classroom block.
  function covered(path: XZ[], height: number, width: number) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 11);
      for (let j = 0; j <= count; j++) {
        const t = j / count;
        const x = a[0] + (b[0] - a[0]) * t,
          z = a[1] + (b[1] - a[1]) * t;
        const foot = project(x, 0, z),
          top = project(x, height, z);
        ctx.resetTransform();
        fill("#8f887b", top.x, top.y, 0.65 * view.scale, foot.y - top.y);
      }
    }
    for (const h of [height - 0.7, height]) {
      ground(h);
      ctx.lineJoin = "round";
      ctx.lineWidth = width;
      ctx.strokeStyle = h === height ? "#ece8df" : "#918e82";
      ctx.beginPath();
      ctx.moveTo(...path[0]);
      for (const p of path.slice(1)) ctx.lineTo(...p);
      ctx.stroke();
    }
  }
  covered(
    [
      world(-35, -63.9),
      world(-36, -54),
      world(-31, -48),
      world(-22, -43),
      world(-17, -41),
    ],
    11,
    7.2,
  );
  covered(
    [
      world(-48, -19),
      world(-41, -20),
      world(-30, -20),
      world(-20, -22),
      world(-19, -27),
    ],
    10,
    6.1,
  );

  function building(name: keyof typeof footprints) {
    const corners = footprints[name];
    const gym = name === "gym";
    const height = heights[name];
    const wallHeight = gym ? height - 6 : height;
    const primary = name === "main" || name === "east";
    const tint = primary ? "#344961" : gym ? "#41688c" : "#a2a79d";
    for (let i = 0; i < 4; i++) {
      const a = corners[i],
        b = corners[(i + 1) % 4];
      if (front(a, b) <= 0.0001) continue;
      const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const left = project(b[0], wallHeight, b[1]),
        right = project(a[0], wallHeight, a[1]);
      ctx.setTransform(
        (right.x - left.x) / length,
        (right.y - left.y) / length,
        0,
        -up,
        left.x,
        left.y,
      );
      // The photographed south fronts are one continuous elevation per wing.
      // In particular, only the east elevation carries the school name.
      const south = primary && i === 2;
      const arches = gym && i % 2 === 1;
      const facade = gym
        ? arches
          ? tex.gym
          : tex.gymEnd
        : primary && !south
          ? tex.front
          : tex[name];
      const repeats =
        south || arches ? 1 : Math.max(1, Math.round(length / 60));
      for (let j = 0; j < repeats; j++)
        ctx.drawImage(
          facade,
          (j * length) / repeats,
          0,
          length / repeats + 0.03,
          wallHeight,
        );
      const wall = ctx.createLinearGradient(0, 0, 0, wallHeight);
      wall.addColorStop(0, "#16161780");
      wall.addColorStop(0.08, "#16161700");
      wall.addColorStop(0.78, "#16161703");
      wall.addColorStop(1, "#16161760");
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, length, wallHeight);
      if (i === 1 || i === 0) fill("#0e17252c", 0, 0, length, wallHeight);
      if (primary && !south) {
        fill("#344962", 0, wallHeight * 0.67, length, 1.3);
        for (let j = 0; j <= repeats * 3; j++)
          fill(
            j % 3 ? "#bebfb9" : "#374762",
            (j * length) / (repeats * 3) - 0.28,
            0,
            0.56,
            wallHeight,
          );
      }
      if (gym && i % 2 === 0) {
        polygon([
          [0, 0],
          [length / 2, -6],
          [length, 0],
        ]);
        ctx.fillStyle = "#d0bea7";
        ctx.fill();
      }
      if (!south) fill(tint, 0, -0.1, length, 1.35);
      fill("#f5f3e8", 0, -0.12, length, 0.32);
    }

    if (gym) {
      // The gym ridge follows its long axis. Render the near slope last.
      const mid = (a: XZ, b: XZ): XZ => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const ridgeA = mid(corners[0], corners[1]),
        ridgeB = mid(corners[3], corners[2]);
      const sides = [0, 1].sort(
        (i, j) => depthAt(corners[i]) - depthAt(corners[j]),
      );
      for (const i of sides) {
        const [x, z] = corners[i];
        const a = project(x, wallHeight, z),
          b = project(corners[3 - i][0], wallHeight, corners[3 - i][1]);
        const c = project(ridgeA[0], height, ridgeA[1]);
        const d = project(ridgeB[0], height, ridgeB[1]);
        ctx.resetTransform();
        polygon([
          [a.x, a.y],
          [b.x, b.y],
          [d.x, d.y],
          [c.x, c.y],
        ]);
        const metal = ctx.createLinearGradient(a.x, a.y, c.x, c.y);
        metal.addColorStop(0, i ? "#466f9b" : "#5187b5");
        metal.addColorStop(1, i ? "#7fb4dc" : "#91c7ec");
        ctx.fillStyle = metal;
        ctx.fill();
        ctx.strokeStyle = "#c0def2";
        ctx.lineWidth = 0.5;
        ctx.stroke();
        ctx.lineWidth = 0.35;
        ctx.strokeStyle = "#2e537c80";
        ctx.beginPath();
        for (let j = 1; j < 36; j++) {
          const t = j / 36;
          ctx.moveTo(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
          ctx.lineTo(c.x + (d.x - c.x) * t, c.y + (d.y - c.y) * t);
        }
        ctx.stroke();
      }
      return;
    }

    ground(height);
    polygon(corners);
    ctx.fillStyle = primary ? "#aaaabc" : "#dfdcd1";
    ctx.fill();
    ctx.lineWidth = 0.92;
    ctx.strokeStyle = "#eeeae1";
    ctx.stroke();
    ctx.save();
    ctx.clip();
    const [l, t] = corners[0],
      [r, b] = corners[1];
    const width = Math.hypot(r - l, b - t);
    ctx.translate(l, t);
    ctx.rotate(Math.atan2(b - t, r - l));
    if (primary) {
      // Photovoltaic panels in three rows on each of the angled wings.
      const cols = name === "main" ? 14 : 18;
      const tile = (width - 16) / cols;
      for (let j = 0; j < 3; j++) {
        const y = 7 + j * 10;
        fill("#34405765", 9, y + 1.4, cols * tile, 9.8);
        fill("#b3bcbc", 7.5, y - 0.5, cols * tile + 1, 9.8);
        for (let k = 0; k < cols; k++) {
          fill(
            j === 0 ? "#243849" : "#324355",
            8 + k * tile,
            y,
            tile - 0.22,
            9.15,
          );
          fill("#859ea455", 8 + k * tile, y + 4.5, tile - 0.22, 0.2);
        }
      }
      for (let j = 0; j < 3; j++) {
        const x = width * 0.6 + j * 6;
        fill("#22293777", x + 1, 4, 5, 5);
        fill("#f5f5ef", x, 3, 5, 5);
        fill("#8c989b", x + 0.5, 3.5, 4, 4);
      }
    } else {
      for (let i = 3; i < width; i += 3.25) fill("#4e555833", i, 0, 0.14, 115);
      fill("#fcfcf3", 1, 1, width - 2, 1);
    }
    ctx.restore();
    if (name === "east") {
      // A shallow bronze parapet projects above the school-name panel.
      const a = corners[3],
        b = corners[2];
      const dx = b[0] - a[0],
        dz = b[1] - a[1];
      const length = Math.hypot(dx, dz);
      const edge = (u: number, offset: number): XZ => [
        a[0] + dx * u - (dz * offset) / length,
        a[1] + dz * u + (dx * offset) / length,
      ];
      const cap = [
        edge(0.815, 0),
        edge(1, 0),
        edge(1, 1.35),
        edge(0.815, 1.35),
      ];
      ctx.resetTransform();
      for (let i = 0; i < cap.length; i++) {
        const first = cap[i],
          last = cap[(i + 1) % cap.length];
        if (front(first, last) <= 0) continue;
        const point = ([x, z]: XZ, y: number): XZ => {
          const p = project(x, y, z);
          return [p.x, p.y];
        };
        polygon([
          point(first, height),
          point(last, height),
          point(last, 38.55),
          point(first, 38.55),
        ]);
        ctx.fillStyle = i === 2 ? "#897851" : "#67583b";
        ctx.fill();
      }
      ground(38.55);
      polygon(cap);
      ctx.fillStyle = "#bcab83";
      ctx.fill();
    }
    if (name === "rear") {
      const [x, z] = world(-33, -76);
      ground(34);
      fill("#f2f1ea", x - 14, z - 12.4, 28, 24.8);
    }
    if (name === "west") {
      const [x, z] = world(-49, -17);
      for (let h = 1; h <= height; h++) {
        ground(h);
        ctx.beginPath();
        ctx.arc(x, z, 13, 0, 2 * Math.PI);
        ctx.fillStyle =
          h === height ? "#eeebe3" : h % 8 === 5 ? "#aca79e" : "#d1c6b5";
        ctx.fill();
      }
    }
  }

  type Actor = { x: number; z: number; depth: number; draw: () => void };
  const actors: Actor[] = [],
    active: Actor[] = [];
  const activeGravel: (() => void)[] = [];
  const high = Math.min(1, Math.max(0, (view.elevation - 48) / 25));
  const [tree, pine, crown] = tex.treeImages;
  const bed =
    view.editBed === undefined ? undefined : boseongBeds[view.editBed];
  // Ground posts follow the track axis. The two goal frames face one another.
  for (const [index, [left, right]] of goalBases.entries()) {
    const sign = index === 0 ? 1 : -1;
    const x = (left[0] + right[0]) / 2,
      z = (left[1] + right[1]) / 2;
    const center = project(x, 0, z);
    const radius = view.scale * 12;
    if (
      center.x < -radius ||
      center.y < -radius ||
      center.x > view.width + radius ||
      center.y > view.height + radius
    )
      continue;
    actors.push({
      x,
      z,
      depth: center.depth,
      draw() {
        const point = (t: number, depth: number, h: number): XZ => {
          const p = project(
            left[0] +
              (right[0] - left[0]) * t +
              depth * sign * Math.cos(fieldAngle),
            h,
            left[1] +
              (right[1] - left[1]) * t +
              depth * sign * Math.sin(fieldAngle),
          );
          return [p.x, p.y];
        };
        const path = (...pts: XZ[]) => {
          ctx.moveTo(...pts[0]);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(...pts[i]);
        };
        ctx.save();
        ctx.resetTransform();
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        if (view.scale > 1.5) {
          ctx.beginPath();
          for (let i = 1; i < 13; i++)
            path(point(i / 13, 3, 0), point(i / 13, 1.2, 6.4));
          for (let i = 1; i < 7; i++) {
            const depth = 3 - (i * 1.8) / 7;
            path(
              point(0, depth, (i * 6.4) / 7),
              point(1, depth, (i * 6.4) / 7),
            );
          }
          ctx.lineWidth = 0.55;
          ctx.strokeStyle = "#fff9";
          ctx.stroke();
        }
        ctx.beginPath();
        for (const t of [0, 1]) {
          path(
            point(t, 0, 0),
            point(t, 3, 0),
            point(t, 1.2, 6.4),
            point(t, 0, 6.4),
            point(t, 0, 0),
          );
        }
        path(point(0, 3, 0), point(1, 3, 0));
        path(point(0, 1.2, 6.4), point(1, 1.2, 6.4));
        path(point(0, 0, 6.4), point(1, 0, 6.4));
        const thickness = Math.max(0.85, 0.28 * view.scale);
        ctx.lineWidth = thickness + 0.8;
        ctx.strokeStyle = "#403a334d";
        ctx.stroke();
        ctx.lineWidth = thickness;
        ctx.strokeStyle = "#fffef4";
        ctx.stroke();
        ctx.restore();
      },
    });
  }
  const marker = project(markerFoot[0], 1.1, markerFoot[1]);
  actors.push({
    x: markerFoot[0],
    z: markerFoot[1],
    depth: marker.depth,
    draw() {
      ctx.setTransform(view.scale, 0, 0, view.scale, marker.x, marker.y);
      ctx.drawImage(tex.rock, -4, -5, 8, 5);
    },
  });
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

  // Sort by the face under the actor's screen column. A canopy immediately
  // in front of a long angled wing must stay visible even when the far end
  // of that same wing is closer to the eye than the trunk.
  const depthOf = (name: keyof typeof footprints) =>
    footprints[name].reduce((sum, p) => sum + depthAt(p), 0) / 4;
  blocks.sort((a, b) => depthOf(a) - depthOf(b));
  const bands = blocks.map(() => [] as Actor[]);
  const near: Actor[] = [];
  for (const actor of actors.sort((a, b) => a.depth - b.depth)) {
    const x = project(actor.x, 0, actor.z).x;
    const band = blocks.findIndex((name) => {
      const corners = footprints[name];
      return corners.some((a, i) => {
        const b = corners[(i + 1) % 4];
        if (front(a, b) <= 0.0001) return false;
        const left = project(b[0], 0, b[1]),
          right = project(a[0], 0, a[1]);
        if (x < left.x || x > right.x) return false;
        const t = (x - left.x) / (right.x - left.x);
        return actor.depth < left.depth + (right.depth - left.depth) * t;
      });
    });
    (bands[band] ?? near).push(actor);
  }
  blocks.forEach((name, i) => {
    for (const a of bands[i]) a.draw();
    building(name);
  });
  for (const a of near) a.draw();
  // The editable layer always remains reachable, including against a tree.
  active.sort((a, b) => a.depth - b.depth);
  for (const a of active) a.draw();
  ctx.restore();
}
