import {
  asset,
  clamp,
  type Point,
  outlineZone,
  type Plan,
  type Zone,
} from "./florist";

export const officialPhoto = "/assets/schools/bongsun/tour/front.webp";
export const sceneUrl = (place: number) =>
  "/assets/schools/bongsun/tour/" + "abcdef"[place] + ".webp";
export const itemScale = (item: Plan["items"][number]) =>
  item.size * (0.72 + 0.28 * item.y);

// Positions on the full 16:9 AI views, measured at 600 × 338. These represent
// hypothetical planting beds, not geographic polygons on the original photograph.
const scenes: [string, string, string, number[][]][] = [
  [
    "본관 앞 계단",
    "앞쪽",
    "계단에 앉은 친구들의 시야를 가리지 않으려면 어떤 식물이 좋을까요?",
    [
      [14, 222],
      [524, 126],
      [594, 130],
      [594, 155],
      [298, 335],
      [122, 335],
    ],
  ],
  [
    "체육관 옆",
    "옆쪽",
    "운동을 마치고 돌아오는 친구들이 어디에서 쉬면 좋을까요?",
    [
      [9, 220],
      [415, 147],
      [538, 152],
      [582, 311],
      [17, 311],
    ],
  ],
  [
    "운동장 옆 담장",
    "옆쪽",
    "나무 그늘 아래에서도 잘 보이는 꽃길을 만들어 볼까요?",
    [
      [4, 264],
      [100, 183],
      [527, 182],
      [596, 238],
      [596, 315],
      [4, 314],
    ],
  ],
  [
    "본관 옆길",
    "옆쪽",
    "교실 창문으로 보이는 풍경을 어떻게 바꾸고 싶나요?",
    [
      [42, 133],
      [141, 125],
      [589, 267],
      [448, 334],
      [187, 334],
    ],
  ],
  [
    "뒤뜰 산책로",
    "뒤쪽",
    "좁은 길을 지날 때도 가까이서 잎과 꽃을 볼 수 있게 꾸며 볼까요?",
    [
      [132, 137],
      [222, 136],
      [595, 191],
      [595, 333],
      [5, 333],
      [5, 294],
    ],
  ],
  [
    "뒤뜰 연결 통로",
    "뒤쪽",
    "건물 사이를 오가는 친구들이 잠깐 멈춰 볼 만한 정원을 만들어 볼까요?",
    [
      [13, 313],
      [460, 135],
      [553, 139],
      [424, 334],
      [38, 334],
    ],
  ],
];
export const tourNames = scenes.map(([name]) => name);
export const tourSides = scenes.map(([, side]) => side);
export const tourHints = scenes.map(([, , hint]) => hint);
export const tourZones: Zone[] = scenes.map(([name, , , points]) => {
  const zone = outlineZone(
    name,
    points.map(([x, y]) => ({ x: x / 600, y: y / 338 })),
  );
  if (!zone) throw new Error("Invalid campus view: " + name);
  return zone;
});

// Only the six bundled scenes use full-frame ground coordinates. Old bed-local
// plans retain their original coordinate system until opened in the editor.
export const groundFrame = { x: 0, y: 0, w: 1, h: 1 } as const;
export function isGroundPlan(plan: Plan) {
  return plan.x === 0 && plan.y === 0 && plan.w === 1 && plan.h === 1;
}
// Top of visible ground, in 600 x 338 reference pixels. Includes paved strips.
// The reference panorama is never used as an editing surface.
const horizons: [number, number][][] = [
  [
    [0, 214],
    [340, 150],
    [531, 120],
    [600, 124],
  ],
  [
    [0, 168],
    [88, 174],
    [393, 139],
    [537, 144],
    [600, 211],
  ],
  [
    [0, 242],
    [71, 198],
    [95, 178],
    [533, 176],
    [600, 177],
  ],
  [
    [0, 147],
    [38, 142],
    [40, 130],
    [140, 120],
    [410, 207],
    [600, 261],
  ],
  [
    [0, 143],
    [72, 134],
    [226, 131],
    [600, 187],
  ],
  [
    [0, 310],
    [458, 132],
    [592, 136],
    [600, 186],
  ],
];
type Item = Plan["items"][number];
export function groundY(place: number, x: number) {
  const line = horizons[place];
  if (!line) return Infinity;
  const px = clamp(x) * 600;
  for (let i = 1; i < line.length; i++) {
    const [x1, y1] = line[i - 1],
      [x2, y2] = line[i];
    if (px <= x2) return (y1 + ((px - x1) * (y2 - y1)) / (x2 - x1)) / 338;
  }
  return Infinity;
}
export function onGround(place: number, p: Point) {
  return p.x >= 0 && p.x <= 1 && p.y <= 1 && p.y + 1e-9 >= groundY(place, p.x);
}
export function moveOnGround(place: number, p: Point) {
  const x = clamp(p.x);
  return { x, y: Math.max(groundY(place, x), clamp(p.y)) };
}
export const groundPath = (place: number) =>
  "M" + horizons[place].map((v) => v.join(" ")).join(" L");
export const groundAsset = (kind: number) =>
  kind === 1 ? "/assets/photoreal/small-flowering-tree-side.webp" : asset(kind);
// Contact point of the trunk, feet or base inside each transparent square.
export const groundAnchor = (kind: number) =>
  [
    0.98, 0.975, 0.78, 0.75, 0.765, 0.68, 0.66, 0.915, 0.975, 0.97, 0.985,
    0.975, 0.75, 0.99, 0.8, 0.77, 0.783, 0.715, 0.5,
  ][kind];
export const groundSize = (item: Item) => item.size * (0.45 + 0.45 * item.y);
export function expandPlan(plan: Plan): Plan {
  if (isGroundPlan(plan))
    return {
      ...plan,
      items: plan.items.filter((t) => onGround(plan.place, t)),
    };
  const zone = tourZones[plan.place];
  const items = plan.items.map((t) => {
    const oldSize = itemScale(t) * zone.h;
    const p = moveOnGround(plan.place, {
      x: zone.x + t.x * zone.w,
      y: zone.y + t.y * zone.h + oldSize * (groundAnchor(t.kind) - 0.5),
    });
    const size = Math.max(
      0.1,
      Math.min(0.6, oldSize / groundSize({ ...t, ...p, size: 1 })),
    );
    return { ...t, ...p, size };
  });
  return { ...plan, ...groundFrame, items };
}
