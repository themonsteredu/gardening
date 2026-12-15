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
] as const;
export const moods = [
  "친구와 쉬는 정원",
  "꽃을 관찰하는 정원",
  "함께 걷는 정원",
];
export const places = [
  "본관 왼쪽 · 계절 정원",
  "본관 오른쪽 · 꽃길",
  "체육관 옆 · 숲속 정원",
  "운동장 왼쪽 · 쉼터",
  "운동장 오른쪽 · 생태 정원",
  "운동장 앞 · 산책 정원",
];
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
    w: z.number().min(0.1).max(0.8),
    h: z.number().min(0.1).max(0.8),
    items: z
      .array(
        z.object({
          kind: z
            .number()
            .int()
            .min(0)
            .max(palette.length - 1),
          x: unit,
          y: unit,
          size: z.number().min(0.1).max(0.6),
        }),
      )
      .max(24),
  })
  .refine((d) => d.x + d.w <= 1.00001 && d.y + d.h <= 1.00001);
export type Plan = z.infer<typeof design>;
export const asset = (kind: number) => "/assets/photoreal/" + palette[kind][1];
export const clamp = (n: number, max = 1) => Math.min(max, Math.max(0, n));
export const direction = (x: number) =>
  x < 0.35 ? "왼쪽" : x > 0.65 ? "오른쪽" : "가운데";
export function gardenNotes(d: Plan) {
  const plant =
    d.items.find((i) => i.kind < 2) ?? d.items.find((i) => i.kind < 6);
  const stones = d.items.find((i) => i.kind === 6);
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
    d.items.find((i) => i.kind < 2) ?? d.items.find((i) => i.kind < 6);
  const stone = d.items.find((i) => i.kind === 6);
  const moss = d.items.find((i) => i.kind === 5 && i !== plant);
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
  const pink = d.items.some((i) => i.kind === 1 || i.kind === 3);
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
        name: z.string().trim().min(1).max(30),
        x: unit,
        y: unit,
        w: z.number().min(0.1).max(0.8),
        h: z.number().min(0.1).max(0.8),
      })
      .refine((v) => v.x + v.w <= 1.00001 && v.y + v.h <= 1.00001),
  )
  .length(6);
export type Zone = z.infer<typeof zonesSchema>[number];
export const defaults: Zone[] = places.map((name, i) => ({
  name,
  x: [0.34, 0.65, 0.03, 0.04, 0.72, 0.38][i],
  y: [0.49, 0.6, 0.41, 0.77, 0.8, 0.76][i],
  w: [0.29, 0.32, 0.26, 0.31, 0.26, 0.31][i],
  h: [0.21, 0.18, 0.3, 0.21, 0.18, 0.22][i],
}));
export type Seat = {
  zone: number;
  seat: number;
  nickname: string;
  plan?: Plan;
  mine?: boolean;
};
export const quota = 5;
