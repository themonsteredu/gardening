"use client";

import { useState, useRef, type ReactNode } from "react";
import { PhotoSphere } from "./PhotoSphere";
import { GardenOrbit } from "./GardenOrbit";
import { CampusLocator } from "./CampusLocator";
import {
  itemScale,
  groundSize,
  groundAsset,
  groundAnchor,
  officialPhoto,
  sceneUrl,
  tourHints,
  tourNames,
  tourSides,
} from "@/lib/campus-tour";
import { asset, isTree, isGravel, type Plan, type Seat } from "@/lib/florist";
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
  initialAngle = 0,
  onPick,
  members,
  children,
  compact = false,
  hideHints = false,
}: {
  place: number;
  initialAngle?: number;
  onPick: (i: number) => void;
  members?: Seat[];
  children?: ReactNode;
  compact?: boolean;
  hideHints?: boolean;
}) {
  const original = place === -1;
  const [failed, fail] = useState<string>();
  const start = useRef<[number, number] | null>(null);
  const scene = officialPhoto;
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
        {!original ? (
          <PhotoSphere
            key={place}
            place={place}
            initialAngle={initialAngle}
            onReturn={() => onPick(-1)}
          />
        ) : (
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
                pick(dx < 0 ? 0 : 5);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={scene}
              src={scene}
              fetchPriority="high"
              alt="봉선중학교 홈페이지 전경 사진"
              draggable={false}
              onError={() => fail(scene)}
              onLoad={() => fail(undefined)}
            />
            <div className={s.tag}>학교 전경 사진</div>
            <button className={s.real} type="button" onClick={() => onPick(4)}>
              본관 뒤로 가기　→
            </button>
            {failed === scene && (
              <div className={s.fail} role="alert">
                사진을 불러올 수 없어요. 연결을 확인해 주세요.
              </div>
            )}
          </div>
        )}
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
          {tourNames.map((name, i) => {
            const member = members?.find((v) => v.zone === i);
            return (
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
                {members && (
                  <small data-reserved={!!member && !member.mine}>
                    {member?.mine
                      ? "내 구역"
                      : member
                        ? member.nickname + " 담당"
                        : "선택 가능"}
                  </small>
                )}
              </button>
            );
          })}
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
