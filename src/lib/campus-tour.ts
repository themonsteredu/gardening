import { outlineZone, type Plan, type Zone } from "./florist";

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
