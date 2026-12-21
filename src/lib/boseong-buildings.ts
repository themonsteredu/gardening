import type { Group, Matrix4 } from "three";
import { footprints, world, heights } from "./boseong-layout";

type Three = typeof import("three");
type Photos = ReadonlyMap<string, HTMLImageElement>;
type P = readonly [number, number];
type Skin = "east" | "main" | "front" | "gym" | "rear" | "west" | "gymEnd";
const sheets = new WeakMap<Photos, Map<Skin, HTMLCanvasElement>>();
const len = (a: P, b: P) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const mix = (a: P, b: P, t: number): P => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];
const mid = (a: P, b: P) => mix(a, b, 0.5);
const yaw = (a: P, b: P) => Math.atan2(a[1] - b[1], b[0] - a[0]);

// South elevations facing the track, in artwork coordinates. A single set
// of dimensions drives the flat fallback and the projecting WebGL trim.
const elevations = {
  east: {
    width: 2048,
    centers: [
      1928, 1774, 1595, 1451, 1286, 1141, 996, 851, 706, 536, 388, 240, 92,
    ],
  },
  main: {
    width: 1620,
    centers: Array.from({ length: 10 }, (_, i) => 1503 - 154 * i),
  },
};
const casing = { left: 608, right: 1382, top: 61, base: 396, jamb: 32 };
const nameplate = { left: 1669, bottom: 397, depth: 1.35, top: 38.55 };
const openings = [108, 250, 403];
// Unobstructed classroom panes in the bundled garden illustrations. Sample
// inside each frame so no railing, second mullion or sloping sill is baked in.
// The school geometry and sign stay independent of these material samples.
const reflections = [
  ["e", 631, 153, 25, 43],
  ["e", 663, 154, 24, 41],
  ["e", 695, 154, 24, 42],
  ["e", 724, 152, 25, 44],
  ["e", 344, 160, 19, 38],
  ["e", 394, 158, 18, 39],
  ["e", 628, 4, 24, 31],
  ["e", 664, 4, 19, 31],
  ["d", 1300, 137, 91, 99],
  ["d", 1436, 120, 107, 117],
  ["c", 759, 246, 33, 57],
  ["c", 805, 249, 32, 51],
] as const;

function southElevation(
  c: HTMLCanvasElement,
  wing: keyof typeof elevations,
  photos: Photos,
) {
  const { width, centers } = elevations[wing];
  const east = wing === "east";
  c.width = width;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  function fill(
    color: string | CanvasGradient,
    x: number,
    y: number,
    w: number,
    h: number,
  ) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  // Small, repeatable variations in the stretcher bond and reflections.
  let seed = 41;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const brick = document.createElement("canvas");
  brick.width = 252;
  brick.height = 84;
  const mason = brick.getContext("2d")!;
  mason.fillStyle = "#c5957b";
  mason.fillRect(0, 0, brick.width, brick.height);
  const tones = [
    "#ae634b",
    "#b46b55",
    "#aa5c45",
    "#b9684d",
    "#a66149",
    "#c26e50",
  ];
  for (let row = 0; row < 24; row++)
    for (let col = -1; col < 28; col++) {
      mason.fillStyle = tones[Math.floor(noise() * tones.length)];
      mason.fillRect(col * 9 + (row % 2) * 4.5, row * 3.5, 8.4, 3.06);
    }
  ctx.fillStyle = ctx.createPattern(brick, "repeat")!;
  ctx.fillRect(0, 0, width, 512);
  const wall = photos.get("e");
  if (wall?.naturalWidth) {
    const course = document.createElement("canvas");
    course.width = 384;
    course.height = 84;
    const surface = course.getContext("2d")!;
    for (const flip of [-1, 1]) {
      surface.setTransform(flip, 0, 0, 1, 192, 0);
      surface.drawImage(wall, 345, 81, 227, 36, 0, 0, 192, 42);
      surface.drawImage(wall, 351, 79, 224, 36, 0, 42, 192, 42);
    }
    ctx.save();
    ctx.globalAlpha = 0.52;
    ctx.fillStyle = ctx.createPattern(course, "repeat")!;
    ctx.fillRect(0, 0, width, 512);
    ctx.restore();
  }
  const shade = ctx.createLinearGradient(0, 0, 0, 512);
  shade.addColorStop(0, "#311e1e38");
  shade.addColorStop(0.04, "#ffe9cd0d");
  shade.addColorStop(0.77, "#5c3b2e04");
  shade.addColorStop(1, "#2c222254");
  fill(shade, 0, 0, width, 512);
  // Narrow pale lintels and continuous precast sills on the brick bays.
  for (const y of openings) {
    for (const band of [y - 7, y + 69]) {
      fill("#3f201c70", 0, band + 6, width, 5);
      fill("#eee9dc", 0, band, width, 7);
      fill("#fff7ec", 0, band, width, 1.5);
    }
  }
  fill("#e7e3dc", 0, 0, width, 4);
  fill("#aaa59c", 0, 500, width, 12);
  if (east) {
    const { left, bottom } = nameplate;
    fill("#311e215e", left - 6, 0, width - left + 6, bottom + 7);
    const ochre = ctx.createLinearGradient(0, 0, 0, bottom);
    ochre.addColorStop(0, "#a18c58");
    ochre.addColorStop(0.5, "#927d4b");
    ochre.addColorStop(1, "#816d40");
    fill(ochre, left, 0, width - left, bottom);
    for (let x = left; x < width; x += 22) {
      fill("#50432c90", x, 0, 1.6, bottom);
      fill("#e8cf9038", x + 2, 0, 1.4, bottom);
    }
    for (const y of [99, 180, 240, 323, 394])
      fill("#493b2ad4", left, y, width - left, 2);
    // Raised letters occupy the same end bay in the fallback and 3D view.
    ctx.save();
    ctx.font = '900 40px "Noto Sans CJK KR","Malgun Gothic",sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "#211d19";
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 4;
    ctx.shadowBlur = 4;
    const label = "보성초등학교";
    Array.from(label).forEach((letter, i) => {
      const x = (width + left) / 2 + (i - 2.5) * 46;
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#413934";
      ctx.strokeText(letter, x, 41);
      ctx.fillStyle = "#fffefa";
      ctx.fillText(letter, x, 41);
    });
    ctx.restore();
  }
  for (let i = 0; i < centers.length; i++) {
    const center = centers[i];
    for (let floor = 0; floor < 3; floor++) {
      const y = openings[floor],
        x = center - 58;
      const door =
        floor === 2 && (east ? [0, 2, 4, 6, 8, 10].includes(i) : i % 3 === 0);
      const gold = east && i < 2 && floor < 2;
      fill(gold ? "#54452d" : "#683f36", x - 5, y - 5, 126, 78);
      fill("#e4e6e3", x - 3, y - 2, 122, 72);
      const daylight = ctx.createLinearGradient(x, y, x, y + 68);
      daylight.addColorStop(0, floor === 2 ? "#101b2485" : "#6f8fa9ad");
      daylight.addColorStop(0.71, floor === 2 ? "#14222840" : "#8496a365");
      daylight.addColorStop(1, "#14212d32");
      fill("#435562", x, y, 116, 68);
      const blind = floor === 2 || noise() < 0.35 ? 0 : noise() * 32;
      const start = Math.floor(noise() * reflections.length);
      for (let k = 0; k < 4; k++) {
        const pane = x + k * 29;
        const [key, sx, sy, sw, sh] = reflections[(start + k) % reflections.length];
        const source = photos.get(key);
        if (source?.naturalWidth) {
          ctx.drawImage(source, sx, sy, sw, sh, pane, y, 29, 68);
        }
        fill(daylight, pane, y, 29, 68);
        if (blind) {
          const stop = blind + noise() * 5;
          fill("#c6c2b258", pane, y + 23, 29, stop);
          for (let offset = 1; offset < stop; offset += 2.5)
            fill("#26343a55", pane, y + 23 + offset, 29, 0.8);
        }
        fill("#25323c98", pane + 1, y, 2, 68);
        fill("#ecf0ef", pane - 1, y, 2.3, 68);
      }
      fill("#3d4950", x, y + 24, 116, 1.65);
      fill("#e3e6e4", x, y + 21, 116, 3);
      fill("#151e2a61", x, y, 116, 4);
      if (door) {
        fill("#d9d9d3", x + 72, y + 16, 48, 94);
        fill("#15202d", x + 75, y + 19, 42, 91);
        if (wall?.naturalWidth)
          ctx.drawImage(wall, 890, 154, 40, 77, x + 75, y + 19, 42, 91);
        fill("#67757a", x + 75, y + 24, 42, 2);
        fill("#c5b8aa", x + 78, y + 64, 2, 8);
      }
      if (floor < 2 && i % 2 === 0) {
        fill("#493531", center + 13, y - 23, 9, 7);
        fill("#dedacf", center + 14, y - 24, 8, 4);
      }
    }
  }
  if (east) {
    const { left, right, top, base, jamb } = casing;
    const frame = (x: number, y: number, w: number, h: number) => {
      fill("#1b212ba8", x - 5, y + 5, w + 6, h + 2);
      fill("#253c53", x, y, w, h);
      for (let u = x + 18; u < x + w; u += 18) {
        fill("#142735b0", u, y, 1.7, h);
        fill("#69819870", u + 2, y, 1.4, h);
      }
      fill("#506477", x, y, w, 2);
    };
    frame(left, top, jamb, base - top);
    frame(right - jamb, top, jamb, base - top);
    frame(left, top, right - left, 48);
    frame(left, base - 47, right - left, 47);
    for (let n = 0; n < 5; n++)
      for (const y of [85, 373]) {
        fill("#131e2a", centers[n + 4] - 5, y, 10, 8);
        fill("#e7dfcb", centers[n + 4] - 4, y, 8, 4);
      }
  } else {
    const entrance = width * 0.76;
    fill("#1c2b34", entrance - 138, 369, 276, 132);
    for (let i = -3; i <= 3; i++)
      fill("#c3c9c9", entrance + i * 41, 370, 3, 127);
    fill("#273f56", entrance - 174, 310, 348, 47);
    fill("#efede5", entrance - 174, 310, 348, 6);
    fill("#ccc2b5", entrance - 170, 495, 340, 17);
  }
  // Narrow perimeter rail at the gravel strip.
  for (let x = 2; x < width; x += 7) fill("#242728ad", x, 468, 1.45, 40);
  for (let x = 2; x < width; x += 98) fill("#292c2d", x, 464, 3.2, 46);
  for (const y of [467, 498]) fill("#272a2c", 0, y, width, 3);
}

// Derive the brick and tinted-glass finishes from the bundled garden illustrations.
// The roof details, heights and elevations are visual estimates.
export function wallSheet(photos: Photos, face: Skin) {
  const cache = sheets.get(photos) ?? new Map<Skin, HTMLCanvasElement>();
  const cached = cache.get(face);
  if (cached) return cached;
  const gym = face === "gym" || face === "gymEnd";
  const c = document.createElement("canvas");
  if (face === "east" || face === "main") {
    southElevation(c, face, photos);
    cache.set(face, c);
    sheets.set(photos, cache);
    return c;
  }
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const brick = photos.get("c"),
    glazing = photos.get("d"),
    arch = photos.get("a");
  rect(gym ? "#b27d60" : "#bd815e", 0, 0, 1024, 512);
  if (brick?.naturalWidth) {
    ctx.globalAlpha = gym ? 0.65 : 0.86;
    for (let y = 0; y < 512; y += 73)
      for (let x = 0; x < 1024; x += 86)
        ctx.drawImage(brick, 435, 88, 86, 73, x, y, 86, 73);
    ctx.globalAlpha = 1;
  }
  if (face === "rear") rect("#dfd9c9b0", 0, 0, 1024, 512);
  if (face === "west") rect("#eedec9cc", 0, 0, 1024, 512);
  function glass(
    x: number,
    y: number,
    w: number,
    h: number,
    n: number,
    columns = 4,
  ) {
    rect("#683f31", x - 5, y - 5, w + 10, h + 12);
    rect("#e9e5dc", x - 3, y - 3, w + 6, h + 6);
    rect("#36464c", x, y, w, h);
    if (glazing?.naturalWidth && n % 3 !== 2)
      ctx.drawImage(glazing, 1290, 55, 267, 182, x, y, w, h);
    else if (brick?.naturalWidth)
      ctx.drawImage(brick, 645 + ((n + 1) % 2) * 90, 200, 189, 104, x, y, w, h);
    rect("#16354642", x, y, w, h);
    for (let k = 1; k < columns; k++)
      rect("#eeeade", x + (w * k) / columns - 1.5, y, 3, h);
    rect("#e5e7de", x, y + h * 0.27, w, 3);
    rect("#33252340", x, y, w, 6);
    rect("#f3e7d5", x - 5, y + h + 2, w + 10, 5);
    rect("#3f271c4d", x - 5, y + h + 7, w + 10, 5);
  }
  if (face === "gymEnd") {
    rect("#ecd7c4", 0, 375, 1024, 8);
    for (const x of [72, 848])
      for (let j = 0; j < 3; j++) glass(x, 66 + j * 148, 103, 83, j, 2);
    for (const x of [216, 378, 539, 701]) glass(x, 49, 116, 64, 0);
    for (const x of [182, 838]) rect("#f8e7cb", x, 0, 5, 508);
    for (let j = 0; j < 8; j++) rect("#673d2e60", 228, 188 + j * 11, 568, 4);
    rect("#564e42", 401, 357, 222, 143);
    for (let j = 0; j < 4; j++) glass(415 + 50 * j, 366, 42, 122, 0, 1);
  } else if (gym) {
    rect("#e9d5b1", 0, 36, 1024, 8);
    rect("#ede1cc", 0, 374, 1024, 7);
    for (const x of [181, 335, 689, 843]) {
      const archPath = (radius: number) => {
        ctx.beginPath();
        ctx.moveTo(x - radius, 301);
        ctx.arc(x, 129, radius, Math.PI, 2 * Math.PI);
        ctx.lineTo(x + radius, 301);
        ctx.closePath();
      };
      archPath(61);
      ctx.fillStyle = "#ffeed4";
      ctx.fill();
      archPath(55);
      ctx.save();
      ctx.clip();
      rect("#255051", x - 56, 68, 112, 236);
      if (arch?.naturalWidth)
        ctx.drawImage(arch, 493, 137, 106, 153, x - 56, 67, 112, 238);
      for (const dx of [-26, 0, 26]) rect("#345358", x + dx - 2, 68, 4, 246);
      for (let i = 0; i < 4; i++) rect("#36545a", x - 55, 126 + 45 * i, 110, 4);
      ctx.restore();
      rect("#b5cb8b", x - 54, 302, 108, 70);
      rect("#d99269", x - 15, 325, 30, 24);
      glass(x - 52, 390, 104, 93, 0);
    }
    for (const x of [25, 958])
      for (let j = 0; j < 3; j++) glass(x, 67 + j * 146, 41, 82, j, 2);
    rect("#e8d8bf", 422, 249, 180, 62);
    rect("#8b4330", 426, 253, 172, 54);
    for (const x of [460, 512, 564]) {
      ctx.save();
      ctx.translate(x, 280);
      ctx.rotate(Math.PI / 4);
      rect("#f5ebda", -13, -13, 26, 26);
      ctx.restore();
    }
    for (let i = 0; i < 2; i++) {
      rect("#d5c6ae", 450, 82 + 88 * i, 124, 36);
      for (let k = 0; k < 20; k++)
        rect("#645944", 453 + k * 6, 86 + 88 * i, 3, 27);
    }
  } else {
    const floors = face === "west" ? 2 : 3;
    for (let j = 0; j < floors; j++) {
      const fh = 503 / floors,
        y = fh * j,
        isGround = j === floors - 1;
      rect(isGround ? "#28384b" : "#eddbc5", 0, y, 1024, isGround ? 33 : 9);
      rect("#482e2545", 0, y + (isGround ? 33 : 9), 1024, 8);
      for (let i = 0; i < 6; i++)
        glass(
          ((i + 0.5) * 1024) / 6 - 68,
          y + fh * 0.26,
          136,
          fh * 0.52,
          i + j,
        );
    }
  }
  const dark = ctx.createLinearGradient(0, 0, 0, 512);
  dark.addColorStop(0, "#09152c75");
  dark.addColorStop(0.15, "transparent");
  dark.addColorStop(0.8, "transparent");
  dark.addColorStop(1, "#321e174a");
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, 1024, 512);
  rect("#ada496", 0, 497, 1024, 15);
  rect("#f0ebdf", 0, 496, 1024, 3);
  cache.set(face, c);
  sheets.set(photos, cache);
  return c;
}

// Group trim into instanced geometry so each mapped footprint can be hidden
// independently when the camera is between a pupil and the planting bed.
function structure(T: Three, campus: Group, name: string) {
  const g = new T.Group();
  g.name = name;
  campus.add(g);
  const parts: [Matrix4, number][] = [];
  const pose = new T.Object3D();
  function box(
    tint: number,
    p: P,
    h: number,
    w: number,
    d: number,
    depth: number,
    angle = 0,
    slope = 0,
  ) {
    pose.position.set(p[0], h, p[1]);
    pose.rotation.set(0, angle, slope, "YXZ");
    pose.scale.set(w, d, depth);
    pose.updateMatrix();
    parts.push([pose.matrix.clone(), tint]);
  }
  function line(
    tint: number,
    a: P,
    b: P,
    h: number,
    thickness: number,
    depth: number,
  ) {
    box(tint, mid(a, b), h, len(a, b) + 0.04, thickness, depth, yaw(a, b));
  }
  function cap(points: readonly P[], levels: number[], color: number) {
    const geometry = new T.BufferGeometry();
    const vertices = points.flatMap(([x, z], index) => [x, levels[index], z]);
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(vertices, 3),
    );
    geometry.setIndex(points.length === 3 ? [0, 2, 1] : [0, 2, 1, 0, 3, 2]);
    geometry.computeVertexNormals();
    g.add(
      new T.Mesh(
        geometry,
        new T.MeshLambertMaterial({ color, side: T.DoubleSide }),
      ),
    );
  }
  function finish() {
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshLambertMaterial(),
      parts.length,
    );
    const color = new T.Color();
    parts.forEach(([matrix, tint], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.setHex(tint));
    });
    g.add(mesh);
  }
  return { g, line, box, cap, finish };
}

const navy = 0x394d62,
  ivory = 0xf0e7d5,
  glass = 0x315355;

export function addBoseongBuildings(T: Three, campus: Group, photos: Photos) {
  function sheet(type: Skin) {
    const tex = new T.CanvasTexture(wallSheet(photos, type));
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = T.RepeatWrapping;
    return new T.MeshLambertMaterial({ map: tex });
  }
  const panes = document.createElement("canvas");
  panes.width = 384;
  panes.height = 256;
  const glazing = panes.getContext("2d")!;
  const image = photos.get("d");
  if (image?.naturalWidth)
    glazing.drawImage(image, 1317, 98, 88, 118, 0, 0, 384, 256);
  const sky = glazing.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0, "#172937cd");
  sky.addColorStop(0.26, "#79969889");
  sky.addColorStop(0.87, "#26414195");
  sky.addColorStop(1, "#648f7ab0");
  glazing.fillStyle = sky;
  glazing.fillRect(0, 0, 384, 256);
  const reflected = new T.CanvasTexture(panes);
  reflected.colorSpace = T.SRGBColorSpace;
  reflected.wrapS = reflected.wrapT = T.MirroredRepeatWrapping;
  const glassFinish = new T.MeshLambertMaterial({ map: reflected });
  const materials = {
    main: sheet("main"),
    east: sheet("east"),
    front: sheet("front"),
    rear: sheet("rear"),
    west: sheet("west"),
    gym: sheet("gym"),
    gymEnd: sheet("gymEnd"),
  };
  for (const name of ["main", "east", "gym", "rear", "west"] as const) {
    const points = footprints[name];
    const [nw, ne, se, sw] = points;
    const gym = name === "gym",
      rear = name === "rear",
      west = name === "west",
      academic = name === "main" || name === "east";
    const height = heights[name] - (gym ? 6 : 0);
    const { g, box, line, cap, finish } = structure(T, campus, name);
    for (let s = 0; s < 4; s++) {
      // Traverse in the direction that leaves the outward normal at local +Z.
      const a = points[(s + 1) % 4],
        b = points[s],
        l = len(a, b),
        az = yaw(a, b);
      const point = (dx: number, dz = 0): P => [
        a[0] + dx * Math.cos(az) + dz * Math.sin(az),
        a[1] - dx * Math.sin(az) + dz * Math.cos(az),
      ];
      const trim = (
        color: number,
        dx: number,
        h: number,
        w: number,
        thickness: number,
        d: number,
        dz = 0,
      ) => box(color, point(dx, dz), h, w, thickness, d, az);
      const arches = gym && (s === 1 || s === 3);
      const front = academic && s === 2;
      const material = front
        ? materials[name]
        : arches
          ? materials.gym
          : gym
            ? materials.gymEnd
            : rear
              ? materials.rear
              : west
                ? materials.west
                : materials.front;
      const plane = new T.PlaneGeometry(l, height);
      const repeats = arches || front ? 1 : Math.max(1, Math.round(l / 60));
      const uv = plane.getAttribute("uv");
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * repeats);
      const wall = new T.Mesh(plane, material);
      wall.rotation.y = az;
      const center = mid(a, b);
      wall.position.set(center[0], height / 2, center[1]);
      g.add(wall);
      if (!front) {
        line(academic ? navy : ivory, a, b, height - 0.4, 1.9, 1.22);
        line(0xe2e0d2, a, b, height + 0.6, 0.26, 1.52);
        line(0xa0917f, a, b, 0.4, 0.8, 0.56);
        if (!gym) {
          const n = west ? 2 : 3;
          for (let i = 1; i < n; i++)
            line(i === 1 ? navy : ivory, a, b, (i * height) / n, 0.65, 1.08);
          for (let i = 0; i <= repeats; i++)
            trim(
              academic ? navy : ivory,
              (l * i) / repeats,
              height / 2,
              1.25,
              height,
              0.8,
            );
        }
      }
      if (academic && s === 2) {
        const { width, centers } = elevations[name];
        const sx = l / width;
        const sy = height / 512;
        const east = name === "east";
        // A cropped region uses the wall's original texture, preserving
        // registration between a projecting bay and its side reveals.
        const projection = (
          x: number,
          y: number,
          w: number,
          h: number,
          d: number,
          tint: number,
        ) => {
          const middle = (x + w / 2) * sx;
          const level = height - (y + h / 2) * sy;
          trim(tint, middle, level, w * sx, h * sy, d, d / 2 - 0.035);
          const panel = new T.PlaneGeometry(w * sx, h * sy);
          const uv = panel.getAttribute("uv");
          for (let i = 0; i < uv.count; i++) {
            uv.setXY(
              i,
              (x + w * uv.getX(i)) / width,
              1 - (y + h * (1 - uv.getY(i))) / 512,
            );
          }
          const p = point(middle, d);
          const pane = new T.Mesh(panel, materials[name]);
          pane.rotation.y = az;
          pane.position.set(p[0], level, p[1]);
          g.add(pane);
        };
        const brickEnd = east ? nameplate.left * sx : l;
        trim(0xd9d7ca, brickEnd / 2, height + 0.03, brickEnd, 0.32, 0.7);
        for (const y of openings) {
          for (const band of [y - 4, y + 72]) {
            if (y === openings[2] && band > y) continue;
            const end = y === openings[2] ? l : brickEnd;
            trim(0xe5e1d8, end / 2, height - band * sy, end, 0.36, 0.41, 0.05);
          }
        }
        for (let i = 0; i < centers.length; i++) {
          const dx = centers[i] * sx;
          for (const y of openings) {
            if (y === openings[2] && !east && Math.abs(dx - l * 0.76) < 13)
              continue;
            if (y === openings[2] && (east ? i % 2 === 0 : i % 3 === 0))
              continue;
            const offset =
              east && i < 2 && y !== openings[2] ? nameplate.depth : 0;
            trim(
              0xc3c4c0,
              dx,
              height - (y + 69) * sy,
              123 * sx,
              0.17,
              0.5,
              0.14 + offset,
            );
          }
        }
        // Lower railing, interrupted at the entrance. The solar roof
        // parapet stays behind the reddish face except at the east end.
        const rail = (start: number, end: number) => {
          for (const y of [1.02, 3.04])
            trim(0x3a3935, (end + start) / 2, y, end - start, 0.11, 0.13, 1.94);
          const count = Math.ceil((end - start) / 6);
          for (let i = 0; i <= count; i++)
            trim(
              0x46453f,
              start + ((end - start) * i) / count,
              1.56,
              0.14,
              3.12,
              0.13,
              1.94,
            );
        };
        if (east) {
          const { left, right, top, base, jamb } = casing;
          const steel = 0x23384d;
          projection(left, top + 48, jamb, base - top - 95, 0.95, steel);
          projection(
            right - jamb,
            top + 48,
            jamb,
            base - top - 95,
            0.95,
            steel,
          );
          projection(left, top, right - left, 48, 0.97, steel);
          projection(left, base - 47, right - left, 47, 0.97, steel);
          const { left: x, bottom, depth, top: crest } = nameplate;
          const w = (width - x) * sx;
          projection(x, 0, width - x, bottom, depth, 0x887342);
          trim(
            0xa18c58,
            l - w / 2,
            (height + crest) / 2,
            w,
            crest - height,
            depth + 4,
            (depth - 4) / 2,
          );
          trim(
            0x615b47,
            l - w / 2,
            crest,
            w + 0.12,
            0.21,
            depth + 4.2,
            (depth - 4) / 2,
          );
          trim(
            0x6e5d3a,
            l - w / 2,
            height - bottom * sy,
            w,
            0.25,
            depth + 0.08,
            depth / 2,
          );
          for (let i = 1; i <= 16; i++)
            trim(
              0x726039,
              (x + i * 22) * sx,
              (height + crest) / 2,
              0.062,
              crest - height,
              0.08,
              depth,
            );
          rail(0, l - 3.6);
        } else {
          rail(0, l * 0.76 - 12);
          rail(l * 0.76 + 12, l);
        }

        function glazing(
          dx: number,
          dy: number,
          w: number,
          h: number,
          dz: number,
        ) {
          const frame = new T.PlaneGeometry(w, h);
          const uv = frame.getAttribute("uv");
          for (let i = 0; i < uv.count; i++)
            uv.setXY(i, (uv.getX(i) * w) / 7.9, (uv.getY(i) * h) / 10.2);
          const p = point(dx, dz);
          const pane = new T.Mesh(frame, glassFinish);
          pane.rotation.y = az;
          pane.position.set(p[0], dy, p[1]);
          g.add(pane);
        }
        // Recessed doors, glazed classroom corner and the projecting navy fascia.
        if (name === "main") {
          const x = l * 0.76;
          trim(navy, x, 13, 24, 2.5, 7, 3);
          trim(ivory, x, 14.45, 24.3, 0.35, 7.5, 3);
          trim(glass, x, 6, 18, 11, 1.4, 0.25);
          glazing(x, 6.6, 17.3, 9.5, 0.987);
          for (const i of [-10, 10]) trim(ivory, x + i, 6, 1, 12, 1, 5.4);
          for (let i = -3; i <= 3; i++)
            trim(0xc7cecc, x + i * 2.8, 6, 0.12, 10, 0.26, 1.03);
          for (let i = 0; i < 3; i++)
            trim(0xd4cabe, x, 1 - 0.38 * i, 22, 0.72, 3, 2 + 2.1 * i);
          for (const y of [2.4, 8.3, 11.4])
            trim(0xacc3c3, x, y, 18, 0.18, 0.21, 1.02);
          for (const d of [-1, 1])
            trim(0xb3c5c1, x + d * 0.41, 5.6, 0.13, 1.91, 0.14, 1.38);
        }
      }
      if (name === "east" && s === 1) {
        // The sign fascia turns the corner for a short distance only.
        const y = height * (1 - nameplate.bottom / 512);
        trim(
          0x927c4c,
          4.3,
          (nameplate.top + y) / 2,
          8.6,
          nameplate.top - y,
          1.45,
          0.05,
        );
        trim(0x665a3d, 4.3, nameplate.top, 8.6, 0.19, 1.57, 0.05);
      }
      if (gym && s === 1) {
        cap(
          [point(0.39 * l, 0.85), point(0.5 * l, 0.85), point(0.61 * l, 0.85)],
          [31.6, 37.7, 31.6],
          0xc67752,
        );
        for (const sign of [-1, 1])
          box(
            ivory,
            point(l * (0.5 + sign * 0.055), 1),
            34.69,
            13,
            0.8,
            1.34,
            az,
            -sign * 0.49,
          );
        const p = point(0.5 * l, 1.12);
        for (const [radius, color] of [
          [1.71, ivory],
          [1.4, glass],
        ]) {
          const disc = new T.Mesh(
            new T.CircleGeometry(radius, 20),
            new T.MeshLambertMaterial({ color }),
          );
          disc.position.set(p[0] + (radius < 1.5 ? 0.22 : 0.11), 34.1, p[1]);
          disc.rotation.y = az;
          g.add(disc);
        }
      }
    }
    if (gym) {
      const ridgeA = mid(nw, ne),
        ridgeB = mid(sw, se);
      cap([nw, ridgeA, ridgeB, sw], [32, 38, 38, 32], 0x5295be);
      cap([ridgeA, ne, se, ridgeB], [38, 32, 32, 38], 0x6caad1);
      cap([nw, ne, ridgeA], [32, 32, 38], 0xb87550);
      cap([sw, ridgeB, se], [32, 38, 32], 0xb87550);
      line(0xc1d1d9, ridgeA, ridgeB, 38, 0.74, 1.24);
      for (const [a, b] of [
        [nw, sw],
        [ne, se],
      ]) {
        for (let k = 0; k < 12; k++)
          line(
            k === 0 ? 0x336f99 : 0x88b7d3,
            mix(a, ridgeA, k / 12),
            mix(b, ridgeB, k / 12),
            32 + k / 2,
            0.24,
            0.28,
          );
      }
    } else {
      cap(
        points,
        [height, height, height, height],
        academic ? 0x828893 : 0xd5d6c9,
      );
      if (!academic) {
        const count = Math.round(len(nw, ne) / 4);
        for (let i = 1; i < count; i++)
          line(
            0xb6b7a9,
            mix(nw, ne, i / count),
            mix(sw, se, i / count),
            height + 0.048,
            0.1,
            0.21,
          );
      }
      if (academic) {
        // Separate photovoltaic arrays follow the two roof angles.
        const az = yaw(sw, se),
          columns = name === "main" ? 14 : 18;
        const roofPoint = (u: number, v: number) =>
          mix(mix(nw, sw, v), mix(ne, se, v), u);
        for (const frac of [0.28, 0.51, 0.74]) {
          const a = roofPoint(0.072, frac),
            b = roofPoint(0.928, frac);
          const w = len(a, b) / columns;
          line(0x536571, a, b, height + 0.82, 0.41, 9.15);
          for (let i = 0; i < columns; i++) {
            const p = mix(a, b, (i + 0.5) / columns);
            box(
              i % 5 === 0 ? 0x273c51 : 0x203749,
              p,
              height + 1.12,
              w - 0.25,
              0.25,
              8.74,
              az,
            );
            box(0x53687c, p, height + 1.27, w - 0.26, 0.074, 0.14, az);
          }
        }
        for (let i = 0; i < 3; i++) {
          const p = roofPoint(0.18 + 0.073 * i, 0.087);
          box(0xb2b6ba, p, height + 1.55, 5.34, 3.1, 4.3, az);
          box(0x455562, p, height + 3.15, 4.24, 0.12, 3.64, az);
        }
        line(
          0xafb4b8,
          roofPoint(0, 0.951),
          roofPoint(1, 0.951),
          height + 0.55,
          0.35,
          0.75,
        );
      } else if (rear) {
        box(0xd3cfc6, world(-33, -76), 17, 27.6, 34, 24);
        box(0xe9e5d9, world(-33, -76), 34.2, 28.4, 0.64, 24.8);
        for (let i = 0; i < 4; i++) {
          const p = world(-57 + 3.9 * i, -68);
          box(0x899a9d, p, 31.85, 6.3, 1.7, 5.2);
          box(0x576770, p, 32.8, 5.1, 0.3, 4.5);
        }
      } else if (west) {
        const center = world(-49, -17);
        for (const [y, h, radius, col] of [
          [13, 26, 14.5, 0xdbd2b0],
          [8, 6, 14.7, glass],
          [20, 6, 14.7, glass],
          [26, 1.2, 15.6, ivory],
          [27, 1, 13, 0xb5c4c5],
        ]) {
          const cylinder = new T.Mesh(
            new T.CylinderGeometry(radius, radius, h, 28),
            new T.MeshLambertMaterial({ color: col }),
          );
          cylinder.position.set(center[0], y, center[1]);
          g.add(cylinder);
        }
        for (let j = 0; j < 24; j++) {
          const v = (j * Math.PI) / 12;
          box(
            ivory,
            [center[0] + Math.sin(v) * 14.6, center[1] + Math.cos(v) * 14.6],
            13,
            0.45,
            25,
            0.63,
            v,
          );
        }
      }
    }
    finish();
  }
  const { box, line, finish } = structure(T, campus, "link");
  const covered = (route: P[], height: number, width: number) => {
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1],
        b = route[i],
        n = Math.ceil(len(a, b) / 11);
      line(0x9d9d93, a, b, height - 0.6, 1, width + 0.6);
      line(0xebe7dc, a, b, height, 0.35, width + 0.6);
      for (let j = 0; j <= n; j++) {
        const at = mix(a, b, j / n);
        box(ivory, at, height - 0.08, width, 0.6, width, yaw(a, b));
        box(0x928e86, at, height / 2, 0.65, height, 0.65);
      }
    }
  };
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
  finish();
}
