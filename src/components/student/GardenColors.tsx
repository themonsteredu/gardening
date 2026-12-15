"use client";

import { useEffect, useState } from "react";
import type { Plan } from "@/lib/florist";
import { analyzeGardenColors, type GardenColor } from "@/lib/garden-colors";
import s from "./GardenColors.module.css";

type Props = { plan: Plan; tour: boolean };
type Analysis = Props & { k: number; colors: GardenColor[] | null };

export function GardenColors({ plan, tour }: Props) {
  const [k, setK] = useState(3);
  const [analysis, setAnalysis] = useState<Analysis>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    function show(colors: GardenColor[] | null) {
      if (current) setAnalysis({ plan, tour, k, colors });
    }
    analyzeGardenColors(plan, tour, k).then(show, () => show(null));
    return () => {
      current = false;
    };
  }, [plan, tour, k, attempt]);
  const colors =
    analysis?.plan === plan && analysis.tour === tour && analysis.k === k
      ? analysis.colors
      : undefined;
  return (
    <section className={s.card} aria-label="AI 색 분석">
      <div className={s.head}>
        <div className={s.text}>
          <strong>AI 색 분석</strong>
          <span>내 재료에서 비슷한 색끼리 묶었어요.</span>
        </div>
        <div role="group" aria-label="대표 색 개수" className={s.choices}>
          {[3, 5].map((n) => (
            <button
              type="button"
              key={n}
              onClick={() => setK(n)}
              aria-pressed={k === n}
            >
              {n}색
            </button>
          ))}
        </div>
      </div>
      <div
        aria-live="polite"
        aria-atomic="true"
        aria-busy={colors === undefined}
      >
        {colors === undefined ? (
          <span className={s.notice}>재료의 색을 분석하고 있어요…</span>
        ) : colors === null ? (
          <div className={s.notice}>
            <span>재료의 색을 읽지 못했어요.</span>
            <button
              type="button"
              onClick={() => {
                setAnalysis(undefined);
                retry((n) => n + 1);
              }}
            >
              다시 분석
            </button>
          </div>
        ) : colors.length === 0 ? (
          <span className={s.notice}>정원에 재료를 먼저 놓아 주세요.</span>
        ) : (
          <ul className={s.palette}>
            {colors.map(({ hex, name, percent }, i) => (
              <li key={i} title={hex}>
                <span
                  className={s.swatch}
                  aria-hidden="true"
                  style={{ backgroundColor: hex }}
                />
                <span className={s.label}>
                  <b>{name}</b> <span>{percent}%</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
