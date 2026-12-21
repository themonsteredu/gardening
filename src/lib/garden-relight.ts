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

// The photo editor stores coordinates in the local bed. Tree roots stay there
// but their crowns can cross any edge, including the upper edge of the bed.
// Use a separate render plan; classroom data always stays in local coordinates.
export function onFullPhoto(plan: Plan, width: number, height: number): Plan {
  const factor =
    Math.min(plan.w * width, plan.h * height) / Math.min(width, height);
  return {
    ...plan,
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    items: plan.items.map((item) => ({
      ...item,
      x: plan.x + item.x * plan.w,
      y: plan.y + item.y * plan.h,
      size: item.size * factor,
    })),
  };
}

// Sharp requires each layer to fit on the base image. Clip AFTER rotating
// about the chosen anchor; fitting a large sprite again would move its base.
// The optional soil mask is only for non-tree materials in a full photo.
export function photoLayer(
  icon: { data: Buffer; info: { width: number; height: number } },
  x: number,
  y: number,
  frameWidth: number,
  frameHeight: number,
  soil?: Buffer,
) {
  const left = Math.max(0, x);
  const top = Math.max(0, y);
  const width = Math.min(frameWidth, x + icon.info.width) - left;
  const height = Math.min(frameHeight, y + icon.info.height) - top;
  if (width <= 0 || height <= 0) return;
  const raw = { width, height, channels: 4 as const };
  if (!soil && width === icon.info.width && height === icon.info.height)
    return { input: icon.data, raw, left, top };
  const input = Buffer.alloc(width * height * 4);
  for (let row = 0; row < height; row++) {
    const src = ((top - y + row) * icon.info.width + left - x) * 4;
    const dst = row * width * 4;
    icon.data.copy(input, dst, src, src + width * 4);
    if (soil) {
      const start = (top + row) * frameWidth + left;
      for (let j = 0; j < width; j++) {
        const a = dst + j * 4 + 3;
        input[a] = Math.round((input[a] * soil[start + j]) / 255);
      }
    }
  }
  return { input, raw, left, top };
}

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
  rootedPhoto = false,
): Layout {
  const contact = Buffer.alloc(width * height);
  for (const t of plan.items) {
    if (isGravel(t.kind)) continue;
    const size = ground
      ? groundSize(t) * height
      : (tour ? itemScale(t) : t.size) * Math.min(width, height);
    const theta = ((t.rotation ?? 0) * Math.PI) / 180;
    const offset =
      ground || (rootedPhoto && isTree(t.kind))
        ? 0
        : (groundAnchor(t.kind) - 0.5) * size;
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
    // In a rooted photo, non-tree layers were already masked individually.
    // Keep shadows on the soil without clipping tree silhouettes a second time.
    const mask = bed ? bed[i] / 255 : 1;
    const shadow = (contact[i] / 255) * (rootedPhoto ? mask : 1);
    if (!a && !shadow) continue;
    const clip = rootedPhoto ? 1 : mask;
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
