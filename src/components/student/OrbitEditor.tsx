"use client";

import {
  useEffect,
  useImperativeHandle,
  type Ref,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import {
  bedAngle,
  bedElevation,
  frontAngle,
  frontElevation,
  schoolView,
} from "@/lib/garden-photo-view";
import { OrbitSurface } from "@/components/GardenOrbit";
import { expandPlan, groundFrame, tourNames } from "@/lib/campus-tour";
import {
  defaultSize,
  isGravel,
  palette,
  removeItem,
  type Plan,
  type Point,
} from "@/lib/florist";
import {
  centerOfBed,
  gardenBeds,
  isCutaway,
  mapGarden,
  normalizeAngle,
  projectOrbit,
} from "@/lib/garden-orbit";
import {
  bedPolygon,
  hitOrbitItem,
  orbitToGarden,
} from "@/lib/garden-orbit-edit";
import s from "./OrbitEditor.module.css";

export type OrbitTools = {
  drop: (kind: number, point: { clientX: number; clientY: number }) => void;
};
type Props = {
  ref: Ref<OrbitTools>;
  plan: Plan;
  others: Plan[];
  kind: number;
  active: number;
  width: number;
  erase: boolean;
  shared: boolean;
  overview: boolean;
  busy: boolean;
  rotateOnly: boolean;
  free: (value: boolean) => void;
  onZone: (place: number) => void;
  onEdit: (plan: Plan, active: number) => void;
  onSelect: (index: number) => void;
  onError: (message: string) => void;
  onErased: () => void;
};
type Drag = {
  id: number;
  start: Point;
  angle: number;
  pitch: number;
  moved: boolean;
  source: Plan;
  index: number;
  anchor?: Point;
  stroke?: { last: Point; id: number; before: Plan };
};
const letters = "ABCDEF";
const bound = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));

const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);

export function OrbitEditor({
  ref,
  plan,
  others,
  active,
  kind,
  width,
  erase,
  shared,
  overview,
  busy,
  rotateOnly,
  free,
  onEdit,
  onSelect,
  onError,
  onZone,
  onErased,
}: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const [dimensions, resize] = useState([0, 0, 1]);
  const [perspective, setPerspective] = useState(false);
  const [whole, setWhole] = useState(overview);
  const [angle, rotate] = useState(
    overview ? frontAngle : bedAngle(plan.place),
  );
  const [pitch, tilt] = useState(
    overview ? frontElevation : bedElevation(plan.place),
  );
  const [zoom, scale] = useState(1);
  const [showPins, pins] = useState(true);

  const [w, h, ratio] = dimensions;
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Drag | null>(null);
  const pinch = useRef<{ start: number; zoom: number } | null>(null);
  const view = useMemo(
    () =>
      schoolView(
        w,
        h,
        angle,
        pitch,
        zoom,
        whole ? -1 : plan.place,
        perspective,
      ),
    [w, h, angle, pitch, zoom, whole, plan.place, perspective],
  );
  // A projected back garden must not look like it is painted on a front wall.
  const hidden = useMemo(
    () =>
      gardenBeds.map(
        (_, i) =>
          whole &&
          (["main", "annex", "gym", "link", "canopy"] as const).some((block) =>
            isCutaway({ ...view, editBed: i }, block),
          ),
      ),
    [whole, view],
  );
  const plans = useMemo(() => {
    const list: Plan[] = [];
    for (const p of others)
      if (p.place !== plan.place && !list[p.place])
        list[p.place] = expandPlan(p);
    list[plan.place] = plan;
    return list;
  }, [others, plan]);
  const items = useMemo(() => plans.flatMap((p) => mapGarden(p)), [plans]);
  const placed = useMemo(() => mapGarden(plan), [plan]);
  const chosen = placed[active];
  const root = chosen && projectOrbit(view, chosen.x, 1.1, chosen.z);
  const painting = isGravel(kind);
  useEffect(() => {
    const area = stage.current!;
    function measure() {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.75);
      resize([
        Math.round(area.clientWidth * ratio),
        Math.round(area.clientHeight * ratio),
        ratio,
      ]);
    }
    function start(event: TouchEvent) {
      if (
        event.cancelable &&
        event.target instanceof Element &&
        !event.target.closest("button")
      )
        event.preventDefault();
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    area.addEventListener("touchstart", start, { passive: false });
    return () => {
      observer.disconnect();
      area.removeEventListener("touchstart", start);
    };
  }, []);
  function inspect(i: number) {
    gesture.current = null;
    pinch.current = null;
    pointers.current.clear();
    const overview = i < 0;
    if (!overview && i !== plan.place) {
      if (shared) {
        onError("수업에서는 내 구역만 꾸밀 수 있어요.");
        return;
      }
      onZone(i);
    }
    onError("");
    setWhole(overview);
    scale(1);
    const rear = plan.place >= 3;
    rotate(overview ? (rear ? 162 : frontAngle) : bedAngle(i));
    tilt(overview ? (rear ? 70 : frontElevation) : bedElevation(i));
  }
  function toPixel(pos: { clientX: number; clientY: number }): Point {
    const r = stage.current!.getBoundingClientRect();
    return {
      x: ((pos.clientX - r.left) * w) / r.width,
      y: ((pos.clientY - r.top) * h) / r.height,
    };
  }
  function areaAt(pt: Point) {
    if (!hidden[plan.place] && orbitToGarden(view, plan.place, pt)) return plan;
    if (!whole || shared) return null;
    const place = gardenBeds.findIndex(
      (_, i) => !hidden[i] && !!orbitToGarden(view, i, pt),
    );
    if (place < 0) return null;
    return (
      plans[place] ?? { ...groundFrame, place, mood: plan.mood, items: [] }
    );
  }
  function add(source: Plan, pt: Point, k: number) {
    const pos = orbitToGarden(view, source.place, pt);
    if (!pos) return;
    const item = {
      ...pos,
      kind: k,
      size: isGravel(k) ? width : defaultSize(k),
    };
    onEdit(
      { ...source, items: [...source.items, item] },
      isGravel(k) ? -1 : source.items.length,
    );
  }
  useImperativeHandle(ref, () => ({
    drop(id, point) {
      if (busy || !stage.current || !w || !h || !palette[id]) return;
      const bounds = stage.current.getBoundingClientRect();
      if (
        point.clientX < bounds.left ||
        point.clientX > bounds.right ||
        point.clientY < bounds.top ||
        point.clientY > bounds.bottom
      )
        return;
      const pt = toPixel(point),
        source = areaAt(pt);
      if (source) add(source, pt, id);
      else onError("화단 안에 재료를 놓아 주세요.");
    },
  }));
  function hit(pt: Point, gravel: boolean, source: Plan) {
    if (hidden[source.place]) return -1;
    return hitOrbitItem(view, source, pt, ratio * (whole ? 5 : 10), gravel);
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (busy || e.button > 0 || (e.target as HTMLElement).closest("button"))
      return;
    const pt = toPixel(e);
    if (!w || !h) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, pt);
    if (pointers.current.size > 1) {
      const [a, b] = pointers.current.values();
      const g = gesture.current;
      if (g?.stroke) onEdit(g.stroke.before, -1);
      gesture.current = null;
      pinch.current = { start: Math.max(1, distance(a, b)), zoom };
      return;
    }
    if (!e.isPrimary) return;
    onError("");
    const source = areaAt(pt) ?? plan;
    const g: Drag = {
      id: e.pointerId,
      start: pt,
      angle,
      pitch,
      moved: false,
      index: -1,
      source,
    };
    gesture.current = g;
    if (rotateOnly) return;
    if (painting) {
      if (
        erase ||
        hidden[source.place] ||
        !orbitToGarden(view, source.place, pt)
      )
        return;
      const id =
        source.items.reduce((n, p) => Math.max(p.stroke ?? 0, n), 0) + 1;
      const pos = orbitToGarden(view, source.place, pt)!;
      g.stroke = { id, last: pt, before: source };
      g.source = {
        ...source,
        items: [...source.items, { kind, size: width, ...pos, stroke: id }],
      };
      onEdit(g.source, -1);
      return;
    }
    let index = hit(pt, false, source);
    if (index < 0 && whole && !shared) {
      for (const p of plans) {
        if (!p || p.place === source.place) continue;
        index = hit(pt, false, p);
        if (index >= 0) {
          g.source = p;
          break;
        }
      }
    }
    if (index >= 0) {
      const mark = mapGarden(g.source)[index];
      g.anchor = projectOrbit(view, mark.x, 1.1, mark.z);
      g.index = index;
      if (g.source.place !== plan.place) onEdit(g.source, index);
      else onSelect(index);
    }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    const pt = toPixel(e);
    pointers.current.set(e.pointerId, pt);
    if (pinch.current && pointers.current.size >= 2) {
      const [a, b] = pointers.current.values();
      scale(
        bound(
          (pinch.current.zoom * distance(a, b)) / pinch.current.start,
          0.58,
          3,
        ),
      );
      return;
    }
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = pt.x - g.start.x,
      dy = pt.y - g.start.y;
    if (distance(pt, g.start) > 5 * ratio) g.moved = true;
    if (g.stroke) {
      const previous = g.stroke.last;
      const length = distance(pt, previous);
      const [brush] = mapGarden({
        ...g.source,
        items: g.source.items.slice(-1),
      });
      const gap = Math.max(
        1.5,
        brush.size * view.scale * 0.2 * Math.sin((pitch * Math.PI) / 180),
      );
      if (length < gap) return;
      const steps = Math.ceil(Math.min(length, Math.hypot(w, h)) / gap);
      const marks = [];
      for (let j = 1; j <= steps; j++) {
        const sample = {
          x: previous.x + ((pt.x - previous.x) * j) / steps,
          y: previous.y + ((pt.y - previous.y) * j) / steps,
        };
        const pos = orbitToGarden(view, g.source.place, sample);
        if (pos) marks.push({ ...pos, kind, size: width, stroke: g.stroke.id });
      }
      g.stroke.last = pt;
      if (marks.length) {
        g.source = { ...g.source, items: g.source.items.concat(marks) };
        onEdit(g.source, -1);
      }
      return;
    }
    if (!g.moved) return;
    if (g.anchor) {
      const pos = orbitToGarden(
        view,
        g.source.place,
        { x: g.anchor.x + dx, y: g.anchor.y + dy },
        true,
      );
      if (pos)
        onEdit(
          {
            ...g.source,
            items: g.source.items.map((it, i) =>
              i === g.index ? { ...it, ...pos } : it,
            ),
          },
          g.index,
        );
    } else {
      rotate(normalizeAngle(g.angle + (360 * dx) / w));
      tilt(bound(g.pitch + (86 * dy) / h, 16, 85));
    }
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    const g = gesture.current;
    const ending = e.type === "pointerup";
    if (ending && g && g.id === e.pointerId) move(e);
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    if (!ending || g.moved || g.index >= 0 || g.stroke || rotateOnly) return;
    if (painting && erase) {
      const index = hit(g.start, true, g.source);
      if (index >= 0) {
        onEdit({ ...g.source, items: removeItem(g.source.items, index) }, -1);
        onErased();
      } else onError("지울 자갈길을 눌러 주세요.");
      return;
    }
    const target = areaAt(g.start);
    if (!target) {
      onSelect(-1);
      onError(
        whole
          ? "A~F에서 꾸밀 곳을 고르거나 화단을 눌러 보세요."
          : "테두리 안에 놓아 주세요. 빈 곳을 끌면 학교가 돌아가요.",
      );
      return;
    }
    add(target, g.start, kind);
  }
  const hint = rotateOnly
    ? "화면을 끌어 학교를 돌려 보세요. 다시 꾸미려면 ‘배치’를 눌러요."
    : painting
      ? erase
        ? "지울 자갈길을 누르세요."
        : "화단을 쓸어 자갈길을 그려요. 밖을 끌면 학교가 돌아가요."
      : "화단을 누르거나 재료를 끌어다 놓아요. 빈 곳을 끌면 학교가 돌아가요.";
  return (
    <div className={s.studio}>
      <div className={s.toolbar}>
        <div role="group" aria-label="3D 조작">
          <button
            type="button"
            aria-pressed={!rotateOnly}
            onClick={() => free(false)}
          >
            배치
          </button>
          <button
            type="button"
            aria-pressed={rotateOnly}
            onClick={() => free(true)}
          >
            회전만
          </button>
        </div>
        <div role="group" aria-label="보는 범위">
          <button
            type="button"
            aria-pressed={!whole}
            onClick={() => inspect(plan.place)}
          >
            내 화단
          </button>
          <button
            type="button"
            aria-pressed={whole}
            onClick={() => inspect(-1)}
          >
            학교 전체
          </button>
        </div>
        {!shared && (
          <select
            aria-label="꾸밀 구역 선택"
            value={plan.place}
            onChange={(e) => inspect(+e.target.value)}
          >
            {tourNames.map((name, i) => (
              <option key={i} value={i}>
                {letters[i]} · {name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div
        className={s.stage}
        data-orbit-edit="true"
        data-place={plan.place}
        data-angle={Math.round(view.angle)}
        data-whole={whole}
        data-rotate={rotateOnly}
        ref={stage}
        role="group"
        aria-label="학교 360° 정원 꾸미기"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            rotate(normalizeAngle(angle + (e.key === "ArrowLeft" ? -10 : 10)));
          } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            tilt(bound(pitch + (e.key === "ArrowUp" ? 5 : -5), 16, 85));
          }
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      >
        <OrbitSurface
          setPerspective={setPerspective}
          view={view}
          items={items}
          editablePlace={rotateOnly || whole ? undefined : plan.place}
        />
        {w > 0 && h > 0 && !rotateOnly && (
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${w} ${h}`}
            preserveAspectRatio="none"
            className={s.guide}
            data-planted={plan.items.length > 0}
          >
            {gardenBeds.map((_, i) =>
              !hidden[i] && (i === plan.place || (whole && !shared)) ? (
                <polygon
                  key={i}
                  data-bed={i}
                  data-current={i === plan.place}
                  points={bedPolygon(view, i)
                    .map((p) => [p.x, p.y].join(","))
                    .join(" ")}
                  vectorEffect="non-scaling-stroke"
                />
              ) : null,
            )}
            {chosen && root && !hidden[plan.place] && (
              <g
                data-selection={active}
                transform={`translate(${root.x} ${root.y})`}
              >
                <ellipse
                  rx={Math.max(11 * ratio, chosen.size * root.scale * 0.32)}
                  ry={Math.max(6 * ratio, chosen.size * root.scale * 0.1)}
                  fill="none"
                  stroke="#fff"
                  strokeWidth={4 * ratio}
                />
                <ellipse
                  rx={Math.max(11 * ratio, chosen.size * root.scale * 0.32)}
                  ry={Math.max(6 * ratio, chosen.size * root.scale * 0.1)}
                  fill="none"
                  stroke="#006046"
                  strokeWidth={2 * ratio}
                />
                <circle
                  r={4 * ratio}
                  fill="#006046"
                  stroke="white"
                  strokeWidth={1.5 * ratio}
                />
              </g>
            )}
          </svg>
        )}
        {whole &&
          showPins &&
          w > 0 &&
          h > 0 &&
          tourNames.map((n, i) => {
            if (shared && i !== plan.place) return null;
            const p = centerOfBed(i),
              pos = projectOrbit(view, p.x, 1.1, p.z);
            // Keep the planting point free even on small screens.
            const pinCenter =
              pos.y > 60 * ratio ? pos.y - 38 * ratio : pos.y + 38 * ratio;
            return (
              <button
                className={s.pin}
                key={i}
                type="button"
                aria-label={letters[i] + " " + n + " 확대"}
                data-current={i === plan.place}
                data-below={pinCenter > pos.y}
                style={{
                  left: (pos.x * 100) / w + "%",
                  top: (pinCenter * 100) / h + "%",
                }}
                onClick={() => inspect(i)}
              >
                {letters[i]}
              </button>
            );
          })}
        <span className={s.tag}>
          {whole
            ? "학교 전체"
            : letters[plan.place] + " · " + tourNames[plan.place]}
          　{Math.round(view.angle) % 360}°
        </span>
        <div className={s.scale}>
          {whole && (
            <button onClick={() => pins(!showPins)} type="button">
              {showPins ? "표시 숨기기" : "위치 표시"}
            </button>
          )}
          <button
            type="button"
            aria-label="축소"
            onClick={() => scale(bound(zoom / 1.22, 0.58, 3))}
          >
            −
          </button>
          <button
            type="button"
            aria-label="확대"
            onClick={() => scale(bound(zoom * 1.22, 0.58, 3))}
          >
            ＋
          </button>
        </div>
      </div>
      <div className={s.camera}>
        <button
          type="button"
          aria-label="왼쪽으로 30도 회전"
          onClick={() => rotate(normalizeAngle(angle - 30))}
        >
          ↶
        </button>
        <input
          type="range"
          aria-label="학교 회전 각도"
          aria-valuetext={Math.round(angle) + "도"}
          min="0"
          max="360"
          value={Math.round(angle)}
          onChange={(e) => rotate(+e.target.value)}
        />
        <button
          type="button"
          aria-label="오른쪽으로 30도 회전"
          onClick={() => rotate(normalizeAngle(angle + 30))}
        >
          ↷
        </button>
        <button
          type="button"
          onClick={() => {
            rotate(0);
            tilt(whole ? 24 : 39);
            scale(1);
          }}
        >
          앞
        </button>
        <button
          type="button"
          onClick={() => {
            rotate(180);
            tilt(whole ? 34 : 40);
            scale(1);
          }}
        >
          뒤
        </button>
        <button
          type="button"
          onClick={() => {
            tilt(85);
            scale(1);
          }}
        >
          위
        </button>
        <button type="button" onClick={() => inspect(whole ? -1 : plan.place)}>
          시점 초기화
        </button>
      </div>
      <p className={s.hint}>{hint}</p>
      <small className={s.origin}>
        학교 전경 사진을 참고한 3D입니다. 건물 뒤편과 주변 풍경은 추정한
        모습이에요.
      </small>
    </div>
  );
}
