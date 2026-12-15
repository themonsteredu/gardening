import type { BufferGeometry, Group, Matrix4, Texture } from "three";
import { gardenBeds } from "./garden-orbit";
type Three = typeof import("three");
type Box = readonly [number, number, number, number];
const sand = [
  [-5, -225],
  [386, -228],
  [391, -191],
  [292, -187],
  [316, -36],
  [6, -34],
];
const blocks: Box[] = [
  [0, 0, 359, 40],
  [115, 89, 305, 128],
  [305, -181, 377, -77],
];

// The same plan coordinates as the school locator, before its north-up rotation.
// All textures are built locally. A fixed seed keeps the planting identical on every visit.
export function createGardenCampus(T: Three): Group {
  const campus = new T.Group();
  campus.name = "봉선중학교 · 수업용 모형";
  let seed = 317;
  const random = () =>
    ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
  const greenery: number[][] = [];
  for (let i = 0; i < 22; i++) {
    if (i !== 6 && i !== 7 && i !== 13)
      greenery.push([-9 + i * 18.4, -230 + random() * 4, 15 + random() * 11]);
  }
  for (let i = 0; i < 18; i++) {
    if (i < 2 || i > 9)
      greenery.push([-15 + random() * 4, -209 + i * 18, 14 + random() * 14]);
    if (i < 9)
      greenery.push([387 + random() * 3, -203 + i * 15, 16 + random() * 9]);
  }
  for (let i = 0; i < 6; i++) {
    greenery.push([368 + random() * 4, 10 + i * 19, 17 + random() * 10]);
    greenery.push([7 + i * 19, 125 + random() * 3, 14 + random() * 8]);
  }
  greenery.push(
    [6, -20, 18],
    [355, -20, 20],
    [324, 53, 16],
    [347, 70, 23],
    [321, 121, 21],
    [345, 124, 17],
    [288, -168, 15],
    [284, -147, 18],
    [290, -125, 16],
    [294, -105, 19],
  );

  function texture(
    width: number,
    height: number,
    paint: (c: CanvasRenderingContext2D) => void,
  ): Texture | null {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const c = canvas.getContext("2d");
    if (!c) return null;
    paint(c);
    const result = new T.CanvasTexture(canvas);
    result.colorSpace = T.SRGBColorSpace;
    result.anisotropy = 4;
    return result;
  }
  // Ground texture includes joints, wear and soft contact shade for devices without shadow maps.
  const paving = texture(1696, 1504, (c) => {
    c.scale(4, 4);
    c.translate(25, 238);
    c.fillStyle = "#dedbd1";
    c.fillRect(-25, -238, 424, 376);
    c.lineWidth = 0.18;
    c.strokeStyle = "#c7c4bb";
    c.beginPath();
    for (let x = -23; x < 399; x += 5) {
      c.moveTo(x, -238);
      c.lineTo(x, 138);
    }
    for (let z = -236; z < 138; z += 5) {
      c.moveTo(-25, z);
      c.lineTo(399, z);
    }
    c.stroke();
    const field = c.createLinearGradient(0, -233, 120, -40);
    field.addColorStop(0, "#dcc59f");
    field.addColorStop(0.6, "#eddaba");
    field.addColorStop(1, "#e7ceb1");
    c.fillStyle = field;
    c.beginPath();
    for (const [x, z] of sand) c.lineTo(x, z);
    c.closePath();
    c.fill();
    const road = (width: number, color: string) => {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.beginPath();
      c.moveTo(12, -19);
      c.lineTo(374, -19);
      c.moveTo(183, 32);
      c.lineTo(183, 95);
      c.moveTo(34, 83);
      c.lineTo(358, 83);
      c.lineTo(358, -23);
      c.moveTo(105, 47);
      c.lineTo(105, 133);
      c.moveTo(290, -184);
      c.lineTo(302, -44);
      c.stroke();
    };
    road(12, "#a8aa9d");
    road(10, "#ebe6db");
    for (const [x, z, h] of greenery) {
      c.fillStyle = "#b4bd88";
      c.beginPath();
      c.arc(x, z, Math.min(h * 0.38, 9), 0, 2 * Math.PI);
      c.fill();
    }
    for (const [x, z, u, v] of gardenBeds) {
      c.fillStyle = "#735c43";
      c.fillRect(x, z, u - x, v - z);
      c.fillStyle = "#a78968";
      c.fillRect(x + 1, z + 1, u - x - 2, v - z - 2);
    }
    for (let i = 0; i < 47000; i++) {
      c.fillStyle = i % 2 ? "rgba(255,255,248,.17)" : "rgba(111,78,53,.095)";
      c.fillRect(
        random() * 424 - 25,
        random() * 376 - 238,
        0.3 + random() * 1.5,
        0.25 + random() * 1.1,
      );
    }
    c.fillStyle = "rgba(46,53,48,.24)";
    c.shadowColor = "#3a392d78";
    c.shadowBlur = 19;
    for (const [x, z, u, v] of [
      ...blocks,
      [20, -36, 328, -17],
      [174, 40, 192, 89],
    ]) {
      c.beginPath();
      c.moveTo(x, z);
      c.lineTo(u, z);
      c.lineTo(u + 11, z + 9);
      c.lineTo(u + 11, v + 9);
      c.lineTo(x + 11, v + 9);
      c.lineTo(x, v);
      c.closePath();
      c.fill();
    }
    c.shadowBlur = 0;
    for (const [x, z, h] of greenery) {
      const shade = c.createRadialGradient(
        x + 3,
        z + 3,
        2,
        x + 3,
        z + 3,
        h * 0.65,
      );
      shade.addColorStop(0, "#2c361fad");
      shade.addColorStop(0.65, "#3a462954");
      shade.addColorStop(1, "#39442700");
      c.fillStyle = shade;
      c.fillRect(x - h * 0.65 + 3, z - h * 0.65 + 3, h * 1.3, h * 1.3);
    }
  });
  const shape = new T.Shape();
  shape.moveTo(-25, -117);
  shape.lineTo(-24, 222);
  shape.quadraticCurveTo(-24, 235, -10, 235);
  shape.lineTo(378, 238);
  shape.quadraticCurveTo(398, 238, 398, 218);
  shape.lineTo(395, 80);
  shape.lineTo(383, -5);
  shape.lineTo(379, -119);
  shape.quadraticCurveTo(379, -138, 355, -138);
  shape.lineTo(-10, -137);
  shape.quadraticCurveTo(-25, -137, -25, -117);
  shape.closePath();
  const base = new T.ExtrudeGeometry(shape, {
    depth: 4,
    steps: 1,
    curveSegments: 6,
    bevelEnabled: false,
  });
  base.rotateX(-Math.PI / 2);
  base.translate(0, -4, 0);
  const uv = base.attributes.uv,
    pos = base.attributes.position;
  for (let i = 0; i < pos.count; i++)
    uv.setXY(i, (pos.getX(i) + 25) / 424, (138 - pos.getZ(i)) / 376);
  const slab = new T.Mesh(base, [
    new T.MeshLambertMaterial({
      map: paving,
      color: paving ? 0xffffff : 0xdaceb0,
    }),
    new T.MeshLambertMaterial({ color: 0xbaad98 }),
  ]);
  slab.receiveShadow = true;
  campus.add(slab);
  type Part = [Matrix4, number];
  const pieces: Part[] = [],
    leaves: Part[] = [];
  const part = new T.Object3D();
  function box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    pitch = 0,
    roll = 0,
    parts = pieces,
  ) {
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    part.rotation.set(pitch, 0, roll);
    part.updateMatrix();
    parts.push([part.matrix.clone(), color]);
  }
  function batch(geo: BufferGeometry, parts: Part[]) {
    const mesh = new T.InstancedMesh(
      geo,
      new T.MeshLambertMaterial(),
      parts.length,
    );
    const tint = new T.Color();
    parts.forEach(([m, color], i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, tint.setHex(color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    campus.add(mesh);
  }
  for (const [x, z, u, v] of gardenBeds) {
    for (const xx of [x - 0.42, u + 0.42])
      box(0xd5cbb0, xx, 0.2, (v + z) / 2, 0.84, 0.4, v - z + 1.68);
    for (const zz of [z - 0.42, v + 0.42])
      box(0xe4dabe, (u + x) / 2, 0.2, zz, u - x, 0.4, 0.84);
  }
  const ivory = 0xeae0cf,
    stone = 0xd5c8af,
    sill = 0xd9d9cb,
    green = 0x467a68,
    dark = 0x344b48;
  function block(b: Box, floors: number, n: number, gym = false) {
    const [x, z, u, v] = b;
    const w = u - x,
      d = v - z,
      cx = (x + u) * 0.5,
      cz = (z + v) * 0.5,
      H = floors * 12 + 2;
    const brick = gym ? 0xaf7761 : 0x995e4a;
    box(brick, cx, H / 2, cz, w, H, d);
    box(stone, cx, 1, cz, w + 1.2, 2, d + 1.2);
    box(ivory, cx, H - 0.1, cz, w + 1.8, 2.7, d + 1.8);
    // Alternating recessed frames and panes with a shared masonry grid on all elevations.
    for (const end of [false, true])
      for (const sign of [-1, 1]) {
        const len = end ? d : w;
        const bays = end ? (gym ? 7 : 3) : n;
        const width = (len - 6) / bays;
        function panel(
          color: number,
          a: number,
          y: number,
          depth: number,
          l: number,
          h: number,
          t: number,
        ) {
          const f = (end ? cx : cz) + sign * ((end ? w : d) * 0.5 + depth);
          if (end) box(color, f, y, z + a, t, h, l);
          else box(color, x + a, y, f, l, h, t);
        }
        for (let col = 0; col <= bays; col++) {
          const a = 3 + width * col;
          if (col % 4 === 0 || col === bays)
            panel(stone, a, H * 0.5, 0.24, 2, H - 0.4, 0.7);
          if (col === bays) break;
          for (let k = 0; k < floors; k++) {
            const center = a + width / 2,
              y = 7.3 + k * 12;
            if ((gym && k === 1) || (end && !gym && col === 1)) continue;
            const door = k === 0 && col === Math.floor(bays / 2);
            const glass = door
              ? dark
              : [0x557476, 0x669194, 0x445e60, 0x7a9998, 0x618183][
                  Math.floor(random() * 5)
                ];
            const win = width * (gym ? 0.64 : 0.79);
            panel(
              sill,
              center,
              door ? 5.1 : y,
              0.16,
              win,
              door ? 9.8 : 7.5,
              0.52,
            );
            panel(
              glass,
              center,
              door ? 5.1 : y,
              0.51,
              win - 0.72,
              door ? 9.1 : 6.7,
              0.26,
            );
            panel(
              sill,
              center,
              door ? 5.1 : y,
              0.71,
              0.26,
              door ? 9.5 : 7,
              0.25,
            );
            panel(sill, center, y + 1.4, 0.71, win, 0.28, 0.25);
            panel(0xb4a88d, center, y + 3.83, 0.65, win + 0.62, 0.42, 1.62);
          }
        }
      }
    if (gym) {
      for (let j = 0; j < 10; j++) {
        const step = (j - 4.5) / 5;
        box(
          j % 2 ? 0x668f7e : 0x6e9a84,
          cx,
          H + 2 + (1 - step * step) * 6,
          cz + (step * d) / 2,
          w + 3,
          1.4,
          d / 10 + 1.1,
          step * 0.23,
        );
      }
      return;
    }
    // Roof coping, stairs, vents, long service ducts and galvanized plant boxes.
    box(green, cx, H + 1.15, cz, w - 0.7, 0.92, d - 1);
    box(0x80a497, cx, H + 1.58, cz, w - 3, 0.48, d - 3);
    for (const sign of [-1, 1]) {
      box(0x29604f, cx, H + 2.2, cz + sign * (d / 2 - 1), w, 1.6, 1.4);
      box(0x346b5a, cx + sign * (w / 2 - 0.6), H + 2.2, cz, 1.4, 1.6, d - 1);
    }
    box(0xc7d0bd, cx, H + 2, cz + 7, w - 18, 0.72, 0.68);
    for (let i = 0; i < 3; i++) {
      const a = x + (w * (i + 1)) / 4;
      if (i === 1) {
        box(stone, a, H + 4, cz, 30, 5, 14);
        box(green, a, H + 6.7, cz, 32, 0.74, 16);
      } else {
        for (let j = 0; j < 4; j++) {
          const X = a + j * 5 - 7;
          box(0xb6c4b5, X, H + 3, cz + 4, 4.2, 2.7, 6);
          box(0x566862, X, H + 4.44, cz + 4, 3.18, 0.26, 4.3);
        }
      }
    }
  }
  block(blocks[0], 3, 26);
  block(blocks[1], 4, 14);
  block(blocks[2], 3, 5, true);
  // Rear glazed link across the courtyard.
  box(stone, 183, 19, 64.5, 14, 11, 50);
  for (const a of [175.8, 190.2]) {
    box(0x739190, a, 19.6, 64.5, 0.6, 6.3, 50);
    for (let i = 0; i < 12; i++)
      box(ivory, a, 19.6, 42 + i * 4, 0.95, 6.6, 0.44);
    box(stone, a, 7, 65, 1.7, 14, 2);
  }
  box(green, 183, 25, 64.5, 16, 1.2, 50);
  // Steps and striped canopy facing the sand, with a taller central landing.
  for (const [a, b] of [
    [20, 159],
    [190, 328],
    [159, 190],
  ]) {
    const h = a === 159 ? 18 : 14;
    for (let i = 0; i < 6; i++)
      box(
        i % 2 ? 0x938671 : 0xa0937e,
        (a + b) / 2,
        2.85 - i * 0.48,
        -19 - i * 3,
        b - a,
        0.96,
        3.2,
      );
    const stripes = Math.round((b - a) / 4),
      dw = (b - a) / stripes;
    for (let i = 0; i < stripes; i++) {
      const x = a + (i + 0.5) * dw;
      if (i % 3 === 0)
        for (const z of [-35, -19])
          box(0x887458, x, (h - 1) / 2, z, 0.47, h - 1, 0.47);
      for (const side of [-1, 1])
        box(
          i % 2 ? 0x6aaa81 : 0xf6edcd,
          x,
          h,
          -26.5 + side * 4.8,
          dw + 0.04,
          0.75,
          10.2,
          side * 0.21,
        );
    }
    box(ivory, (a + b) / 2, h - 1.2, -36, b - a, 0.74, 0.72);
  }
  const sign = texture(512, 56, (c) => {
    c.fillStyle = "#ebdec7";
    c.fillRect(0, 0, 512, 56);
    c.fillStyle = "#203958";
    c.font = "bold 42px sans-serif";
    c.textAlign = "center";
    c.fillText("봉 선 중 학 교", 256, 45);
  });
  if (sign) {
    const board = new T.Mesh(
      new T.PlaneGeometry(48, 5.25),
      new T.MeshLambertMaterial({ map: sign }),
    );
    board.position.set(179.5, 38, -1.12);
    board.rotation.y = Math.PI;
    campus.add(board);
  }
  for (const [x, z, h] of greenery) {
    box(0x735e42, x, h * 0.35, z, 1.45, h * 0.7, 1.45);
    const tint = [0x567c45, 0x799b5a, 0x638953, 0x496f48, 0x87a660][
      Math.floor(random() * 5)
    ];
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4,
        r = j < 7 ? 0.205 * h : 0;
      const radius = h * (0.215 + random() * 0.07);
      box(
        tint,
        x + r * Math.cos(a),
        h * (j < 7 ? 0.54 + 0.16 * random() : 0.824),
        z + r * Math.sin(a),
        radius,
        radius * 1.14,
        radius,
        a,
        a * 0.4,
        leaves,
      );
    }
  }
  batch(new T.BoxGeometry(), pieces);
  batch(new T.IcosahedronGeometry(1, 1), leaves);
  return campus;
}
