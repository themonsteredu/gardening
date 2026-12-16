import sharp from "sharp";
import { outlineZone, type Point } from "./florist";
import type { LayoutAnalysis } from "./layout-vision";

// A conservative second check for broad guesses crossing a wall or pavement.
// Only narrow an existing convex model proposal. Colour alone must never
// create planting sites, move one to another image, or expand the proposal.
const width = 96,
  height = 64;
type Band = { left: number; right: number; y: number };

function soil(pixels: Buffer, i: number) {
  const r = pixels[i],
    g = pixels[i + 1],
    b = pixels[i + 2];
  return (
    r > 45 &&
    r < 207 &&
    r - b >= 29 &&
    r - g >= 12 &&
    g - b >= 10 &&
    r - g < 2.4 * (g - b)
  );
}

function insideGround(points: Point[], line: number, pixels?: Buffer) {
  const top = Math.min(...points.map((p) => p.y));
  const crossesWall = top < line - 0.22;
  const fallback = crossesWall ? [] : points;
  if (!pixels || !outlineZone("화단", points)) return fallback;
  let total = 0,
    warm = 0;
  let rows: Band[] = [],
    best: Band[] = [];
  for (let j = 0; j < height; j++) {
    const y = (j + 0.5) / height;
    if (y < line - 0.11) continue;
    const cuts = points
      .flatMap((p, k) => {
        const q = points[(k + 1) % points.length];
        return p.y > y === q.y > y
          ? []
          : [p.x + ((q.x - p.x) * (y - p.y)) / (q.y - p.y)];
      })
      .sort((a, b) => a - b);
    if (cuts.length !== 2) continue;
    let start = -1,
      end = -1,
      left = 0,
      right = 0;
    for (
      let i = Math.ceil(cuts[0] * width);
      i < Math.floor(cuts[1] * width);
      i++
    ) {
      total++;
      if (!soil(pixels, (j * width + i) * 3)) continue;
      warm++;
      if (start < 0 || i - end > 2) start = i;
      end = i;
      if (end + 1 - start > right - left) {
        left = start;
        right = end + 1;
      }
    }
    const prev = rows.at(-1);
    if (
      right - left < 8 ||
      (prev && Math.min(prev.right, right) - Math.max(prev.left, left) < 5)
    )
      rows = [];
    if (right - left >= 8) rows.push({ left, right, y });
    if (rows.length > best.length) best = rows;
  }
  // Preserve grass, other surfaces, narrow beds and tight existing outlines.
  if (
    best.length < 6 ||
    warm < total * 0.46 ||
    (!crossesWall && warm >= total * 0.9)
  )
    return fallback;
  const first = best[0],
    last = best[best.length - 1];
  // Inset both sloping sides until every sampled row stays inside a run.
  const edge = (key: "left" | "right", sign: number) => {
    const deltas = best.map(
      (r) =>
        sign *
        (r[key] -
          first[key] -
          ((last[key] - first[key]) * (r.y - first.y)) / (last.y - first.y)),
    );
    const pad = sign * (1 + Math.max(...deltas));
    return [(first[key] + pad) / width, (last[key] + pad) / width];
  };
  const [lt, lb] = edge("left", 1),
    [rt, rb] = edge("right", -1);
  if (rt - lt < 0.065 || rb - lb < 0.065) return fallback;
  const narrowed = [
    { x: lt, y: first.y },
    { x: rt, y: first.y },
    { x: rb, y: last.y },
    { x: lb, y: last.y },
  ];
  return outlineZone("화단", narrowed) ? narrowed : fallback;
}

export async function reviewGround(analysis: LayoutAnalysis, images: string[]) {
  const sites = await Promise.all(
    analysis.sites.map(async (site) => {
      const index = site.photos[0];
      const view = analysis.views.find((v) => v.index === index);
      if (!view?.usable || !images[index] || !site.areas.length) return site;
      const pixels = await sharp(
        Buffer.from(images[index].split(",")[1] ?? "", "base64"),
        { limitInputPixels: 24000000 },
      )
        .resize(width, height, { fit: "fill" })
        .removeAlpha()
        .toColourspace("srgb")
        .raw()
        .toBuffer()
        .catch(() => undefined);
      const areas = site.areas
        .map((area) => ({
          ...area,
          points: insideGround(area.points, view.groundLine, pixels),
        }))
        .filter((area) => area.points.length);
      if (!areas.length)
        return {
          ...site,
          areas,
          note:
            "건물과 바닥의 경계가 불분명해요. 화단을 직접 표시해 주세요. " +
            site.note,
        };
      return { ...site, areas };
    }),
  );
  return { ...analysis, sites };
}
