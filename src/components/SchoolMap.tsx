"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import type { SchoolLayout } from "@/lib/school-layout";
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
function positionLabels(layout: SchoolLayout, w: number, h: number) {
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
  const pins = layout.sites.map((site, i) => {
    const text = assigned(layout, i);
    return {
      ...label(site.x, site.y, Math.max(46, 18 + text.length * 9), 46),
      text,
    };
  });
  const captions = layout.landmarks.map((l) =>
    label(l.x, l.y, Math.min(108, 10 + l.name.length * 14), 23),
  );
  return { pins, captions };
}

const steps: Record<string, Point> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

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
  const { w, h } = size;
  const { pins, captions } = positionLabels(layout, w, h);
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
    <section className={s.map} aria-label="학교 배치도">
      <div className={s.heading}>
        <strong>학교 배치도</strong>
        <span>{mapImage ? "올린 지도 위에 예상 위치를 표시했어요." : "사진으로 추정한 위치와 크기예요."}</span>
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
            {!mapImage && layout.landmarks.map((l, i) => (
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
