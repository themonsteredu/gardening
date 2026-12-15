import { asset, isGravel, type Plan } from "./florist";
import { groundAnchor, groundAsset, groundSize } from "./campus-tour";

type RGB = [number, number, number];
type Sample = { color: RGB; weight: number };
export type GardenColor = { hex: string; name: string; percent: number };

// Give flower hues more influence than small changes in leaf brightness.
function distance(a: RGB, b: RGB) {
  const r = a[0] - b[0],
    g = a[1] - b[1],
    blue = a[2] - b[2];
  return (
    r * r +
    g * g +
    blue * blue +
    (r - g) ** 2 +
    (g - blue) ** 2 +
    (blue - r) ** 2
  );
}

function nameColor([r, g, b]: RGB) {
  const hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    delta = hi - lo;
  if (hi < 37) return "검정";
  if (delta < 20)
    return hi > 225
      ? "흰색"
      : hi < 95
        ? "짙은 회색"
        : hi > 175
          ? "연회색"
          : "회색";
  const h =
    (360 +
      60 *
        (r === hi
          ? (g - b) / delta
          : g === hi
            ? 2 + (b - r) / delta
            : 4 + (r - g) / delta)) %
    360;
  if (h >= 335 || h < 14)
    return hi > 170 && lo > 95 ? "분홍" : hi < 145 ? "진빨강" : "빨강";
  if (h < 47) return hi < 172 ? "갈색" : delta < 85 ? "베이지" : "주황";
  if (h < 66) return hi < 145 ? "황토색" : "노랑";
  if (h < 163)
    return hi < 105 ? "진초록" : h < 95 || lo > 127 ? "연두" : "초록";
  if (h < 190) return "청록";
  if (h < 252) return hi < 122 ? "남색" : lo > 110 ? "하늘색" : "파랑";
  return h > 300 && hi > 170 ? "분홍" : lo > 114 ? "연보라" : "보라";
}

// Weighted k-means on the visible material pixels. Each bin keeps the actual
// alpha-weighted mean. A bounded histogram makes the cost independent of how
// many times a student brushed the same gravel path.
export function clusterGardenPixels(
  pixels: Uint8ClampedArray,
  k = 3,
): GardenColor[] {
  const bins = new Map<number, Sample>();
  for (let i = 0; i < pixels.length; i += 4) {
    const weight = pixels[i + 3];
    if (!weight) continue;
    const key =
      (pixels[i] >> 4) * 256 + (pixels[i + 1] >> 4) * 16 + (pixels[i + 2] >> 4);
    let sample = bins.get(key);
    if (!sample) {
      sample = { color: [0, 0, 0], weight: 0 };
      bins.set(key, sample);
    }
    sample.weight += weight;
    for (let c = 0; c < 3; c++) sample.color[c] += pixels[i + c] * weight;
  }
  if (!bins.size) return [];
  const samples = [...bins.values()].sort((a, b) => b.weight - a.weight);
  for (const sample of samples) {
    for (let c = 0; c < 3; c++) sample.color[c] /= sample.weight;
  }

  // Deterministic weighted farthest seeds avoid random palette changes.
  const centers: RGB[] = [samples[0].color];
  const count = Math.min(samples.length, 8, Math.max(1, Math.trunc(k)));
  while (centers.length < count) {
    let best = 0,
      next: RGB | undefined;
    for (const sample of samples) {
      const score =
        Math.min(...centers.map((c) => distance(c, sample.color))) *
        Math.sqrt(sample.weight);
      if (score > best) {
        next = sample.color;
        best = score;
      }
    }
    if (!next) break;
    centers.push(next);
  }
  let weights: number[] = [];
  for (let iteration = 0; iteration < 16; iteration++) {
    weights = centers.map(() => 0);
    const sums: RGB[] = centers.map(() => [0, 0, 0]);
    for (const sample of samples) {
      let winner = 0,
        best = Infinity;
      for (let j = 0; j < centers.length; j++) {
        const dist = distance(centers[j], sample.color);
        if (dist < best) {
          best = dist;
          winner = j;
        }
      }
      weights[winner] += sample.weight;
      for (let c = 0; c < 3; c++)
        sums[winner][c] += sample.color[c] * sample.weight;
    }
    let changed = false;
    for (let j = 0; j < centers.length; j++) {
      if (!weights[j]) continue;
      for (let c = 0; c < 3; c++) sums[j][c] /= weights[j];
      if (distance(centers[j], sums[j]) > 0.01) changed = true;
      centers[j] = sums[j];
    }
    if (!changed) break;
  }
  const total = weights.reduce((s, w) => s + w, 0);
  const palette = centers
    .map((center, i) => ({
      hex:
        "#" +
        center.map((n) => Math.round(n).toString(16).padStart(2, "0")).join(""),
      name: nameColor(center),
      percent: (100 * weights[i]) / total,
    }))
    .sort((a, b) => b.percent - a.percent);
  // Use largest remainders so the displayed values sum to exactly 100.
  const remaining =
    100 - palette.reduce((s, p) => s + Math.floor(p.percent), 0);
  const byFraction = [...palette].sort(
    (a, b) => (b.percent % 1) - (a.percent % 1),
  );
  byFraction.forEach((p, i) => {
    p.percent = Math.floor(p.percent) + Number(i < remaining);
  });
  return palette.filter((p) => p.percent > 0);
}

export async function analyzeGardenColors(
  plan: Plan,
  tour: boolean,
  k = 3,
): Promise<GardenColor[]> {
  if (!plan.items.length) return [];
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 216;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("색을 읽을 수 없어요. 브라우저를 확인해 주세요.");
  const images = new Map<number, HTMLImageElement>();
  await Promise.all(
    [...new Set(plan.items.map((item) => item.kind))].map(async (kind) => {
      const image = new Image();
      image.src = tour ? groundAsset(kind) : asset(kind);
      await image.decode();
      images.set(kind, image);
    }),
  );
  const items = [...plan.items].sort(
    (a, b) =>
      Number(isGravel(b.kind)) - Number(isGravel(a.kind)) ||
      (tour ? a.y - b.y : 0),
  );
  for (const item of items) {
    const image = images.get(item.kind)!;
    const height = (tour ? groundSize(item) : item.size) * canvas.height;
    const width = tour ? height : item.size * canvas.width;
    const scale = Math.min(
      width / image.naturalWidth,
      height / image.naturalHeight,
    );
    const w = scale * image.naturalWidth,
      h = scale * image.naturalHeight;
    ctx.save();
    ctx.translate(item.x * canvas.width, item.y * canvas.height);
    ctx.rotate(((item.rotation ?? 0) * Math.PI) / 180);
    const anchor = tour ? groundAnchor(item.kind) : 0.5;
    ctx.drawImage(image, -w / 2, (0.5 - anchor) * height - h / 2, w, h);
    ctx.restore();
  }
  const result = clusterGardenPixels(
    ctx.getImageData(0, 0, canvas.width, canvas.height).data,
    k,
  );
  if (!result.length) throw Error("화면 안에 재료가 보이도록 옮겨 주세요.");
  return result;
}
