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
import { blockKeys } from "@/lib/boseong-layout";
import {
  boseongView,
  boseongFieldView,
  boseongCutaway,
  type BoseongOrbit,
} from "@/lib/boseong-orbit";
import { surveyDrop, surveyMove } from "@/lib/survey-orbit";
import { OrbitSurface } from "@/components/GardenOrbit";
import { PlantSizeControls } from "@/components/PlantSizeControls";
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
import { bongsunWalk, bongsunFieldView } from "@/lib/bongsun-walk";
import { boseongWalk } from "@/lib/boseong-walk";
import { FieldWalkControls, useFieldWalk } from "./BoseongWalk";
import s from "./OrbitEditor.module.css";

const noPlants: ReturnType<typeof mapGarden> = [];

export type OrbitTools = {
  focusBed?: () => void;
  drop: (kind: number, point: { clientX: number; clientY: number }) => void;
};
type Props = {
  fieldStart?: boolean;
  previewOnly?: { place: number; showPhoto: () => void };
  boseong?: BoseongOrbit;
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
  onSize: (size: number) => void;
  onDelete: () => void;
  onSelect: (index: number) => void;
  onError: (message: string) => void;
  onErased: () => void;
};
type Drag = {
  id: number;
  start: Point;
  moved: boolean;
  source: Plan;
  index: number;
  anchor?: Point;
  pin?: number;
  stroke?: { last: Point; id: number };
};
const letters = "ABCDEF";

const bound = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));

const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);

const ignore = () => {};
// The preview and the editor use the same camera, touch gestures and bed coordinates.
// Map the single pictured bed to local slot zero, keeping its classroom letter in the UI.
export function OrbitPreview({
  boseong,
  place,
  plan,
  showPhoto,
}: {
  boseong: BoseongOrbit;
  place: number;
  plan?: Plan;
  showPhoto: () => void;
}) {
  const { x, y, w, h } = boseong.zones[0];
  return (
    <OrbitEditor
      previewOnly={{ place, showPhoto }}
      boseong={boseong}
      ref={null}
      plan={{ x, y, w, h, place: 0, mood: 0, items: plan?.items ?? [] }}
      others={[]}
      active={-1}
      kind={0}
      width={0}
      erase={false}
      shared
      overview={false}
      busy={false}
      rotateOnly
      free={ignore}
      onZone={ignore}
      onEdit={ignore}
      onSize={ignore}
      onDelete={ignore}
      onSelect={ignore}
      onError={ignore}
      onErased={ignore}
    />
  );
}

export function OrbitEditor({
  previewOnly,
  boseong,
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
  rotateOnly: rotateMode,
  fieldStart,
  free,
  onEdit,
  onSize,
  onDelete,
  onSelect,
  onError,
  onZone,
  onErased,
}: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const names = boseong?.names ?? tourNames;
  const beds = boseong?.bounds ?? gardenBeds;
  const projectPlan = boseong?.map ?? mapGarden;
  const pointInBed = boseong?.pick ?? orbitToGarden;
  const outline = boseong?.outline ?? bedPolygon;
  const bedCenter = boseong?.center ?? centerOfBed;
  const [dimensions, resize] = useState([0, 0, 1]);
  const [perspective, setPerspective] = useState(false);
  const route = boseong ? boseongWalk : bongsunWalk;
  const { fieldAngle, fieldPitch } = route;
  const [field, setField] = useState(!!fieldStart);
  const rotateOnly = field || rotateMode;
  const minPitch = field ? -46 : 8,
    maxPitch = field ? 55 : 89,
    minZoom = field ? 0.76 : 0.58;
  const [whole, setWhole] = useState(overview || field);
  const [angle, rotate] = useState(
    field
      ? fieldAngle
      : boseong
        ? boseong.angle(overview ? -1 : plan.place)
        : overview
          ? frontAngle
          : bedAngle(plan.place),
  );
  const [pitch, tilt] = useState(
    field
      ? fieldPitch
      : boseong
        ? boseong.pitch(overview ? -1 : plan.place)
        : overview
          ? frontElevation
          : bedElevation(plan.place),
  );
  const [zoom, scale] = useState(1);
  const [showPins, pins] = useState(true);
  const walking = field && perspective;
  const walk = useFieldWalk(
    route,
    walking,
    angle,
    pitch,
    zoom,
    rotate,
    tilt,
    scale,
  );
  const { metres } = walk;
  // A second finger can turn a pending move or gravel stroke into a pinch.
  // Only commit to the classroom plan on a single-pointer release.
  const [draft, preview] = useState<Plan>();

  const [w, h, ratio] = dimensions;
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Drag | null>(null);
  const view = useMemo(
    () =>
      field
        ? (boseong ? boseongFieldView : bongsunFieldView)(
            w,
            h,
            angle,
            pitch,
            zoom,
            perspective,
            metres,
          )
        : (boseong ? boseongView : schoolView)(
            w,
            h,
            angle,
            pitch,
            zoom,
            whole ? -1 : (boseong?.sites[plan.place] ?? plan.place),
            perspective,
          ),
    [
      w,
      h,
      angle,
      pitch,
      zoom,
      field,
      whole,
      plan.place,
      perspective,
      boseong,
      metres,
    ],
  );
  // A projected back garden must not look like it is painted on a front wall.
  const hidden = useMemo(
    () =>
      beds.map((_, i) => {
        if (!whole || field) return false;
        if (boseong) {
          const camera = { ...view, editBed: boseong.sites[i] };
          return blockKeys.some((name) => boseongCutaway(camera, name));
        }
        return (["main", "annex", "gym", "link", "canopy"] as const).some(
          (block) => isCutaway({ ...view, editBed: i }, block),
        );
      }),
    [whole, field, view, boseong, beds],
  );
  const plans = useMemo(() => {
    const list: Plan[] = [];
    for (const p of others)
      if (p.place !== plan.place && !list[p.place])
        list[p.place] = boseong ? p : expandPlan(p);
    list[plan.place] = plan;
    if (draft) list[draft.place] = draft;
    return list;
  }, [others, plan, draft, boseong]);
  const items = useMemo(
    () => plans.flatMap((p) => projectPlan(p)),
    [plans, projectPlan],
  );
  const placed = useMemo(
    () => projectPlan(plans[plan.place]),
    [plans, plan.place, projectPlan],
  );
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
        !event.target.closest("button, [data-size-controls]")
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
  function fromField() {
    inspect(-1);
    setField(true);
    rotate(fieldAngle);
    tilt(fieldPitch);
  }
  function inspect(i: number) {
    gesture.current = null;
    preview(undefined);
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
    walk.reset();
    setField(false);
    setWhole(overview);
    scale(1);
    if (boseong) {
      rotate(boseong.angle(i));
      tilt(boseong.pitch(i));
      return;
    }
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
    if (!hidden[plan.place] && pointInBed(view, plan.place, pt)) return plan;
    if (!whole || shared) return null;
    const place = beds.findIndex(
      (_, i) => !hidden[i] && !!pointInBed(view, i, pt),
    );
    if (place < 0) return null;
    const { x, y, w, h } = boseong?.zones[place] ?? groundFrame;
    return plans[place] ?? { x, y, w, h, place, mood: plan.mood, items: [] };
  }
  function add(source: Plan, pt: Point, k: number) {
    const pos = pointInBed(view, source.place, pt);
    if (!pos) return;
    const item = {
      ...pos,
      kind: k,
      size: isGravel(k) ? width : defaultSize(k, !!boseong),
    };
    const mark = boseong
      ? surveyDrop(boseong.zones[source.place], item, !isGravel(k), true)
      : item;
    if (!mark) {
      onError("화단 가장자리에서 조금 더 안쪽을 눌러 주세요.");
      return;
    }
    onEdit(
      { ...source, items: [...source.items, mark] },
      isGravel(k) ? -1 : source.items.length,
    );
  }
  useImperativeHandle(ref, () => ({
    focusBed() {
      if (field || whole) inspect(plan.place);
      free(false);
    },
    drop(id, point) {
      if (field) {
        onError("내 화단을 누르면 다시 심을 수 있어요.");
        return;
      }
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
    return hitOrbitItem(
      view,
      source,
      pt,
      ratio * (whole ? 5 : 10),
      gravel,
      boseong?.map(source),
    );
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    const pin =
      boseong &&
      (e.target as HTMLElement).closest<HTMLElement>("[data-campus-pin]");
    if (
      busy ||
      e.button > 0 ||
      pointers.current.size >= 2 ||
      (!pin &&
        !pointers.current.size &&
        (e.target as HTMLElement).closest("button, [data-size-controls]"))
    )
      return;
    if (walking) walk.stop();
    const pt = toPixel(e);
    if (!w || !h) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, pt);
    if (pointers.current.size > 1) {
      gesture.current = null;
      preview(undefined);
      return;
    }
    if (!e.isPrimary) return;
    onError("");
    const source = areaAt(pt) ?? plan;
    const g: Drag = {
      id: e.pointerId,
      start: pt,
      moved: false,
      index: -1,
      source,
    };
    gesture.current = g;
    if (pin) {
      g.pin = Number(pin.dataset.campusPin);
      return;
    }
    if (rotateOnly) return;
    if (painting) {
      if (erase || hidden[source.place] || !pointInBed(view, source.place, pt))
        return;
      const id =
        source.items.reduce((n, p) => Math.max(p.stroke ?? 0, n), 0) + 1;
      const pos = pointInBed(view, source.place, pt)!;
      const stamp = { kind, size: width, ...pos, stroke: id };
      if (boseong && !surveyDrop(boseong.zones[source.place], stamp, false))
        return;
      g.stroke = { id, last: pt };
      g.source = { ...source, items: [...source.items, stamp] };
      preview(g.source);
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
      const mark = projectPlan(g.source)[index];
      g.anchor = projectOrbit(view, mark.x, 1.1, mark.z);
      g.index = index;
    }
  }
  function orbit(from: Point, to: Point) {
    const yaw = ((to.x - from.x) * 360) / w;
    const rise = ((to.y - from.y) * 105) / h;
    if (yaw) rotate((a) => normalizeAngle(a + (field ? -yaw : yaw)));
    if (rise)
      tilt((p) => bound(p + (field ? -rise : rise), minPitch, maxPitch));
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const before = pointers.current.get(e.pointerId);
    if (!before || !w || !h) return;
    const pt = toPixel(e);
    pointers.current.set(e.pointerId, pt);
    if (pointers.current.size === 2) {
      const [a, b] = pointers.current.values();
      const old = distance(before, a === pt ? b : a);
      const next = distance(a, b);
      if (Math.min(old, next) > 10 * ratio)
        scale((z) => bound((z * next) / old, minZoom, 3));
      return;
    }
    const g = gesture.current;
    // The finger remaining after a pinch can keep turning without planting.
    if (!g) return orbit(before, pt);
    if (g.id !== e.pointerId) return;
    const dx = pt.x - g.start.x,
      dy = pt.y - g.start.y;
    const orbitStart = g.moved ? before : g.start;
    if (distance(pt, g.start) > 5 * ratio) g.moved = true;
    if (g.stroke) {
      const previous = g.stroke.last;
      const length = distance(pt, previous);
      const [brush] = projectPlan({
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
        const pos = pointInBed(view, g.source.place, sample);
        if (!pos) continue;
        const mark = { ...pos, kind, size: width, stroke: g.stroke.id };
        if (!boseong || surveyDrop(boseong.zones[g.source.place], mark, false))
          marks.push(mark);
      }
      g.stroke.last = pt;
      if (marks.length) {
        g.source = { ...g.source, items: g.source.items.concat(marks) };
        preview(g.source);
      }
      return;
    }
    if (!g.moved) return;
    if (g.anchor) {
      const pos = pointInBed(
        view,
        g.source.place,
        { x: g.anchor.x + dx, y: g.anchor.y + dy },
        true,
      );
      if (pos) {
        g.source = {
          ...g.source,
          items: g.source.items.map((it, i) =>
            i !== g.index
              ? it
              : boseong
                ? surveyMove(boseong.zones[g.source.place], it, pos, true)
                : { ...it, ...pos },
          ),
        };
        preview(g.source);
      }
    } else {
      orbit(orbitStart, pt);
    }
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.has(e.pointerId)) return;
    const g = gesture.current;
    const ending = e.type === "pointerup";
    if (ending && g && g.id === e.pointerId) move(e);
    pointers.current.delete(e.pointerId);
    if (!g || g.id !== e.pointerId) return;
    gesture.current = null;
    preview(undefined);
    if (g.pin !== undefined) {
      if (ending && !g.moved && !busy && !rotateOnly) inspect(g.pin);
      return;
    }
    if (!ending || rotateOnly || busy) return;
    if (g.stroke || g.index >= 0) {
      if (g.stroke || g.moved || g.source.place !== plan.place)
        onEdit(g.source, g.index);
      else onSelect(g.index);
      return;
    }
    if (g.moved) return;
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
  const hint = walking
    ? "장소를 누르면 그곳으로 이동해요. 산책 중 화면을 끌면 멈춰서 둘러볼 수 있어요."
    : field
      ? "지금은 운동장 쪽에서 내려다보는 전경이에요. 영상을 만들면 학교 전경과 화단의 변화를 담아요. 눈높이 산책은 그래픽 가속이 필요해요."
      : rotateOnly
        ? "좌우로 끌어 돌리고 위아래로 끌어 높이를 바꿔요. 두 손가락으로 확대하거나 줄여요."
        : painting
          ? erase
            ? "지울 자갈길을 누르세요."
            : "화단을 쓸어 자갈길을 그려요. 밖을 끌면 학교가 돌아가요."
          : "화단을 눌러 심고, 빈 곳을 좌우로 끌어 돌리거나 위아래로 끌어 높이를 바꿔요.";
  return (
    <div className={s.studio} data-boseong={!!boseong}>
      {!previewOnly && (
        <div className={s.toolbar}>
          <div role="group" aria-label="3D 조작">
            <button
              type="button"
              aria-pressed={!rotateOnly}
              onClick={() => {
                if (field) inspect(plan.place);
                free(false);
              }}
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
              aria-pressed={whole && !field}
              onClick={() => inspect(-1)}
            >
              학교 전체
            </button>
            {(boseong || perspective || fieldStart) && (
              <button type="button" aria-pressed={field} onClick={fromField}>
                {perspective ? "운동장 시점" : "운동장 전경"}
              </button>
            )}
          </div>
          {!shared && (
            <select
              aria-label="꾸밀 구역 선택"
              value={plan.place}
              onChange={(e) => inspect(+e.target.value)}
            >
              {names.map((name, i) => (
                <option key={i} value={i}>
                  {letters[i]} · {name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      <div
        className={s.stage}
        data-orbit-edit={!previewOnly}
        data-orbit-preview={!!previewOnly}
        data-place={previewOnly?.place ?? plan.place}
        data-angle={Math.round(view.angle)}
        data-pitch={Math.round(pitch)}
        data-zoom={zoom.toFixed(3)}
        data-whole={whole}
        data-field={field}
        data-walk={walking ? metres.toFixed(2) : undefined}
        onClickCapture={() => {
          if (walking) walk.stop();
        }}
        data-rotate={rotateOnly}
        ref={stage}
        role="group"
        aria-label={
          previewOnly ? "학교 360° 둘러보기" : "학교 360° 정원 꾸미기"
        }
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (walking && (e.key.startsWith("Arrow") || e.key === "Escape"))
            walk.stop();
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            rotate(normalizeAngle(angle + (e.key === "ArrowLeft" ? -10 : 10)));
          } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            tilt(
              bound(
                pitch + (e.key === "ArrowUp" ? 5 : -5) * (field ? -1 : 1),
                minPitch,
                maxPitch,
              ),
            );
          }
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      >
        <OrbitSurface
          boseong={!!boseong}
          setPerspective={setPerspective}
          view={view}
          items={walking && walk.before ? noPlants : items}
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
            {beds.map((_, i) =>
              !hidden[i] &&
              (!whole || !boseong || showPins) &&
              (i === plan.place || (whole && !shared)) ? (
                <polygon
                  key={i}
                  data-bed={i}
                  data-current={i === plan.place}
                  data-site={whole && !!boseong}
                  points={outline(view, i)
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
                  rx={Math.max(
                    11 * ratio,
                    Math.min(19 * ratio, chosen.size * root.scale * 0.32),
                  )}
                  ry={Math.max(
                    6 * ratio,
                    Math.min(8 * ratio, chosen.size * root.scale * 0.1),
                  )}
                  fill="none"
                  stroke="#fff"
                  strokeWidth={4 * ratio}
                />
                <ellipse
                  rx={Math.max(
                    11 * ratio,
                    Math.min(19 * ratio, chosen.size * root.scale * 0.32),
                  )}
                  ry={Math.max(
                    6 * ratio,
                    Math.min(8 * ratio, chosen.size * root.scale * 0.1),
                  )}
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
        {chosen &&
          root &&
          w > 0 &&
          h > 0 &&
          !rotateOnly &&
          !busy &&
          !painting &&
          !draft &&
          !hidden[plan.place] && (
            <PlantSizeControls
              rooted={!!boseong}
              orbit
              x={root.x / w}
              y={root.y / h}
              item={plan.items[active]}
              onSize={onSize}
              onDelete={onDelete}
            />
          )}
        {whole &&
          !field &&
          showPins &&
          w > 0 &&
          h > 0 &&
          names.map((n, i) => {
            if (shared && i !== plan.place) return null;
            const p = bedCenter(i),
              pos = projectOrbit(view, p.x, 1.1, p.z);
            // Keep the planting point free even on small screens.
            const pinCenter =
              pos.y > 60 * ratio ? pos.y - 38 * ratio : pos.y + 38 * ratio;
            return (
              <button
                className={s.pin}
                data-campus-pin={boseong ? i : undefined}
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
        {previewOnly && (
          <button
            type="button"
            className={s.openPhoto}
            onClick={previewOnly.showPhoto}
          >
            사진 보기
          </button>
        )}
        <span className={s.tag}>
          {field
            ? walking
              ? (walk.here?.name ?? "산책로") +
                (walk.before ? " · 심기 전" : "")
              : "운동장 전경"
            : whole
              ? "학교 전체"
              : letters[previewOnly?.place ?? plan.place] +
                " · " +
                names[plan.place]}
          {"　"}
          {Math.round(view.angle) % 360}°
        </span>
        <div className={s.scale}>
          {whole && !field && (
            <button onClick={() => pins(!showPins)} type="button">
              {showPins ? "표시 숨기기" : "위치 표시"}
            </button>
          )}
          <button
            type="button"
            aria-label="축소"
            onClick={() => scale(bound(zoom / 1.22, minZoom, 3))}
          >
            −
          </button>
          <button
            type="button"
            aria-label="확대"
            onClick={() => scale(bound(zoom * 1.22, minZoom, 3))}
          >
            ＋
          </button>
        </div>
      </div>
      {walking ? (
        <FieldWalkControls walk={walk} planted={items.length > 0} />
      ) : (
        <div className={s.camera}>
          <button
            type="button"
            aria-label="왼쪽으로 30도 회전"
            onClick={() => rotate(normalizeAngle(angle - 30))}
          >
            ↶
          </button>
          {!boseong && (
            <input
              type="range"
              aria-label="학교 회전 각도"
              aria-valuetext={Math.round(angle) + "도"}
              min="0"
              max="360"
              value={Math.round(angle)}
              onChange={(e) => rotate(+e.target.value)}
            />
          )}
          <button
            type="button"
            aria-label="오른쪽으로 30도 회전"
            onClick={() => rotate(normalizeAngle(angle + 30))}
          >
            ↷
          </button>
          {boseong ? (
            <div className={s.tiltButtons}>
              <button
                type="button"
                aria-label="시점 낮추기"
                onClick={() =>
                  tilt(bound(pitch - (field ? -12 : 12), minPitch, maxPitch))
                }
              >
                ↓
              </button>
              <button
                type="button"
                aria-label="시점 높이기"
                onClick={() =>
                  tilt(bound(pitch + (field ? -12 : 12), minPitch, maxPitch))
                }
              >
                ↑
              </button>
            </div>
          ) : (
            <label className={s.pitch}>
              높이
              <input
                type="range"
                aria-label="시점 높이"
                min={minPitch}
                max={maxPitch}
                value={Math.round(pitch)}
                aria-valuetext={Math.round(pitch) + "도"}
                onChange={(e) => tilt(+e.target.value)}
              />
              <span>{Math.round(pitch)}°</span>
            </label>
          )}
          <button
            type="button"
            onClick={() => {
              setField(false);
              rotate(boseong ? 180 : 0);
              tilt(whole ? (boseong ? 36 : 24) : 39);
              scale(1);
            }}
          >
            앞
          </button>
          <button
            type="button"
            onClick={() => {
              setField(false);
              rotate(boseong ? 0 : 180);
              tilt(whole ? 34 : 40);
              scale(1);
            }}
          >
            뒤
          </button>
          <button
            type="button"
            onClick={() => {
              setField(false);
              tilt(89);
              scale(1);
            }}
          >
            위
          </button>
          <button
            type="button"
            onClick={() =>
              field ? fromField() : inspect(whole ? -1 : plan.place)
            }
          >
            시점 초기화
          </button>
        </div>
      )}
      {previewOnly ? (
        <p className={s.hint}>
          좌우로 끌어 화단을 돌리고, 위아래로 끌어 높이를 바꿔요.{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            © OpenStreetMap 기여자
          </a>
        </p>
      ) : (
        <>
          <p className={s.hint}>{hint}</p>
          <small className={s.origin}>
            {boseong ? (
              <>
                {field ? (
                  <>
                    <a
                      href="https://ojsfile.ohmynews.com/STD_IMG_FILE/2025/1010/IE003532511_STD.jpg"
                      target="_blank"
                      rel="noreferrer"
                    >
                      실제 운동장 사진 보기
                    </a>{" "}
                    (이돈삼 · 오마이뉴스)　
                  </>
                ) : (
                  "보성초 사진과 지도를 참고한 3D 모형이에요. A~F는 수업용 화단이에요.　"
                )}
                <a
                  href="https://www.openstreetmap.org/way/491550810"
                  target="_blank"
                  rel="noreferrer"
                >
                  지도 보기
                </a>{" "}
                ·{" "}
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noreferrer"
                >
                  © OpenStreetMap 기여자
                </a>
              </>
            ) : (
              "학교 전경 사진을 참고한 3D입니다. 건물 뒤편과 주변 풍경은 추정한 모습이에요."
            )}
          </small>
        </>
      )}
    </div>
  );
}
