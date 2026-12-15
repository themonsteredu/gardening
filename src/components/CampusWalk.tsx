"use client";

import { useState, useRef, type ReactNode } from "react";
import { GardenOrbit } from "./GardenOrbit";
import { CampusLocator } from "./CampusLocator";
import {
  itemScale,
  groundSize,
  groundAsset,
  groundAnchor,
  isGroundPlan,
  officialPhoto,
  sceneUrl,
  tourHints,
  tourNames,
  tourSides,
  tourZones,
} from "@/lib/campus-tour";
import {
  asset,
  isTree,
  isGravel,
  quota,
  type Plan,
  type Seat,
} from "@/lib/florist";
import s from "./CampusWalk.module.css";
const letters = "ABCDEF";
const pct = (n: number) => n * 100 + "%";

export function PlantedItems({
  items,
  active = -1,
  grounded = false,
}: {
  items: Plan["items"];
  active?: number;
  grounded?: boolean;
}) {
  return items.map((item, i) => {
    const size = grounded ? groundSize(item) : itemScale(item);
    const yAnchor = grounded ? groundAnchor(item.kind) : 0.5;
    const gravel = isGravel(item.kind);
    return (
      <span
        className={s.plant}
        data-idx={i}
        data-gravel={gravel}
        data-tree={isTree(item.kind)}
        data-grounded={grounded}
        data-selected={active === i}
        key={i}
        style={{
          left: pct(item.x),
          top: pct(item.y),
          height: pct(size),
          width: grounded ? "auto" : pct(size),
          transform: "translate(-50%,-" + pct(yAnchor) + ")",
          zIndex: gravel ? 1 : 2 + Math.round(item.y * 1000),
        }}
      >
        <i
          data-kind={item.kind}
          style={
            {
              backgroundImage:
                "url(" + (grounded ? groundAsset : asset)(item.kind) + ")",
              "--base": pct(yAnchor),
              transformOrigin: "50% " + pct(yAnchor),
              transform: "rotate(" + (item.rotation ?? 0) + "deg)",
            } as React.CSSProperties
          }
        />
      </span>
    );
  });
}
export function CampusMap({
  place,
  pick,
}: {
  place: number;
  pick: (i: number) => void;
}) {
  return (
    <div className={s.locator}>
      <CampusLocator selected={place} onPick={pick} names={tourNames} compact />
      <div className={s.credit}>
        위성사진 기반 배치도 ·{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap
        </a>
      </div>
    </div>
  );
}
export function CampusWalk({
  place,
  onPick,
  counts,
  plan,
  children,
  compact = false,
  hideHints = false,
}: {
  place: number;
  onPick: (i: number) => void;
  counts?: number[];
  plan?: Plan;
  children?: ReactNode;
  compact?: boolean;
  hideHints?: boolean;
}) {
  const original = place === -1;
  const [failed, fail] = useState<string>();
  const start = useRef<[number, number] | null>(null);
  const scene = original ? officialPhoto : sceneUrl(place);
  const z = plan && isGroundPlan(plan) ? plan : tourZones[place];
  const pick = (i: number) => {
    onPick((i + 6) % 6);
  };
  const container = useRef<HTMLDivElement>(null);
  const reveal = (i: number) => {
    pick(i);
    if (
      container.current &&
      container.current.getBoundingClientRect().top < -60
    ) {
      container.current.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  };
  return (
    <div ref={container} className={s.walk} data-compact={compact}>
      <div className={s.pictures}>
        <div
          className={s.hero}
          data-real={original}
          onTouchStart={(e) => {
            const t = e.touches[0];
            start.current =
              e.touches.length === 1 ? [t.clientX, t.clientY] : null;
          }}
          onTouchEnd={(e) => {
            if (!start.current) return;
            const t = e.changedTouches[0],
              dx = t.clientX - start.current[0],
              dy = t.clientY - start.current[1];
            start.current = null;
            if (Math.abs(dx) > 55 && Math.abs(dx) > 2 * Math.abs(dy))
              pick(original ? (dx < 0 ? 0 : 5) : place + (dx < 0 ? 1 : -1));
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={scene}
            src={scene}
            fetchPriority="high"
            alt={
              original
                ? "봉선중학교 홈페이지 전경 사진"
                : tourNames[place] + " AI 예상 공간"
            }
            draggable={false}
            onError={() => fail(scene)}
            onLoad={() => fail(undefined)}
          />
          {!original && plan && plan.place === place && (
            <div
              className={s.layer}
              style={{
                left: pct(z.x),
                top: pct(z.y),
                width: pct(z.w),
                height: pct(z.h),
              }}
            >
              <PlantedItems grounded={isGroundPlan(plan)} items={plan.items} />
            </div>
          )}
          <div className={s.tag}>
            {original ? "학교 전경 사진" : "AI 예상 공간"}
          </div>
          <button
            className={s.real}
            type="button"
            onClick={() => onPick(original ? 4 : -1)}
          >
            {original ? "본관 뒤로 가기　→" : "실제 전경 보기"}
          </button>
          {failed === scene && (
            <div className={s.fail} role="alert">
              사진을 불러올 수 없어요. 연결을 확인해 주세요.
            </div>
          )}
          {!original &&
            [-1, 1].map((dir) => (
              <button
                key={dir}
                type="button"
                className={s.arrow}
                data-next={dir > 0}
                aria-label={dir > 0 ? "다음 장소" : "이전 장소"}
                onClick={() => pick(place + dir)}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 20 20"
                  fill="none"
                  aria-hidden
                >
                  <path
                    d={dir > 0 ? "M7 3L14 10L7 17" : "M13 3L6 10L13 17"}
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            ))}
        </div>
        <div className={s.caption} aria-live="polite">
          <strong>
            {original
              ? "봉선중학교 전경"
              : letters[place] + "　" + tourNames[place]}
          </strong>
          <small>
            {original
              ? "운동장에서 본 본관"
              : tourSides[place] + "　·　" + (place + 1) + " / 6"}
          </small>
        </div>
        <nav className={s.film} aria-label="여섯 장소 둘러보기">
          {tourNames.map((name, i) => (
            <button
              key={name}
              type="button"
              aria-pressed={!original && place === i}
              onClick={() => pick(i)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sceneUrl(i)} alt="" draggable={false} />
              <span>{letters[i]}</span>
              <b>{name}</b>
              {counts && (
                <small>
                  {counts[i] >= quota
                    ? "마감"
                    : counts[i] + " / " + quota + "명"}
                </small>
              )}
            </button>
          ))}
        </nav>
        {!hideHints && (
          <p className={s.hint}>
            {original
              ? "사진 왼쪽 체육관이 지도에서는 오른쪽에 있어요. 본관 뒤편의 E와 F도 찾아보세요."
              : tourHints[place]}
          </p>
        )}
      </div>
      <div className={s.tools}>
        <div className={s.heading}>
          <strong>봉선중학교</strong>
          <small>지도를 눌러 이동해요</small>
        </div>
        <CampusMap place={place} pick={reveal} />
        {children}
      </div>
    </div>
  );
}
export function TeacherWalk() {
  const [place, pick] = useState(-1);
  return (
    <div className={s.teacher}>
      <GardenOrbit options={() => []} initial={place} />
      <CampusWalk compact place={place} onPick={pick} hideHints />
      <p>
        학교 전경과 위성사진을 바탕으로 AI가 여섯 곳의 모습을 상상했어요. 화단과
        통로는 실제와 다를 수 있어요.
      </p>
    </div>
  );
}
export function TourGallery({
  seats,
  error,
}: {
  seats: Seat[];
  error: string;
}) {
  const [place, pick] = useState(0);
  const [selected, choose] = useState<Record<number, number>>({});
  const group = seats.filter((v) => v.zone === place);
  const current =
    group.find((v) => v.seat === selected[place] && v.plan) ??
    group.find((v) => v.plan);
  return (
    <section className={s.gallery}>
      <h3>
        우리 반 정원 · {seats.filter((v) => v.plan).length}명 완성 /{" "}
        {seats.length}명 참여
      </h3>
      <GardenOrbit
        initial={place}
        options={() =>
          seats
            .flatMap((v) =>
              v.plan
                ? [
                    {
                      name: v.nickname,
                      plan: v.plan,
                      priority: v.seat === selected[v.zone] ? 1 : 0,
                    },
                  ]
                : [],
            )
            .sort((a, b) => b.priority - a.priority)
        }
      />
      {error && <p role="alert">{error}</p>}
      <CampusWalk
        compact
        place={place}
        onPick={pick}
        plan={current?.plan}
        counts={tourZones.map(
          (_, i) => seats.filter((v) => v.zone === i).length,
        )}
        hideHints
      />
      <p>
        {place < 0
          ? "지도에서 친구의 설계를 볼 장소를 골라 주세요."
          : current
            ? current.nickname +
              "의 배치 · 친구 이름을 눌러 같은 공간의 다른 설계를 살펴보세요."
            : "이 장소에 완성된 설계가 아직 없어요."}
      </p>
      {group.map((v) => (
        <button
          key={v.seat}
          type="button"
          disabled={!v.plan}
          aria-pressed={current?.seat === v.seat}
          onClick={() => choose({ ...selected, [place]: v.seat })}
        >
          {v.nickname}
          {!v.plan && " · 진행 중"}
        </button>
      ))}
    </section>
  );
}
