import sharp from "sharp";
import { groundAnchor, groundSize, itemScale, onGround } from "./campus-tour";
import { isGravel, isTree, type Plan } from "./florist";

type Layout = {
  width: number;
  height: number;
  /** Opaque pixels of the actual design in its original coordinate system. */
  rgb: Buffer;
  /** Maximum influence of the lighting guide. Zero outside the silhouettes and shadows. */
  coverage: Buffer;
};

const byte = (value: number) => Math.min(255, Math.max(0, Math.round(value)));

// Each object casts its own small soft shadow. Do not let the generator
// invent a new trunk, ground cover or a line of boulders in this space.
export function prepareLayout(
  plan: Plan,
  background: Buffer,
  marks: Buffer,
  width: number,
  height: number,
  tour: boolean,
  ground: boolean,
  bed?: Buffer,
): Layout {
  const contact = Buffer.alloc(width * height);
  for (const t of plan.items) {
    if (isGravel(t.kind)) continue;
    const size = ground
      ? groundSize(t) * height
      : (tour ? itemScale(t) : t.size) * Math.min(width, height);
    const theta = ((t.rotation ?? 0) * Math.PI) / 180;
    const offset = ground ? 0 : (groundAnchor(t.kind) - 0.5) * size;
    const cx = t.x * width - Math.sin(theta) * offset;
    const cy = t.y * height + Math.cos(theta) * offset;
    const rx = Math.max(1, size * (isTree(t.kind) ? 0.2 : 0.38));
    const ry = Math.max(1, size * 0.065);
    const right = Math.min(width, Math.ceil(cx + rx));
    const bottom = Math.min(height, Math.ceil(cy + ry));
    for (let y = Math.max(0, Math.floor(cy - ry)); y < bottom; y++) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x < right; x++) {
        const dist = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
        if (
          dist >= 1 ||
          (ground &&
            !onGround(plan.place, {
              x: (x + 0.5) / width,
              y: (y + 0.5) / height,
            }))
        )
          continue;
        const k = y * width + x;
        contact[k] = Math.max(contact[k], byte(255 * (1 - dist) ** 2));
      }
    }
  }
  const coverage = Buffer.alloc(width * height);
  const rgb = Buffer.from(background);
  for (let i = 0; i < coverage.length; i++) {
    const a = marks[i * 4 + 3] / 255;
    const shadow = contact[i] / 255;
    if (!a && !shadow) continue;
    const clip = bed ? bed[i] / 255 : 1;
    coverage[i] = byte(255 * clip * Math.max(a, shadow));
    for (let c = 0; c < 3; c++) {
      const p = i * 3 + c;
      const under = background[p] * (1 - 0.32 * shadow);
      const scene = marks[i * 4 + c] * a + under * (1 - a);
      rgb[p] = byte(background[p] + clip * (scene - background[p]));
    }
  }
  return { width, height, rgb, coverage };
}

// A generative edit is not pixel-registered, even inside a mask. Use its
// local illumination and colour cast, never its geometry. Low-pass both
// images at the same scale so fine twigs, bark and gravel remain sharp.
export async function applyGardenLighting(layout: Layout, guide: Buffer) {
  const { width, height, rgb, coverage } = layout;
  const raw = { width, height, channels: 3 as const };
  const smooth = (buf: Buffer) =>
    sharp(buf, { raw })
      .blur(Math.max(1, Math.min(width, height) / 150))
      .raw()
      .toBuffer();
  const [a, b] = await Promise.all([smooth(rgb), smooth(guide)]);
  const result = Buffer.from(rgb);
  for (let i = 0; i < coverage.length; i++) {
    if (!coverage[i]) continue;
    const p = i * 3;
    const r = b[p] - a[p],
      g = b[p + 1] - a[p + 1],
      blue = b[p + 2] - a[p + 2];
    const light = r * 0.213 + g * 0.715 + blue * 0.072;
    const change = Math.max(Math.abs(r), Math.abs(g), Math.abs(blue));
    // Large discrepancies usually mean the model moved or replaced an
    // object. Keep the original material and its contact shadow there.
    const trust =
      (coverage[i] / 255) * Math.max(0, Math.min(1, (100 - change) / 60));
    if (!trust) continue;
    const exposure =
      1 +
      trust * Math.max(-0.26, Math.min(0.26, light / (60 + 0.65 * a[p + 1])));
    for (let c = 0; c < 3; c++) {
      const j = p + c;
      const tint = Math.max(-7, Math.min(7, (b[j] - a[j] - light) * 0.26));
      result[j] = byte(rgb[j] * exposure + trust * tint);
    }
  }
  return sharp(result, { raw }).png().toBuffer();
}
