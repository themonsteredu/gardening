import type { Group, Matrix4, Texture } from "three";

type Three = typeof import("three");
type XYZ = [number, number, number];
// Photograph pixels clockwise from the top left. The crops omit the site header,
// trees, awnings and all occluders which are modelled independently.
type Quad = [number, number, number, number, number, number, number, number];
type Batch = { xyz: number[]; uv: number[]; tint: number[]; indices: number[] };

// Single windows and brick courses sampled separately at ground level. The
// aerial photo only contains ~30 pixels per window when viewed on its own.
const panes: [string, Quad][] = [
  ["f", [535, 323, 843, 290, 842, 451, 543, 534]],
  ["f", [892, 286, 1052, 269, 1050, 393, 892, 430]],
  ["f", [1091, 266, 1184, 255, 1180, 355, 1086, 384]],
  ["d", [838, 36, 1107, 0, 1098, 310, 836, 280]],
  ["d", [441, 103, 575, 84, 575, 251, 441, 240]],
  ["d", [647, 68, 773, 51, 772, 272, 647, 258]],
  ["a", [534, 111, 757, 122, 757, 231, 538, 231]],
  ["a", [799, 124, 949, 134, 949, 229, 798, 230]],
];
const courses: Quad[] = [
  [14, 137, 409, 153, 410, 259, 14, 279],
  [422, 158, 843, 170, 844, 240, 425, 257],
];
const classrooms: Quad[] = [
  [880, 373, 961, 382, 954, 445, 874, 435],
  [732, 358, 799, 365, 795, 424, 729, 414],
  [803, 367, 859, 373, 853, 431, 798, 423],
];
const court: Quad[] = [
  [496, 325, 848, 289, 848, 505, 500, 630],
  [899, 284, 1061, 269, 1054, 424, 897, 478],
  [1092, 265, 1187, 254, 1181, 394, 1087, 419],
];
const gymBay: Quad = [616, 68, 813, 126, 814, 409, 616, 437];

// Map the rectangular wall grid into an oblique photograph via a homography.
// Subdivision keeps long lintels straight in WebGL, without a diagonal UV kink.
function mapping([a, b, c, d, e, f, g, h]: Quad) {
  const x = a - c + e - g,
    y = b - d + f - h;
  const det = (c - e) * (h - f) - (g - e) * (d - f);
  const p = (x * (h - f) - y * (g - e)) / det,
    q = (y * (c - e) - x * (d - f)) / det;
  return (u: number, v: number) => {
    const t = 1 + p * u + q * v;
    return [
      (a + ((1 + p) * c - a) * u + ((1 + q) * g - a) * v) / t,
      (b + ((1 + p) * d - b) * u + ((1 + q) * h - b) * v) / t,
    ];
  };
}

export function addSchoolBuildings(
  T: Three,
  campus: Group,
  photos: ReadonlyMap<string, HTMLImageElement>,
) {
  const textures = new Map<string, Texture>();
  const pose = new T.Object3D();
  const color = new T.Color();
  const cache = new T.BoxGeometry();
  const plaster = 0xe8dcc5,
    trim = 0xcbbb9d,
    green = 0x145b47,
    iron = 0x526364;
  function structure(name: string) {
    const group = new T.Group();
    group.name = name;
    campus.add(group);
    const pieces: [Matrix4, number][] = [];
    const batches = new Map<string, Batch>();
    function box(
      shade: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      roll = 0,
    ) {
      pose.position.set(x, y, z);
      pose.scale.set(w, h, d);
      pose.rotation.set(0, 0, roll);
      pose.updateMatrix();
      pieces.push([pose.matrix.clone(), shade]);
    }

    function sheet(
      key: string,
      quad: Quad,
      origin: XYZ,
      across: XYZ,
      down: XYZ,
      light = 1,
      foot = 0.85,
    ) {
      const photo = photos.get(key);
      if (!photo?.naturalWidth) return;
      if (!textures.has(key)) {
        const tex = new T.Texture(photo);
        tex.colorSpace = T.SRGBColorSpace;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        textures.set(key, tex);
      }
      const batch = batches.get(key) ?? {
        xyz: [],
        uv: [],
        tint: [],
        indices: [],
      };
      batches.set(key, batch);
      const map = mapping(quad);
      const cols = 6,
        rows = 3;
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= cols; i++) {
          const u = i / cols,
            v = j / rows;
          const [sx, sy] = map(u, v);
          const k = batch.xyz.length / 3;
          for (let n = 0; n < 3; n++)
            batch.xyz.push(origin[n] + across[n] * u + down[n] * v);
          batch.uv.push(sx / photo.naturalWidth, 1 - sy / photo.naturalHeight);
          const ao =
            light *
            (i === 0 || i === cols ? 0.88 : 1) *
            (j === 0 ? 0.84 : j === rows ? foot : 1);
          batch.tint.push(ao, ao, ao);
          if (i < cols && j < rows)
            batch.indices.push(
              k,
              k + cols + 1,
              k + 1,
              k + 1,
              k + cols + 1,
              k + cols + 2,
            );
        }
    }
    function finish() {
      const mesh = new T.InstancedMesh(
        cache,
        new T.MeshLambertMaterial(),
        pieces.length,
      );
      pieces.forEach(([mat, shade], i) => {
        mesh.setMatrixAt(i, mat);
        mesh.setColorAt(i, color.setHex(shade));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      for (const [key, b] of batches) {
        const geometry = new T.BufferGeometry();
        geometry.setAttribute(
          "position",
          new T.Float32BufferAttribute(b.xyz, 3),
        );
        geometry.setAttribute("uv", new T.Float32BufferAttribute(b.uv, 2));
        geometry.setAttribute("color", new T.Float32BufferAttribute(b.tint, 3));
        geometry.setIndex(b.indices);
        group.add(
          new T.Mesh(
            geometry,
            new T.MeshBasicMaterial({
              map: textures.get(key),
              side: T.DoubleSide,
              vertexColors: true,
            }),
          ),
        );
      }
    }
    return { group, box, sheet, finish };
  }
  function wing(main: boolean) {
    const { group, box, sheet, finish } = structure(main ? "main" : "annex");
    const x = main ? 0 : 115,
      z = main ? 0 : 89,
      w = main ? 359 : 190,
      d = main ? 40 : 39;
    const floors = main ? 3 : 4,
      h = floors * 12,
      cx = x + w / 2,
      cz = z + d / 2;
    box(main ? 0x8f5542 : 0xc9b49b, cx, h / 2, cz, w, h, d);
    box(0xb8ab94, cx, 0.57, cz, w + 0.9, 1.14, d + 0.9);
    box(plaster, cx, h + 1.35, cz, w + 1.55, 2.78, d + 1.55);
    box(0xb6a58c, cx, h - 0.06, cz, w + 0.9, 0.23, d + 0.9);
    function face(front: boolean) {
      const sign = front ? -1 : 1;
      const plane = cz + (sign * d) / 2;
      const wall = (u: number) => cx + sign * (u - w / 2);
      const n = main ? 13 : 7;
      const span = (w - 3) / n;
      for (let i = 0; i < n; i++) {
        const u = 1.5 + span * i;
        const left = wall(u),
          faceZ = plane + sign * 0.12;
        const sun =
          (front ? (main ? 1.08 : 0.84) : 0.88) *
          (0.98 + 0.04 * Math.cos(i * 3.73));
        if (main && photos.get("f")?.naturalWidth) {
          const width = span / 2;
          const opening = width - 2.08;
          // A recessed pair of windows per bay. Brick, glass and sills have
          // distinct depths so the reveal moves correctly as the camera turns.
          for (let k = 0; k < floors; k++) {
            const bottom = k * 12;
            const sill = bottom + (k === 0 ? 4.03 : 3.62);
            const head = bottom + 11.47;
            const light = sun * (k === 0 && front ? 0.63 : 1);
            box(
              plaster,
              wall(u + width),
              head + 0.25,
              plane + sign * 0.29,
              span,
              0.55,
              0.64,
            );
            for (let j = 0; j < 2; j++) {
              const index = i * 2 + j;
              const center = wall(u + width * (j + 0.5));
              const seed = Math.sin(13.76 * index + 4.123 * k);
              const choice =
                k === 0 && front
                  ? 6 + (index % 2)
                  : Math.floor((1 + seed) * 2.99);
              const [key, crop] = photos.get(panes[choice][0])?.naturalWidth
                ? panes[choice]
                : panes[(index + k) % 3];
              const start = wall(u + width * j);
              sheet(
                "f",
                courses[(i + j + k) % 2],
                [start, sill, plane + sign * 0.34],
                [sign * width, 0, 0],
                [0, -(sill - bottom - (k === 0 ? 1.1 : 0)), 0],
                light * 0.87,
              );
              sheet(
                key,
                crop,
                [center - (sign * opening) / 2, head, faceZ],
                [sign * opening, 0, 0],
                [0, sill - head, 0],
                light * (1.13 + 0.19 * seed),
                0.91,
              );
              box(
                0xe4ded2,
                center,
                sill,
                plane + sign * 0.41,
                opening + 0.58,
                0.31,
                0.86,
              );
              box(
                0x513e32,
                center,
                sill - 0.21,
                plane + sign * 0.39,
                opening + 0.4,
                0.13,
                0.13,
              );
            }
            const mid = wall(u + width);
            box(
              0x814a37,
              mid,
              (sill + head) / 2,
              plane + sign * 0.17,
              2.08,
              head - sill,
              0.38,
            );
            sheet(
              "f",
              [443, 336, 534, 327, 541, 528, 450, 555],
              [mid - sign * 1.04, head, plane + sign * 0.39],
              [sign * 2.08, 0, 0],
              [0, sill - head, 0],
              light * 0.85,
            );
          }
        } else if (main && front) {
          const uid = [1, 0, 2, 0, 1, 2, 0, 1, 0, 2, 1, 0, 1][i];
          sheet(
            "front",
            classrooms[uid],
            [left, h, faceZ],
            [sign * span, 0, 0],
            [0, -24, 0],
            sun,
          );
          sheet(
            "front",
            i % 2
              ? [877, 403, 958, 414, 954, 445, 874, 435]
              : [730, 386, 798, 395, 795, 424, 729, 414],
            [left, 12, faceZ],
            [sign * span, 0, 0],
            [0, -11, 0],
            0.68,
            0.52,
          );
        } else {
          // The reverse elevation uses the classroom detail from the rear
          // walkway scene. These parts are an estimate, not a measured survey.
          for (let k = 0; k < floors; k++)
            for (let j = 0; j < 2; j++) {
              const upper = !main && k > 0;
              sheet(
                upper ? "b" : "f",
                upper
                  ? [1230, 208, 1338, 207, 1339, 253, 1229, 255]
                  : court[(i * 2 + j + k) % 3],
                [wall(u + (j * span) / 2), 12 * k + 12, faceZ],
                [(sign * span) / 2, 0, 0],
                [0, -(k === 0 ? 11 : 12), 0],
                sun * (k === 0 ? 0.83 : 1),
                k === 0 ? 0.56 : 0.92,
              );
            }
        }
        // Narrow piers and projecting sills produce parallax at grazing angles.
        const middle = wall(u + span / 2);
        if (!main || (!front && !photos.get("f")?.naturalWidth))
          box(plaster, middle, h / 2, plane + sign * 0.27, 0.74, h, 0.45);
        if (main && front && !photos.get("f")?.naturalWidth)
          for (let level = 0; level < floors; level++) {
            box(
              0xd7d0bf,
              middle,
              level * 12 + (level === 0 ? 4.06 : 3.46),
              plane + sign * 0.38,
              span * 0.8,
              0.23,
              0.58,
            );
          }
        for (let k = 1; k < floors; k++) {
          const y = k * 12;
          if (!main || !front)
            box(
              plaster,
              wall(u + span / 2),
              y,
              plane + sign * 0.34,
              span + 0.04,
              main ? 0.85 : 1.35,
              0.58,
            );
          else
            box(
              0xcebfa6,
              wall(u + span / 2),
              y,
              plane + sign * 0.28,
              span + 0.02,
              0.33,
              0.44,
            );
        }
      }
      for (let i = 0; i <= n; i++) {
        const corner = i === 0 || i === n;
        const wide = corner || i === 3 || i === n - 3;
        const X = wall(1.5 + span * i);
        box(
          wide ? plaster : trim,
          X,
          h / 2,
          plane + sign * 0.48,
          wide ? 3.35 : 1.04,
          h,
          0.92,
        );
        if (!corner && (wide || (main && i % 4 === 1))) {
          box(
            0x325c51,
            X + sign * (wide ? 1.25 : 0.46),
            h / 2,
            plane + sign * 1.07,
            0.31,
            h,
            0.42,
          );
          for (let k = 0; k < floors; k++)
            box(
              0x97a197,
              X + sign * (wide ? 1.25 : 0.46),
              k * 12 + 2,
              plane + sign * 1.1,
              0.48,
              0.47,
              0.54,
            );
        }
      }
      // Recessed central entry with transom, a shallow flat projecting porch and stairs.
      if (front) {
        box(iron, cx, 5.4, z - 0.38, 14.4, 10.8, 0.8);
        for (let i = 0; i < 4; i++)
          box(0x2b4442, cx + (i - 1.5) * 3.4, 4.7, z - 0.86, 3.1, 8.5, 0.17);
        box(0x9b8a73, cx, 10.2, z - 3.55, 19, 1.3, 7.5);
        box(green, cx, 10.96, z - 3.55, 19.6, 0.28, 7.65);
        for (const side of [-1, 1])
          box(trim, cx + side * 8, 4.8, z - 6.3, 0.72, 9.6, 0.72);
        if (main)
          for (let i = 0; i < 3; i++)
            box(0xc2bba8, cx, 0.26 + i * 0.55, z - 5 + i, 18, 0.56, 10 - 2 * i);
      }
    }
    face(true);
    face(false);
    if (main) {
      const plate = photos.get("nameplate");
      const sharp = Boolean(plate?.naturalWidth);
      box(plaster, cx, h + 0.86, z - 0.82, 37.6, 4.12, 0.64);
      sheet(
        sharp ? "nameplate" : "front",
        sharp
          ? [95, 4, 1165, 4, 1165, 176, 95, 176]
          : [615, 332, 684, 339, 684, 350, 615, 343],
        [cx + 18.5, h + 2.86, z - 1.21],
        [-37, 0, 0],
        [0, -4, 0],
        sharp ? 0.83 : 1.04,
      );
    }
    for (const s of [-1, 1]) {
      const X = cx + (s * w) / 2;
      sheet(
        "b",
        [328, 170, 577, 213, 576, 394, 327, 415],
        [X + s * 0.12, h, z],
        [0, 0, d],
        [0, -h + 1, 0],
        s < 0 ? 0.74 : 0.91,
      );
      for (const edge of [-1, 1])
        box(
          plaster,
          X + s * 0.36,
          h / 2,
          cz + edge * (d / 2 - 1.7),
          0.86,
          h,
          3.4,
        );
      for (let k = 0; k < floors; k++) {
        if (!main) box(plaster, X + s * 0.32, k * 12 + 0.55, cz, 0.65, 1.15, d);
        sheet(
          "f",
          court[(k + 1) % 3],
          [X + s * 0.28, k * 12 + 9.8, cz - 6.3],
          [0, 0, 12.6],
          [0, -6.1, 0],
          0.69,
        );
        box(0xdbd0bc, X + s * 0.4, k * 12 + 3.58, cz, 1.05, 0.38, 13.3);
        box(0xcfc6b2, X + s * 0.36, k * 12 + 9.86, cz, 0.91, 0.38, 13.3);
        for (const edge of [-1, 1])
          box(
            0xcdbaa0,
            X + s * 0.28,
            k * 12 + 6.7,
            cz + edge * 6.36,
            0.56,
            6.2,
            0.32,
          );
      }
    }
    // Green membrane roof and raised parapets with shadows baked to the deck
    // so tablets don't need per-frame render targets for contact shading.
    const level = h + 2.81;
    box(0x357f64, cx, level - 0.15, cz, w, 0.3, d);
    for (const s of [-1, 1]) {
      box(green, cx, level + 0.78, cz + s * (d / 2 - 0.56), w, 1.58, 1.16);
      box(0x468a72, cx + s * (w / 2 - 0.5), level + 0.78, cz, 1.02, 1.58, d);
      box(
        0x508c73,
        cx,
        level + 1.62,
        cz + s * (d / 2 - 0.56),
        w + 0.18,
        0.13,
        1.28,
      );
    }
    const deck = document.createElement("canvas");
    deck.width = main ? 1536 : 1024;
    deck.height = 224;
    const ctx = deck.getContext("2d");
    if (ctx) {
      ctx.scale(deck.width / w, deck.height / d);
      ctx.translate(-x, -z);
      ctx.fillStyle = "#43866f";
      ctx.fillRect(x, z, w, d);
      const grain = photos.get("concrete");
      if (grain?.naturalWidth) {
        ctx.globalAlpha = 0.52;
        ctx.globalCompositeOperation = "multiply";
        for (let i = 0; i < w; i += 60) ctx.drawImage(grain, x + i, z, 60, d);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }
      for (let i = 0; i < w; i += 4) {
        ctx.fillStyle = i % 12 === 0 ? "#dce3d008" : "#10261f07";
        ctx.fillRect(x + i, z, 4, d);
        ctx.fillStyle = "#10261f42";
        ctx.fillRect(x + i, z, 0.12, d);
      }
      ctx.lineWidth = 2.1;
      ctx.strokeStyle = "#10382b";
      ctx.shadowColor = "#0e241ce6";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetX = 4;
      ctx.shadowOffsetY = 5;
      ctx.strokeRect(x, z, w, d);
      ctx.fillStyle = "#0d271eb0";
      ctx.fillRect(cx - 14, cz - 6, 32, 15);
      ctx.fillRect(x + 8, cz + 9, w - 14, 0.9);
    }
    box(0xdacdb2, cx, level + 2.7, cz, 29, 5.4, 14);
    box(0xf0e3ca, cx, level + 5.42, cz, 30, 0.52, 15);
    box(0x3a856a, cx, level + 5.79, cz, 29.8, 0.27, 14.84);
    sheet(
      "f",
      court[0],
      [cx + 13.28, level + 5.17, cz - 7.08],
      [-26.56, 0, 0],
      [0, -5.05, 0],
      0.61,
    );
    for (let j = -2; j <= 2; j++)
      box(0xd0d0bf, cx + j * 5.32, level + 2.9, cz - 7.22, 0.18, 4.29, 0.23);
    for (const s of [-1, 1]) {
      box(0x336253, cx, level + 5.95, cz + s * 7.36, 29.87, 0.23, 0.24);
      box(0x336253, cx + s * 14.68, level + 5.95, cz, 0.24, 0.23, 14.7);
    }
    for (let i = 0; i < 3; i++) {
      box(
        0x6e7f79,
        cx - 9 - i * 0.51,
        level + 3.1,
        cz + 7.06,
        0.34,
        6.17,
        0.52,
      );
      box(
        0xbec6bf,
        cx - 9 - i * 0.51,
        level + 6.23,
        cz + 6.2,
        0.34,
        0.31,
        2.04,
      );
    }
    box(0xb9cdc4, cx, level + 0.59, cz + 8.27, w - 15, 0.65, 0.76);
    for (let i = 1; i < 6; i++) {
      if (i === 3) continue;
      const start = x + (i * w) / 6;
      box(0x8a908a, start, level + 0.39, cz, 20, 0.48, 6.45);
      box(0xdde3de, start, level + 0.49, cz + 5, 0.53, 0.61, 7);
      for (let j = -1; j <= 1; j++) {
        const a = start + j * 5.65;
        if (ctx) ctx.fillRect(a - 1.9, cz - 2, 7, 7);
        box(0xabaea4, a, level + 2.52, cz, 4.9, 3.94, 5.2);
        box(0x394b45, a, level + 2.4, cz - 2.66, 3.75, 3.36, 0.2);
        box(0x445651, a, level + 4.55, cz, 3.91, 0.32, 3.86);
        for (let k = 0; k < 5; k++)
          box(
            0x748782,
            a,
            level + 1.07 + 0.64 * k,
            cz - 2.79,
            3.79,
            0.11,
            0.09,
          );
        box(0x687971, a, level + 2.44, cz + 2.64, 3.72, 3.12, 0.12);
        for (let b = -1; b <= 1; b++)
          box(0x778682, a + b * 0.95, level + 4.73, cz, 0.17, 0.12, 3.88);
      }
    }
    if (ctx) {
      const map = new T.CanvasTexture(deck);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      const mesh = new T.Mesh(
        new T.PlaneGeometry(w, d),
        new T.MeshBasicMaterial({ map }),
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(cx, level + 0.05, cz);
      group.add(mesh);
    }
    finish();
  }
  wing(true);
  wing(false);

  {
    const { box, sheet, finish } = structure("gym");
    const cz = -129,
      cx = 341;
    box(0xac7258, cx, 18, cz, 72, 36, 104);
    for (const s of [-1, 1]) {
      for (const end of [true, false]) {
        const count = end ? 4 : 6,
          run = end ? 72 : 104,
          span = run / count;
        for (let i = 0; i < count; i++) {
          const start = -run / 2 + i * span;
          sheet(
            "b",
            gymBay,
            end
              ? [cx + start, 36, cz + s * 52.12]
              : [cx + s * 36.12, 36, cz + start],
            end ? [span, 0, 0] : [0, 0, span],
            [0, -36, 0],
            end ? 0.81 : 0.94,
          );
        }
        box(
          plaster,
          cx + (end ? 0 : 36.25 * s),
          35.7,
          cz + (end ? 52.25 * s : 0),
          end ? 72 : 1.33,
          1.68,
          end ? 1.33 : 104,
        );
      }
    }
    // The gym presents its low window strip towards the field, not the street.
    box(0x985845, 304.61, 10.45, cz, 1.41, 20.9, 79);
    sheet(
      "front",
      [119, 388, 229, 375, 230, 412, 120, 427],
      [303.8, 16.73, cz - 30],
      [0, 0, 60],
      [0, -16.15, 0],
      1.05,
    );
    box(0xebdfc7, 304, 18, cz, 0.62, 0.38, 81);
    for (const side of [-1, 1]) {
      const edge = cz + side * 35;
      for (let j = 0; j < 3; j++) {
        box(0x454f4c, 303.73, 7.6, edge + (j - 1) * 2.17, 0.51, 12.23, 1.83);
        box(0xbdb198, 303.37, 7.6, edge + (j - 1) * 2.17, 0.22, 0.36, 1.9);
      }
      box(0x82513d, 303.42, 10.54, edge + side * 3.62, 1.09, 21.11, 1.46);
      box(0x719188, 304.5, 21.02, edge, 1.93, 0.34, 8.96);
    }
    box(0xaaa291, 303.6, 0.57, cz, 0.99, 1.14, 79.3);
    for (let i = 0; i < 38; i++) {
      const t = (i + 0.5) / 19 - 1,
        u = cx + t * 38;
      const top = 36.4 + 8 * (1 - t * t),
        roll = Math.atan((-16 * t) / 38);
      box(0x955f4b, u, 35.6 + (top - 35.6) / 2, cz, 2.04, top - 35.6, 104.02);
      box(0x6a9d84, u, top + 0.26, cz, 2.38, 1.01, 107, roll);
      box(0x50816a, u, top + 0.78, cz, 0.22, 0.15, 107, roll);
    }
    finish();
  }
  {
    const { box, sheet, finish } = structure("link");
    box(0xbeb19b, 183, 18.9, 64.5, 14, 11.8, 49);
    for (const s of [-1, 1]) {
      sheet(
        "f",
        [1300, 73, 1653, 48, 1650, 239, 1295, 232],
        [183 + s * 7.1, 24.8, 40],
        [0, 0, 49],
        [0, -11.8, 0],
        0.92,
      );
      for (const z of [48, 80]) {
        box(plaster, 183 + s * 5.2, 6.5, z, 1.84, 13, 2.2);
        box(trim, 183 + s * 5.2, 0.7, z, 2, 1.4, 2.6);
      }
      box(green, 183 + s * 7.32, 24.92, 64.5, 1.24, 0.95, 49);
    }
    box(0x75a79a, 183, 25.28, 64.5, 14.68, 0.53, 49);
    for (let i = 0; i < 22; i++)
      box(0x648677, 183, 25.61, 41 + i * 2.19, 14.68, 0.12, 0.12);
    finish();
  }
}
