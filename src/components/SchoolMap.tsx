"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import type { SchoolLayout } from "@/lib/school-layout";
import { isGardenScene } from "@/lib/scene-packs";
import { campusBorder, field, footprints, treeFoot, type XZ } from "@/lib/boseong-layout";
import { approach, publicWay, street } from "@/lib/boseong-site";
import s from "./SchoolMap.module.css";

type Props = {
  layout: SchoolLayout;
  active: number;
  onSelect: (site: number) => void;
  onMove?: (site: number, x: number, y: number) => void;
  disabled?: boolean;
};

type Point = { x: number; y: number };
type Label = Point & { width: number; height: number };
const pct = (v: number) => v * 100 + "%";
const bound = (v: number, max = 1) => Math.min(max, Math.max(0, v));
const certainty = {
  matched: "단서 일치",
  estimated: "위치 추정",
  unknown: "위치 미확인",
  teacher: "교사 지정",
};

function assigned(layout: SchoolLayout, i: number) {
  const ids = layout.assignments.flatMap((v, k) =>
    v === i ? ["ABCDEF"[k]] : [],
  );
  return ids.length > 2 && "ABCDEF".includes(ids.join(""))
    ? ids[0] + "–" + ids[ids.length - 1]
    : ids.join("·") || String(i + 1);
}

// Move crowded labels, never the underlying points. Leader lines retain the
// true relative position even if two photos share the same estimated place.
function positionLabels(layout: SchoolLayout, w: number, h: number, keepLandmarks: boolean) {
  const used: Label[] = [];
  function label(x: number, y: number, width: number, height: number) {
    const cx = x * w,
      cy = y * h;
    function fit(px: number, py: number) {
      return {
        x: bound(px - width / 2, w - width) + width / 2,
        y: bound(py - height / 2, h - height) + height / 2,
        width,
        height,
      };
    }
    const base = fit(cx, cy);
    for (let r = 0; r < 200; r += 10) {
      for (let a = 0; a < 16; a++) {
        const theta = (a * Math.PI) / 8;
        const p = fit(
          base.x + r * Math.cos(theta),
          base.y + r * Math.sin(theta),
        );
        if (
          !used.some(
            (q) =>
              Math.abs(p.x - q.x) < (width + q.width) / 2 + 3 &&
              Math.abs(p.y - q.y) < (height + q.height) / 2 + 3,
          )
        ) {
          used.push(p);
          return p;
        }
      }
    }
    return base;
  }
  const namePlaces = () => layout.landmarks.map((l) =>
    label(l.x, l.y, Math.min(108, 10 + l.name.length * 14), 23),
  );
  const fixed = keepLandmarks ? namePlaces() : undefined;
  const pins = layout.sites.map((site, i) => {
    const text = assigned(layout, i);
    return {
      ...label(site.x, site.y, Math.max(46, 18 + text.length * 9), 46),
      text,
    };
  });
  const captions = fixed ?? namePlaces();
  return { pins, captions };
}

const steps: Record<string, Point> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

const polygon = (positions: XZ[]) => positions.map(p => p.join(",")).join(" ");

// The board and the pin layer use the same projected 600 × 600 square.
function BoseongPlan() {
  return (
    <svg className={s.plan} viewBox="0 0 600 600" role="img"
      aria-label="보성초등학교 배치도. 북쪽의 본관과 후관, 운동장 서쪽 체육관, 남동쪽 진입로">
      <g strokeLinejoin="round">
        <polyline points={polygon(street)} stroke="#fff" strokeWidth="18" fill="none" />
        <polyline points={polygon(publicWay)} stroke="#fff" strokeWidth="18" fill="none" />
        <polygon points={polygon(campusBorder)} fill="#b6ccb1" stroke="#7d9d80" strokeWidth="3" />
        <path d="M91 94 L151 66 L303 78 L311 121 L524 141 L515 373
          L372 544 L203 376 L195 190 L108 162 Z" fill="#f5f0e1" />
        <path d="M118 176 L191 144 L196 198 L238 383 L135 282 Z M340 380 L478 347 L370 498 Z"
          fill="#c5d8b5" />
        <polyline points={polygon(approach)} stroke="#fff" strokeWidth="15" fill="none" />
        <path d="M185 123 L519 123 M185 123 L92 140 M190 187 L139 223 L201 353"
          fill="none" stroke="#fff" strokeWidth="15" strokeLinecap="round" />
        <path d="M330 435 L465 408 L480 429 L354 462 Z" fill="#abbaaf" stroke="#fff" strokeWidth="2" />
        <polygon points={polygon(field)} fill="#6d9ebf" stroke="#7295a6" strokeWidth="2" />
        <g transform="translate(397.2 305.7) rotate(-10)">
          <rect x="-81" y="-49" width="162" height="98" rx="49" fill="#ba5d51" />
          <rect x="-68" y="-36" width="136" height="72" rx="36" fill="#f2d5a5" stroke="#ffead1" strokeWidth="1.2" />
        </g>
        {Object.entries(footprints).map(([name, shape]) => (
          <g key={name}>
            <polygon points={polygon(shape)} transform="translate(0,5)" fill="#506f6940" />
            <polygon points={polygon(shape)}
              fill={name === "gym" ? "#8dbadd" : name === "main" || name === "east" ? "#819caa" : "#c2cfce"}
              stroke="#48646c" strokeWidth="2.5" />
          </g>
        ))}
        <circle cx={treeFoot[0]} cy={treeFoot[1]} r="19" fill="#538461" stroke="#447557" strokeWidth="2" />
      </g>
    </svg>
  );
}

export function SchoolMap({
  layout,
  active,
  onSelect,
  onMove,
  disabled,
}: Props) {
  const board = useRef<HTMLDivElement>(null);
  const hint = useId();
  const dragged = useRef(false);
  const [size, resize] = useState({ w: 480, h: 262 });
  const start = useRef<{
    id: number;
    site: number;
    x: number;
    y: number;
    dx: number;
    dy: number;
  } | null>(null);
  const [drag, preview] = useState<(Point & { site: number }) | null>(null);
  useEffect(() => {
    const el = board.current;
    if (!el) return;
    const observer = new ResizeObserver(([{ contentRect: r }]) => {
      if (r.width && r.height) resize({ w: r.width, h: r.height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const mapImage = layout.mapPhoto === undefined ? undefined : layout.views[layout.mapPhoto]?.image;
  const practiceMap = layout.mapPhoto === undefined && layout.northUp &&
    layout.views.length === 6 && layout.views.every(v => isGardenScene(v.image));
  const { w, h } = size;
  const { pins, captions } = positionLabels(layout, w, h, practiceMap);
  const movable = !!onMove && !disabled;
  const selected = layout.sites[active];

  function begin(e: PointerEvent<HTMLElement>, site: number) {
    if (!movable || !e.isPrimary || e.button !== 0 || start.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    dragged.current = false;
    start.current = {
      id: e.pointerId,
      site,
      x: e.clientX,
      y: e.clientY,
      dx: site < 0 ? 0 : e.clientX - r.left - r.width / 2,
      dy: site < 0 ? 0 : e.clientY - r.top - r.height / 2,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function cancel(e: PointerEvent) {
    if (start.current?.id !== e.pointerId) return;
    start.current = null;
    preview(null);
  }

  function track(e: PointerEvent, done: boolean) {
    const first = start.current;
    if (!first || first.id !== e.pointerId || !board.current) return;
    const moved = Math.hypot(first.x - e.clientX, first.y - e.clientY) >= 4;
    const r = board.current.getBoundingClientRect();
    const x = bound((e.clientX - r.left - first.dx) / r.width);
    const y = bound((e.clientY - r.top - first.dy) / r.height);
    if (!done) {
      if (first.site >= 0 && moved) preview({ site: first.site, x, y });
      return;
    }
    cancel(e);
    if (!movable) return;
    if (first.site < 0) {
      if (selected && !moved) onMove?.(active, x, y);
    } else if (moved) {
      dragged.current = true;
      if (active !== first.site) onSelect(first.site);
      onMove?.(first.site, x, y);
    }
  }

  return (
    <section className={s.map} data-boseong-plan={practiceMap} aria-label="학교 배치도">
      <div className={s.heading}>
        <strong>학교 배치도</strong>
        <span>{practiceMap ? "A~F는 정원을 제안할 자리예요." : mapImage ? "올린 지도 위에 예상 위치를 표시했어요." : "사진으로 추정한 위치와 크기예요."}</span>
        {layout.northUp && <b>↑ 북쪽</b>}
      </div>
      <div className={s.content}>
        <div className={s.paper} data-image={!!mapImage} data-place={movable && !!selected}>
          <div
            className={s.board}
            ref={board}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget && selected) begin(e, -1);
            }}
            onPointerMove={(e) => track(e, false)}
            onPointerUp={(e) => track(e, true)}
            onPointerCancel={cancel}
            onLostPointerCapture={cancel}
          >
            {mapImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={s.baseMap} alt="등록한 학교 지도" src={mapImage} draggable={false} />
            )}
            {practiceMap && <BoseongPlan />}
            {!mapImage && !practiceMap && layout.landmarks.map((l, i) => (
              <span
                key={i}
                className={s.footprint}
                data-kind={l.kind}
                aria-hidden="true"
                style={{
                  left: pct(l.x),
                  top: pct(l.y),
                  width: pct(l.w),
                  height: pct(l.h),
                }}
              />
            ))}
            <svg className={s.lines} aria-hidden="true">
              {[...pins, ...captions].map((p, i) => {
                const isPin = i < pins.length;
                const source = isPin
                  ? layout.sites[i]
                  : layout.landmarks[i - pins.length];
                const x = source.x * w,
                  y = source.y * h;
                if (
                  Math.abs(x - p.x) < p.width / 2 - 2 &&
                  Math.abs(y - p.y) < p.height / 2 - 2
                )
                  return null;
                return (
                  <g key={i} opacity={isPin ? 1 : 0.65}>
                    <line
                      x1={x}
                      y1={y}
                      x2={p.x}
                      y2={p.y}
                      strokeWidth={isPin ? 1.6 : 1}
                    />
                    <circle cx={x} cy={y} r={isPin ? 3 : 2} />
                  </g>
                );
              })}
            </svg>
            {captions.map((p, i) => (
              <span
                key={i}
                className={s.caption}
                style={{ left: p.x, top: p.y, maxWidth: p.width }}
              >
                {layout.landmarks[i].name}
              </span>
            ))}
            {pins.map((p, i) => {
              const site = layout.sites[i],
                moving = drag?.site === i;
              return (
                <button
                  type="button"
                  key={i}
                  className={s.pin}
                  aria-label={
                    p.text + " " + site.name + " · " + certainty[site.certainty]
                  }
                  aria-pressed={i === active}
                  aria-describedby={movable ? hint : undefined}
                  disabled={disabled}
                  data-movable={movable}
                  data-moving={moving}
                  data-unconfirmed={site.certainty === "unknown"}
                  style={{
                    left: moving ? pct(drag.x) : p.x,
                    top: moving ? pct(drag.y) : p.y,
                    width: p.width,
                  }}
                  onPointerDown={(e) => begin(e, i)}
                  onClick={(e) => {
                    if (!movable || !dragged.current || !e.detail) onSelect(i);
                  }}
                  onKeyDown={(e) => {
                    if (!movable || !Object.hasOwn(steps, e.key)) return;
                    e.preventDefault();
                    const step = steps[e.key],
                      distance = e.shiftKey ? 0.1 : 0.02;
                    if (active !== i) onSelect(i);
                    onMove?.(
                      i,
                      bound(site.x + step.x * distance),
                      bound(site.y + step.y * distance),
                    );
                  }}
                >
                  <span>{p.text}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className={s.list}>
          {layout.sites.map((site, i) => {
            const image = layout.views[site.photos[0]]?.image;
            return (
              <button
                type="button"
                key={i}
                className={s.site}
                aria-pressed={active === i}
                disabled={disabled}
                onClick={() => onSelect(i)}
              >
                {image && (
                  <Image
                    unoptimized
                    width={52}
                    height={48}
                    alt=""
                    src={image}
                    draggable={false}
                  />
                )}
                <span>
                  <strong>
                    {pins[i].text}　{site.name}
                  </strong>
                  <small>
                    <span className={s.photoWord}>사진 </span>
                    {site.photos.length}장 ·{" "}
                    <span data-warn={site.certainty === "unknown"}>
                      {certainty[site.certainty]}
                    </span>
                  </small>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {practiceMap && (
        <a className={s.credit} href="https://www.openstreetmap.org/copyright"
          target="_blank" rel="noopener noreferrer">© OpenStreetMap 기여자</a>
      )}
      {movable && (
        <div className={s.hint} id={hint}>
          핀을 끌거나 장소를 고른 뒤 지도를 눌러 옮기세요. 핀에서 방향키로도
          움직일 수 있어요.
          <span className={s.hidden} aria-live="polite">
            {selected &&
              selected.name +
                " 가로 " +
                Math.round(selected.x * 100) +
                "% 세로 " +
                Math.round(selected.y * 100) +
                "%"}
          </span>
        </div>
      )}
    </section>
  );
}
