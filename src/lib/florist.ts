import { z } from "zod";

export const palette = [
  ["그늘나무", "large-tree-side.webp", "shade tree"],
  ["벚나무", "cherry-tree-top.webp", "cherry tree"],
  ["수국", "hydrangea-cluster.webp", "blue hydrangeas"],
  ["라벤더", "lavender-cluster.webp", "lavender flowers"],
  ["꽃밭", "marigold-cluster.webp", "marigolds"],
  ["관목", "shrub_01-thumb.png", "low shrub"],
  ["자연석", "rock_moss_set_01-thumb.png", "mossy rocks"],
  ["벤치", "painted_wooden_bench-thumb.png", "wooden bench"],
  ["단풍나무", "maple-tree-side.webp", "red maple tree"],
  ["은행나무", "ginkgo-tree-side.webp", "ginkgo tree"],
  ["소나무", "korean-pine-side.webp", "Korean pine tree"],
  ["코스모스", "pink-cosmos-cutout.png", "pink cosmos flowers"],
  ["철쭉", "azalea.webp", "flowering pink azalea bush"],
  ["해바라기", "sunflowers.webp", "sunflowers"],
  ["고사리", "fern.webp", "green fern"],
  ["원형 화단", "raised-flower-bed-side.png", "round timber flower bed"],
  ["조약돌", "river-rock.webp", "smooth round river rock"],
  ["디딤돌", "stepping-stone.webp", "flat stepping stone"],
  ["자갈", "gravel-ivory.webp", "pale pebble gravel"],
] as const;
// Numeric ids are persisted. Append new materials without reordering them.
export const sections = [
  { name: "꽃·풀", kinds: [2, 3, 4, 11, 12, 13, 14, 15] },
  { name: "나무", kinds: [0, 1, 8, 9, 10, 5] },
  { name: "자갈·돌", kinds: [18, 16, 17, 6, 7] },
];
export const isTree = (kind: number) => [0, 1, 8, 9, 10].includes(kind);
export const isGravel = (kind: number) => kind === 18;
export const isStone = (kind: number) => [6, 16, 17, 18].includes(kind);
export const isPlant = (kind: number) => kind !== 7 && !isStone(kind);
// A tree's crown may extend beyond a surveyed bed. The trunk stays fixed.
export const sizeLimit = (kind: number, rooted = false) =>
  rooted && isTree(kind) ? 120 : 60;
export const defaultSize = (kind: number, rooted = false) =>
  isTree(kind)
    ? rooted
      ? 0.55
      : 0.38
    : kind === 16
      ? 0.12
      : kind === 17
        ? 0.2
        : kind === 13
          ? 0.29
          : 0.21;
export const moods = [
  "친구와 쉬는 정원",
  "꽃을 관찰하는 정원",
  "함께 걷는 정원",
];
export const places = [
  "계절 정원",
  "꽃길",
  "숲속 정원",
  "쉼터",
  "생태 정원",
  "산책 정원",
];
export type Point = { x: number; y: number };
function cross(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}
function convex(ps: Point[]) {
  const sign = Math.sign(cross(ps[0], ps[1], ps[2]));
  return ps.every((a, i) =>
    ps.every(
      (p, j) =>
        j === i ||
        j === (i + 1) % ps.length ||
        sign * cross(a, ps[(i + 1) % ps.length], p) > 1e-7,
    ),
  );
}
export function outlineZone(name: string, points: Point[]): Zone | undefined {
  if (points.length < 3) return;
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  if (w < 0.03 || h < 0.03) return;
  const outline = points.map((p) => ({ x: (p.x - x) / w, y: (p.y - y) / h }));
  const center = outline.reduce(
    (c, p) => ({
      x: c.x + p.x / outline.length,
      y: c.y + p.y / outline.length,
    }),
    { x: 0, y: 0 },
  );
  if (convex(outline) && fits({ outline }, { ...center, size: 0.1 }))
    return { name, x, y, w, h, outline };
}
export function fits(
  z: Pick<Zone, "outline">,
  p: Point & { size: number; kind?: number },
  rooted = false,
) {
  const tree = rooted && p.kind !== undefined && isTree(p.kind);
  const extent = tree ? 0 : p.size / 2;
  if (p.size > sizeLimit(p.kind ?? -1, rooted) / 100) return false;
  const v = z.outline;
  if (!v?.length) return false;
  const sign = Math.sign(cross(v[0], v[1], v[2]));
  return v.every((a, i) => {
    const b = v[(i + 1) % v.length];
    return (
      sign * cross(a, b, p) + 1e-10 >=
      extent * (Math.abs(b.x - a.x) + Math.abs(b.y - a.y))
    );
  });
}
export function clipZone(z: Zone) {
  return z.outline
    ? "polygon(" +
        z.outline.map((p) => p.x * 100 + "% " + p.y * 100 + "%").join(",") +
        ")"
    : "inset(100%)";
}
const unit = z.number().min(0).max(1);
export const design = z
  .object({
    place: z
      .number()
      .int()
      .min(0)
      .max(places.length - 1),
    mood: z
      .number()
      .int()
      .min(0)
      .max(moods.length - 1),
    x: unit,
    y: unit,
    w: z.number().min(0.03).max(1),
    h: z.number().min(0.03).max(1),
    items: z.array(
      z
        .object({
          kind: z
            .number()
            .int()
            .min(0)
            .max(palette.length - 1),
          x: unit,
          y: unit,
          size: z.number().min(0.1).max(1.2),
          rotation: z.number().min(0).max(360).optional(),
          stroke: z.number().int().nonnegative().optional(),
        })
        .refine((item) => item.size <= sizeLimit(item.kind, true) / 100),
    ),
  })
  .refine((d) => d.x + d.w <= 1.00001 && d.y + d.h <= 1.00001);
export type Plan = z.infer<typeof design>;
export type GardenItem = Plan["items"][number];
export function sameItem(items: GardenItem[], index: number, target: number) {
  const item = items[target];
  return (
    index === target ||
    Boolean(
      item &&
      isGravel(item.kind) &&
      item.stroke !== undefined &&
      isGravel(items[index].kind) &&
      items[index].stroke === item.stroke,
    )
  );
}
export const removeItem = (items: GardenItem[], index: number) =>
  items.filter((_, i) => !sameItem(items, i, index));
export function elementCount(items: GardenItem[]) {
  const groups = new Set<number>();
  let count = 0;
  for (const item of items)
    if (isGravel(item.kind) && item.stroke !== undefined)
      groups.add(item.stroke);
    else count++;
  return count + groups.size;
}
export const asset = (kind: number) => "/assets/photoreal/" + palette[kind][1];
export const clamp = (n: number, max = 1) => Math.min(max, Math.max(0, n));
export const direction = (x: number) =>
  x < 0.35 ? "왼쪽" : x > 0.65 ? "오른쪽" : "가운데";
export function gardenNotes(d: Plan) {
  const plant =
    d.items.find((i) => isTree(i.kind)) ?? d.items.find((i) => isPlant(i.kind));
  const stones = d.items.find((i) => isStone(i.kind));
  const bench = d.items.find((i) => i.kind === 7);
  return [
    plant
      ? direction(plant.x) +
        "의 " +
        palette[plant.kind][0] +
        " 자리에 식물 한 포기를 심어요."
      : "식물 한 포기를 놓을 자리를 정해요.",
    stones
      ? direction(stones.x) + "에 자연석을 놓고 이끼를 둘러요."
      : "빈자리에 이끼와 돌을 놓아요.",
    bench
      ? direction(bench.x) + " 벤치 자리에 작은 장식을 놓아요."
      : "가장 보여 주고 싶은 곳에 장식을 놓아요.",
  ];
}

export function translateGarden(d: Plan) {
  const plant =
    d.items.find((i) => isTree(i.kind)) ?? d.items.find((i) => isPlant(i.kind));
  const stone = d.items.find((i) => isStone(i.kind));
  const moss = d.items.find(
    (i) => (i.kind === 5 || i.kind === 14) && i !== plant,
  );
  const items = [plant, stone, moss];
  const objects = items.flatMap((point, i) =>
    point
      ? [
          {
            id: "florist-" + i,
            materialId: [
              "demo-flowering-tree",
              "demo-decorative-stone",
              "demo-moss",
            ][i],
            x: 10 + point.x * 80,
            y: 10 + point.y * 80,
            z: 4,
            scale: 1,
            rotationY: 0,
          },
        ]
      : [],
  );
  const pink = d.items.some((i) => [1, 3, 8, 11, 12].includes(i.kind));
  const layers = ["demo-white-sand", "demo-pink-sand", "demo-blue-sand"].map(
    (materialId, order) => ({
      id: "florist-layer-" + order,
      materialId,
      order,
      heightCm: order === 0 ? 1 : (order === 1) === pink ? 2 : 1,
    }),
  );
  return { objects, layers };
}

export const zonesSchema = z
  .array(
    z
      .object({
        outline: z
          .array(z.object({ x: unit, y: unit }))
          .min(3)
          .max(12)
          .refine((v) => v.length >= 3 && convex(v))
          .optional(),
        name: z.string().trim().min(1).max(30),
        x: unit,
        y: unit,
        w: z.number().min(0.03).max(1),
        h: z.number().min(0.03).max(1),
      })
      .refine((v) => v.x + v.w <= 1.00001 && v.y + v.h <= 1.00001),
  )
  .length(6);
export type Zone = z.infer<typeof zonesSchema>[number];
// Visible foliage along the margins of the bundled 830 × 300 practice photo only.
export const defaults: Zone[] = places.map((name, i) => {
  const [x, y, w, h] = [
    [43, 231, 55, 43],
    [98, 233, 25, 31],
    [193, 278, 27, 21],
    [264, 286, 71, 14],
    [729, 252, 65, 44],
    [762, 182, 62, 49],
  ][i];
  return {
    name,
    x: x / 830,
    y: y / 300,
    w: w / 830,
    h: h / 300,
    outline: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
  };
});
export type Seat = {
  zone: number;
  seat: number;
  nickname: string;
  plan?: Plan;
  mine?: boolean;
};
export const quota = 5;
