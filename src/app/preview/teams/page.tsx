import Link from "next/link";
import { TeamGardens } from "@/components/TeamGardens";
import { groundFrame, onGround, tourNames } from "@/lib/campus-tour";
import type { Seat } from "@/lib/florist";
import s from "./page.module.css";

export const metadata = { title: "모둠별 학교 정원 비교 | MOAKIT SCHOOL+" };

// Cross-sections of the bare earth in each shot: x, back and front edge (%).
// Interpolate within these narrower strips to leave the paths unobstructed.
const strips = [
  [
    [11, 66, 77],
    [25, 61, 96],
    [49, 52, 94],
    [69, 45, 72],
    [84, 40, 53],
  ],
  [
    [9, 66, 89],
    [69, 45, 89],
    [87, 46, 88],
  ],
  [
    [8, 69, 90],
    [18, 56, 90],
    [83, 56, 90],
    [92, 67, 90],
  ],
  [
    [16, 40, 51],
    [31, 45, 92],
    [59, 58, 95],
    [84, 74, 83],
  ],
  [
    [14, 61, 94],
    [23, 43, 94],
    [42, 44, 94],
    [90, 56, 94],
  ],
  [
    [18, 85, 96],
    [46, 63, 96],
    [69, 46, 93],
    [84, 42, 58],
  ],
];

// kind, horizontal position, depth into the strip, size (all three as %).
type Plant = [number, number, number, number];
const designs: Plant[][] = [
  // A quiet bench under a broad canopy, with two low drifts of hydrangeas.
  [
    [0, 19, 24, 59],
    [7, 33, 49, 29],
    [14, 9, 46, 24],
    [2, 6, 65, 26],
    [2, 16, 71, 27],
    [3, 22, 83, 22],
    [6, 27, 84, 18],
    [14, 50, 38, 22],
    [2, 57, 50, 29],
    [2, 65, 42, 23],
    [3, 53, 75, 22],
    [3, 61, 80, 20],
    [0, 83, 24, 45],
    [14, 80, 42, 19],
    [2, 89, 56, 22],
    [2, 96, 47, 17],
  ],
  // A sunny flower border, with taller blooms behind the lower flowers.
  [
    [1, 69, 24, 51],
    [13, 9, 29, 41],
    [13, 19, 22, 48],
    [13, 26, 33, 35],
    [4, 5, 61, 26],
    [4, 17, 64, 27],
    [4, 27, 69, 26],
    [12, 13, 81, 21],
    [12, 22, 85, 20],
    [3, 44, 28, 24],
    [3, 51, 30, 25],
    [12, 49, 57, 30],
    [12, 59, 65, 27],
    [4, 55, 82, 23],
    [4, 63, 79, 20],
    [13, 83, 21, 31],
    [13, 92, 25, 35],
    [4, 84, 58, 22],
    [4, 95, 57, 21],
  ],
  // Stones follow an open centre line with a low border on either side.
  [
    [8, 15, 20, 51],
    [6, 6, 35, 21],
    [14, 22, 29, 19],
    [3, 30, 25, 20],
    [10, 77, 18, 48],
    [2, 66, 34, 20],
    [2, 74, 30, 20],
    [14, 91, 32, 19],
    [14, 11, 88, 21],
    [3, 18, 89, 20],
    [3, 27, 85, 22],
    [6, 38, 79, 20],
    [2, 53, 78, 22],
    [2, 62, 82, 20],
    ...Array.from(
      { length: 10 },
      (_, i): Plant => [17, 5 + 10 * i, 54 + 9 * Math.sin(i * 0.9), 16],
    ),
  ],
];

const titles = [
  ["수국 쉼터", "그늘 벤치", "숲 그늘", "창가 쉼터", "솔향 쉼터", "초록 그늘"],
  ["햇살 꽃밭", "분홍 꽃섬", "나비 화단", "꽃빛 창가", "둥근 꽃밭", "꽃구름"],
  ["단풍 돌길", "초록 산책길", "나무 사이로", "디딤돌 길", "오솔길", "솔숲 길"],
];

// Use ferns under the existing trees at the fence and pines on the rear walk.
const alternatives: Record<number, Record<number, number>> = {
  1: { 4: 12, 12: 3, 8: 0 },
  2: { 0: 14, 13: 11 },
  3: { 2: 12, 1: 9 },
  4: { 0: 10, 10: 0 },
  5: { 8: 1, 3: 14 },
};

function sample(mood: number, zone: number): Seat {
  const strip = strips[zone];
  const items = designs[mood].map(([kind, u, v, size]) => {
    // Alternate the direction of the composition for the reverse views.
    const t = [1, 3, 4].includes(zone) ? 100 - u : u;
    const x =
      strip[0][0] + ((strip[strip.length - 1][0] - strip[0][0]) * t) / 100;
    const i = strip.findIndex((point) => point[0] >= x);
    const [x0, b0, f0] = strip[i - 1],
      [x1, b1, f1] = strip[i];
    const k = (x - x0) / (x1 - x0);
    const back = b0 + (b1 - b0) * k,
      front = f0 + (f1 - f0) * k;
    const y = back + ((front - back) * v) / 100;
    const point = { x: x / 100, y: y / 100 };
    if (!onGround(zone, point))
      throw new Error("예시 정원의 배치 위치를 확인하세요.");
    const variant = alternatives[zone]?.[kind] ?? kind;
    return {
      ...point,
      kind: variant,
      size: (variant === 14 ? Math.min(29, size) : size) / 100,
    };
  });
  return {
    zone,
    seat: mood,
    nickname: titles[mood][zone],
    plan: { ...groundFrame, place: zone, mood, items },
  };
}
const seats = designs.flatMap((_, mood) =>
  tourNames.map((_, zone) => sample(mood, zone)),
);

export default function TeamPreview() {
  return (
    <main className={s.page}>
      <header className={s.header}>
        <div>
          <div className={s.brand}>
            <Link href="/">MOAKIT SCHOOL+</Link>
            <span>수업 예시</span>
          </div>
          <h1>모둠별 학교 정원 비교</h1>
          <p>같은 공간이 어떻게 달라지는지 예시 설계로 비교해 볼 수 있어요.</p>
        </div>
        <nav aria-label="정원 수업">
          <Link href="/student/bongsun-tour">직접 꾸미기</Link>
          <Link href="/teacher/campuses">
            교사 수업 준비 <span aria-hidden="true">→</span>
          </Link>
        </nav>
      </header>
      <TeamGardens seats={seats} demo />
    </main>
  );
}
