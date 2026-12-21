import {
  campusBorder,
  contour,
  field,
  fieldPoint,
  fieldAngle,
  footprints,
  plots,
  treeFoot,
  world,
  type XZ,
} from "./boseong-layout";

type Photos = ReadonlyMap<string, HTMLImageElement>;

function surface(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext("2d")!;
}

// Mirror an uninterrupted patch of the earth in the rock garden. The seam
// remains out of sight even at the closest planting zoom.
const soils = new WeakMap<Photos, HTMLCanvasElement>();
export function boseongSoil(photos: Photos) {
  const hit = soils.get(photos);
  if (hit) return hit;
  const c = surface(512, 512);
  const img = photos.get("f") ?? photos.get("c");
  c.fillStyle = "#97694a";
  c.fillRect(0, 0, 512, 512);
  if (img?.naturalWidth) {
    const w = img.naturalWidth,
      h = img.naturalHeight;
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        c.setTransform(u, 0, 0, v, 256, 256);
        c.drawImage(
          img,
          w * 0.25,
          h * 0.54,
          w * 0.45,
          h * 0.38,
          0,
          0,
          256,
          256,
        );
      }
  }
  soils.set(photos, c.canvas);
  return c.canvas;
}

// A single painted surface drives the canvas map and the ground-level view.
// Ten pixels per scene unit give a lane stripe two texels before mipmapping.
export const trackWidth = 192,
  trackDepth = 128;
const tracks = new WeakMap<Photos, HTMLCanvasElement>();
export function boseongTrack(photos: Photos) {
  const previous = tracks.get(photos);
  if (previous) return previous;
  const c = surface(trackWidth * 10, trackDepth * 10);
  c.scale(10, 10);
  c.translate(trackWidth / 2, trackDepth / 2);
  const bounds = [
    -trackWidth / 2,
    -trackDepth / 2,
    trackWidth,
    trackDepth,
  ] as const;
  function lap(r: number) {
    c.beginPath();
    c.roundRect(-32 - r, -r, 64 + 2 * r, 2 * r, r);
  }
  function grain(id: string, span: number, opacity: number, rotation: number) {
    const source = photos.get(id);
    if (!source?.naturalWidth) return;
    const pattern = c.createPattern(source, "repeat");
    if (!pattern) return;
    pattern.setTransform(
      new DOMMatrix().rotate(rotation).scale(span / source.naturalWidth),
    );
    c.save();
    c.globalAlpha = opacity;
    c.fillStyle = pattern;
    c.fillRect(...bounds);
    c.restore();
  }

  c.fillStyle = "#418cc8";
  c.fillRect(...bounds);
  lap(49.1);
  c.fillStyle = "#a43f3e";
  c.fill();
  // Slightly burnished lane centres follow both bends without a seam.
  c.strokeStyle = "rgba(239,174,146,0.09)";
  c.lineWidth = 1.85;
  for (let i = 0; i < 4; i++) {
    lap(37.9 + i * 3.2);
    c.stroke();
  }
  lap(36.3);
  c.fillStyle = "#e2c397";
  c.fill();
  c.save();
  c.clip();
  grain("sand", 82, 0.46, -13);
  grain("sand", 43, 0.19, 76);
  c.restore();

  c.strokeStyle = "#f6f0e2";
  c.lineWidth = 0.2;
  for (let i = 0; i <= 4; i++) {
    lap(36.3 + i * 3.2);
    c.stroke();
  }
  for (const x of [-26, 26]) {
    for (const sign of [-1, 1]) {
      c.beginPath();
      c.moveTo(x, sign * 36.3);
      c.lineTo(x, sign * 49.1);
      c.stroke();
    }
  }
  // Vary the brightness of the rubber and the paint together. The two
  // scales keep the fine grain from repeating across a whole lane.
  c.globalCompositeOperation = "overlay";
  grain("concrete", 73, 0.39, 11);
  grain("concrete", 27, 0.28, -32);
  tracks.set(photos, c.canvas);
  return c.canvas;
}

// The mature tree at the junction of the wings is visible in both aerials.
// Further planting and colours suggest the existing green strips, not a tree census.
export const boseongTrees: [number, number, number][] = [
  [...treeFoot, 42],
  ...(
    [
      [-4, -23, 4],
      [16, -24, 4.3],
      [19, -24, 3.6],
      [47, -25, 1.6],
      [53, -24.8, 1.7],
      [73.9, -8.3, 15.1],
      [76, -2.1, 3.6],
      [-40, -23, 5],
      [-40, -44, 6],
      [-35, -48, 6],
      [-40, -52, 5],
      [-46, -53, 6],
      [-56, -57, 5],
      [4, -52, 4],
      [7, -56, 5],
      [16, -55, 5],
      [33, -53, 4],
      [43, -51, 4],
      [56, -49, 4],
      [62.7, -32.9, 9.3],
      [64.1, -36.5, 7.2],
      [67.5, -45, 6.3],
      [71, -43, 5],
      [79.5, -36, 10.4],
      [79.3, -29.7, 8.9],
      [78.7, -23.1, 11.2],
      [78.7, -17.1, 9.1],
      [77.8, -12.5, 8.6],
      [71, -37, 5],
      [71, -29, 4],
      [-40, -5, 6],
      [-38, 2, 5],
      [-36, 5, 4],
      [-32, -6, 4],
      [-31, -11, 4],
      [-19, 20, 4],
      [-65, -59, 7],
      [-73, -63, 9],
      [-76, -55, 8],
      [-72, -42, 8],
      [-70, -34, 8],
      [-66, -24, 8],
      [-59, -12, 7],
      [-54, -5, 7],
      [-47, 4, 6],
      [-45, 15, 4],
      [-30, 27, 7],
      [-22, 32, 5],
      [-18, 39, 5],
      [-12, 45, 4],
      [-63, -75, 8],
      [-55, -79, 10],
      [-45, -81, 6],
      [-23, -81, 6],
      [0, -79, 5],
      [9, 23, 3],
      [17, 27, 3.5],
      [49, 22, 3.7],
      [56, 21, 4],
      [61, 19, 4],
      [75, 22, 5],
      [10, 47, 5],
      [25, 59, 5],
      [32, 61, 5],
      [42, 51, 4],
      [84, 19, 4],
      [91, 28, 5],
      [-86, -48, 6],
      [-89, -32, 7],
      [-95, -21, 6],
      [-83, 0, 6],
      [-77, 8, 5],
      [-56, 21, 6],
      [-93, -61, 6],
      [-87, -56, 5],
      [-99, -22, 5],
      [-96, -4, 4],
      [-80, 8, 5],
      [-61, -76, 4],
      [-53, -84, 6],
      [-42, -85, 7],
      [-33, -86, 6],
      [-28, -83, 5],
      [13, -68, 6],
      [20, -68, 4],
      [29, -67, 5],
      [33, -68, 6],
      [43, -65, 5],
      [57, -64, 5],
      [68, -62, 5],
      [82, -62, 5],
      [115, -19, 6],
      [118, -14, 6],
      [119, -4, 4],
      [120, 6, 4],
      [124, 13, 5],
      [128, 14, 7],
      [137, 10, 6],
      [157, -14, 5],
      [158, -4, 8],
      [150, 18, 6],
      [78, 36, 4],
      [60, 61, 5],
      [67, 56, 6],
      [39, 85, 5],
      [34, 91, 5],
      [-75, 32, 5],
      [-69, 36, 5],
      [-58, 40, 5],
      [-51, 44, 5],
    ] as [number, number, number][]
  ).map(([x, z, h]): [number, number, number] => [...world(x, z), 3 * h]),
];
// Service drive and nearby streets follow OSM ways 536849483, 137171243,
// 925542594, 536849491 and 137171307. Keep the shared 2D plan in the same frame.
export const approach = contour(
  [93.8, 55],
  [95, 48],
  [92, 40.5],
  [68.4, 27.4],
  [67, 23],
  [59, 19.5],
  [14, 27.2],
  [2.8, 17.8],
  [-5, -25.3],
  [-30.5, -20.9],
  [-36.6, -37.7],
  [-38.4, -58.9],
);
export const street = contour(
  [-115, -14],
  [-110, -12],
  [-97, 10],
  [-89, 18.6],
  [-34, 44.8],
  [-26, 48.7],
  [-18, 54.6],
  [5.5, 79],
  [25, 99],
);
export const publicWay = contour(
  [-62, 196],
  [-46, 159],
  [-8, 141],
  [25, 99],
  [65, 49],
  [70, 44],
  [77, 46],
  [94, 55],
  [138, 79],
  [203, 113],
);
const yards = new WeakMap<Photos, HTMLCanvasElement>();
export function boseongGround(photos: Photos) {
  const previous = yards.get(photos);
  if (previous) return previous;
  const c = surface(3000, 3000);
  c.scale(2.5, 2.5);
  c.translate(300, 300);
  function path(points: XZ[], closed = false) {
    c.beginPath();
    for (const [i, [x, z]] of points.entries()) {
      if (i) c.lineTo(x, z);
      else c.moveTo(x, z);
    }
    if (closed) c.closePath();
  }
  function shape(points: XZ[], color: string, edge?: string, width = 1) {
    path(points, true);
    c.fillStyle = color;
    c.fill();
    if (edge) {
      c.lineWidth = width;
      c.strokeStyle = edge;
      c.stroke();
    }
  }
  function stroke(points: XZ[], color: string, width: number) {
    path(points);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function pattern(id: string, span: number) {
    const source = id === "soil" ? boseongSoil(photos) : photos.get(id);
    if (!source?.width) return;
    const tile = c.createPattern(source, "repeat");
    tile?.setTransform(
      new DOMMatrix().scale(span / source.width, span / source.height),
    );
    return tile;
  }
  const concrete = pattern("concrete", 50),
    paving = pattern("paving", 14);
  function cover(tex: CanvasPattern | null | undefined, opacity: number) {
    if (!tex) return;
    c.save();
    c.globalAlpha = opacity;
    c.fillStyle = tex;
    c.fillRect(-300, -300, 1200, 1200);
    c.restore();
  }
  c.fillStyle = "#b3b5aa";
  c.fillRect(-300, -300, 1200, 1200);
  cover(concrete, 0.23);
  c.lineJoin = "round";
  c.lineCap = "round";
  const road = (p: XZ[], size: number) => {
    stroke(p, "#e2d6bd", size + 6);
    stroke(p, "#787a74", size);
    c.setLineDash([6, 5]);
    stroke(p, "#e7c981", 0.48);
    c.setLineDash([]);
  };
  // West park and its walk, and the green courtyard east of the office.
  shape(
    contour(
      [-98, -67],
      [-78, -71],
      [-69, -4],
      [-23, 45],
      [-84, 17],
      [-97, 7],
      [-109, -16],
    ),
    "#879360",
    "#cec9b8",
    2.7,
  );
  stroke(
    contour([-93, -58], [-102, -20], [-89, 5], [-56, 22], [-38, 32]),
    "#d3c6a4",
    4,
  );
  shape(
    contour([112, -27], [166, -27], [165, 36], [110, 31]),
    "#909c6e",
    "#d6d1c3",
    4,
  );
  stroke(contour([106, 25], [134, 23], [145, 11], [144, -31]), "#d6d2bd", 12);
  shape(
    contour([-81, 73], [-43, 93], [-68, 143], [-143, 108], [-127, 62]),
    "#839b74",
    "#b9b7a2",
    5,
  );
  road(street, 15);
  road(publicWay, 16);
  road(
    contour(
      [-155, 127],
      [-115, -14],
      [-102, -72],
      [-86, -73],
      [-75, -78],
      [-52, -98],
      [23, -124],
      [162, -175],
    ),
    15,
  );
  road(contour([-197, 31], [-165, -70], [-102, -72]), 12);
  road(
    contour(
      [23, -124],
      [27, -98],
      [32, -95],
      [48, -95],
      [68, -99],
      [74, -97],
      [100, -71],
      [141, -69],
      [175, -61],
    ),
    11,
  );
  road(
    contour(
      [-38, 155],
      [-40, 146],
      [-13, 101],
      [-7, 86],
      [-13, 70],
      [-24, 61],
      [-81, 41],
    ),
    9,
  );
  // Blend the neighbourhood into the distant neutral backdrop.
  const fade = c.createRadialGradient(300, 300, 346, 300, 300, 598);
  fade.addColorStop(0, "#c2c5b900");
  fade.addColorStop(1, "#c2c5b9");
  c.fillStyle = fade;
  c.fillRect(-300, -300, 1200, 1200);
  // The northern edge steps down towards the county offices.
  shape(campusBorder, "#94a363", "#eee3ce", 3.6);
  c.save();
  path(campusBorder, true);
  c.clip();
  cover(concrete, 0.26);
  shape(
    contour(
      [-79, -51],
      [-56, -83],
      [6, -82],
      [9, -65],
      [82, -56],
      [78, 23],
      [50, 46],
      [18, 38],
      [-27, -14],
      [-48, -14],
    ),
    "#cec7b5",
  );
  cover(paving, 0.23);
  shape(
    contour(
      [-60, -61],
      [-9, -61],
      [-3, -50],
      [-32, -44],
      [-40, -22],
      [-49, -36],
    ),
    "#94a96a",
    "#e8ddca",
    1.1,
  );
  shape(
    contour([-41, -21], [-29, -17], [-21, 15], [-40, 8], [-47, -4]),
    "#94a166",
    "#cdc5ac",
    2,
  );
  shape(
    contour(
      [4, -59],
      [77, -53],
      [77, -44],
      [69, -24],
      [63, -25],
      [62, -45],
      [12, -49],
    ),
    "#91a168",
  );
  shape(
    contour([63, -17], [78, -18], [78, 19], [66, 14]),
    "#86985e",
    "#dfd7c9",
    1.2,
  );
  // Paths between the kindergarten, covered walks and rear classrooms.
  for (const path of [
    contour([-52, -64], [-57, -45], [-41, -21], [-27, -22]),
    contour([-41, -52], [-22, -53], [1, -59], [8, -45]),
    contour([-7, -51], [8, -55], [27, -52], [54, -49], [69, -47], [67, -28]),
    contour([-39, -41], [-39, -27], [-29, -9], [-30, 1]),
    contour([-68, -53], [-52, -60], [6, -60]),
  ]) {
    stroke(path, "#998e77", 6.7);
    stroke(path, "#e6dac4", 6);
  }
  shape(contour([-20, 25], [76, 11], [80, 32], [30, 87], [-25, 34]), "#a19e93");
  stroke(approach, "#e0d6c0", 17);
  stroke(approach, "#a49e92", 13.5);
  stroke(
    contour([-3, -23], [12, -27], [61, -23], [64, 2], [68, 21]),
    "#e6daca",
    6.4,
  );
  shape(contour([-1, -23], [17, -26], [22, -13], [7, -9], [2, -10]), "#8c9f5f");
  // Southeast parking and the slanted entrance drive.
  const carpark = contour([10, 45], [55, 36], [60, 43], [18, 54]);
  shape(carpark, "#88917e", "#d9d4bf", 1.3);
  for (let i = 0; i < 14; i++) {
    const x = 15 + 2.8 * i,
      z = 44 - (x - 15) * 0.2;
    stroke(contour([x, z], [x + 2, z + 7]), "#eee4d7", 0.34);
  }
  for (let i = 0; i < 7; i++) {
    const a = 68 + i * 0.83;
    stroke(
      contour([a, 24.7 + i * 0.51], [a - 3.6, 30.6 + i * 0.51]),
      "#eee7da",
      1.55,
    );
  }
  // Field-facing details in the October 2025 exterior photo. Dimensions
  // are estimates, while the outer field follows its surveyed footprint.
  const drive = contour(
    [68, 22],
    [67.7, 14],
    [66.9, 4.2],
    [65.8, -6.8],
    [70.6, -13.6],
    [68.8, -25.5],
    [73, -35],
  );
  shape(contour([66, -21], [78, -25], [77, 8], [66, 10]), "#737370");
  stroke(drive, "#aaa99e", 17);
  stroke(drive, "#6a6865", 14);
  stroke(
    contour([65.9, 14], [65, 4.2], [64, -7], [68.4, -13.6], [66.7, -25.5]),
    "#e9b34c",
    0.41,
  );
  stroke(
    contour([69.5, 14], [68.7, 4], [67.5, -6], [72.3, -13], [71.3, -25.5]),
    "#ddae53",
    0.39,
  );
  stroke(contour([64, 15], [62, -1], [60.5, -9]), "#b5ce7b", 1.5);
  stroke(contour([75, -14], [75, -9], [75, -3]), "#aca698", 13);
  shape(
    contour([59.7, -26], [67, -29], [68, -22.8], [59.5, -21.8]),
    "#98896d",
    "#ded6c3",
    1.2,
  );
  c.save();
  path(field, true);
  c.clip();
  c.translate(...fieldPoint(0, 0));
  c.rotate(fieldAngle);
  c.drawImage(
    boseongTrack(photos),
    -trackWidth / 2,
    -trackDepth / 2,
    trackWidth,
    trackDepth,
  );
  c.restore();
  cover(concrete, 0.105);
  // Garden patches are part of bordering greenery. Bare soil only appears on
  // the working plot when its individual editor opens.
  for (const ps of plots) {
    c.save();
    c.lineJoin = "round";
    shape(ps, "#84964f", "#94a364", 5);
    path(ps, true);
    c.clip();
    cover(concrete, 0.33);
    c.restore();
  }
  // Patchy grass is visible around the near edge of a planting bed.
  let seed = 844;
  const noise = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const ps of plots) {
    c.save();
    const xs = ps.map(([x]) => x),
      zs = ps.map(([, z]) => z);
    const x = Math.min(...xs) - 2,
      z = Math.min(...zs) - 2;
    const w = Math.max(...xs) - x + 2,
      h = Math.max(...zs) - z + 2;
    path(ps, true);
    c.clip();
    for (let j = 0; j < 1400; j++) {
      c.fillStyle = noise() > 0.46 ? "#36421426" : "#ece19430";
      c.fillRect(
        x + w * noise(),
        z + h * noise(),
        0.2 + noise() * 0.77,
        0.19 + noise() * 0.57,
      );
    }
    c.restore();
  }
  for (const ps of Object.values(footprints)) {
    c.save();
    c.shadowColor = "#2b211c73";
    c.shadowBlur = 18;
    c.shadowOffsetX = 5;
    c.shadowOffsetY = 6;
    shape(ps, "#a79983", "#b6aa95", 2);
    c.restore();
  }
  for (const [x, z, h] of boseongTrees) {
    const g = c.createRadialGradient(x, z, 0, x, z, h * 0.56);
    g.addColorStop(0, "#202617aa");
    g.addColorStop(1, "#22241200");
    c.fillStyle = g;
    c.fillRect(x - h * 0.6, z - h * 0.6, h * 1.2, h * 1.2);
  }
  c.restore();
  stroke([...campusBorder, campusBorder[0]], "#d2ccba", 1.65);
  stroke(approach.slice(0, 5), "#ddd4bf", 16);
  stroke(approach.slice(0, 5), "#888781", 12);
  yards.set(photos, c.canvas);
  return c.canvas;
}
