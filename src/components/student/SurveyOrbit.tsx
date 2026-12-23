"use client";
import {
  useEffect,
  useImperativeHandle,
  type ComponentProps,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import type { OrbitEditor } from "./OrbitEditor";
import { PlantSizeControls } from "@/components/PlantSizeControls";
import { isGardenScene } from "@/lib/scene-packs";
import { zonePhoto } from "@/lib/school-layout";
import type { CampusModel } from "@/lib/campus-model";
import {
  defaultSize,
  fits,
  isGravel,
  palette,
  removeItem,
  type Plan,
  type Point,
  type Zone,
} from "@/lib/florist";
import { normalizeAngle } from "@/lib/garden-orbit";
import {
  photoPitch,
  surveyDrop,
  surveyMove,
  surveyPins,
  surveyView,
} from "@/lib/survey-orbit";
import { hitMark, surveyMarks, SurveySurface } from "./SurveySurface";
import s from "./OrbitEditor.module.css";
import styles from "./SurveyOrbit.module.css";

type Props = { campus: CampusModel; zones: Zone[] } & (
  | {
      teacher: true;
      initialPlace?: number;
      onZone?: (index: number) => void;
      others?: Plan[];
    }
  | ({ teacher?: false } & ComponentProps<typeof OrbitEditor>)
);
type Drag = {
  id: number;
  start: Point;
  moved: boolean;
  source: Plan;
  index: number;
  anchor?: Point;
  stroke?: { last: Point; id: number };
};
const letters = "ABCDEF";
const minPitch = 8,
  maxPitch = 89;
const bound = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));

const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const none: Plan[] = [];
function noop() {}
function localPlan(zone: Zone, place: number, mood: number): Plan {
  const { x, y, w, h } = zone;
  return { place, mood, x, y, w, h, items: [] };
}

export function SurveyOrbit(props: Props) {
  if (!props.zones.length)
    return <p>전경 사진에서 화단을 정하면 학교 모형이 보여요.</p>;
  return (
    <SurveyScene
      key={
        props.campus.id +
        "-" +
        props.zones.length +
        "-" +
        (props.teacher ? (props.initialPlace ?? 0) : "student")
      }
      {...props}
    />
  );
}
function SurveyScene(props: Props) {
  const { campus, zones: allZones, teacher } = props;
  const editor = props.teacher ? null : props;
  const [selected, select] = useState(
    props.teacher &&
      props.initialPlace !== undefined &&
      allZones[props.initialPlace]
      ? props.initialPlace
      : 0,
  );
  const plan = editor?.plan ?? localPlan(allZones[selected], selected, 0);
  const layout = campus.layout;
  const siteIndex = layout?.assignments[plan.place] ?? -1;
  const site = layout?.sites[siteIndex];
  const anchor = site ? layout?.views[site.photos[0]] : undefined;
  // Every photo has its own coordinate frame. Preserve global A–F indices
  // while removing polygons outside the currently visible site.
  const zones = useMemo(
    () =>
      layout
        ? allZones.map((z, i) =>
            layout.assignments[i] === siteIndex
              ? z
              : { ...z, outline: undefined },
          )
        : allZones,
    [allZones, layout, siteIndex],
  );
  const others = props.others ?? none;
  const {
    active = -1,
    kind = 0,
    width = 0.1,
    erase = false,
    shared = false,
    overview = true,
    busy = false,
    rotateOnly = true,
    free = noop,
    onError = noop,
    onErased = noop,
    onEdit = noop,
    onSelect = noop,
    onSize = noop,
    onDelete = noop,
    ref,
  } = editor ?? {};
  const stage = useRef<HTMLDivElement>(null);
  const [dimensions, resize] = useState([0, 0, 1]);
  const generated = isGardenScene(anchor?.image);
  const [whole, setWhole] = useState(generated || overview);
  const [angle, rotate] = useState(0);
  const [pitch, tilt] = useState(generated || overview ? photoPitch : 47);
  const [zoom, scale] = useState(1);
  const [showPins, pins] = useState(!generated);
  const [draft, preview] = useState<Plan>();
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Drag | null>(null);
  const [w, h, ratio] = dimensions;
  const [image, loaded] = useState<{ src: string; photo?: HTMLImageElement }>();
  const src = zonePhoto(campus, plan.place);
  useEffect(() => {
    if (!src) return;
    const photo = new Image();
    photo.onload = () => loaded({ src, photo });
    photo.onerror = () => loaded({ src });
    photo.src = src;
    return () => {
      photo.onload = null;
      photo.onerror = null;
    };
  }, [src]);
  const photo = src && image?.src === src ? image.photo : undefined;
  const aspect = photo ? photo.naturalWidth / photo.naturalHeight : 16 / 9;
  const line = Math.max(
    0,
    Math.min(
      anchor?.groundLine ?? campus.survey?.groundLine ?? 1,
      ...zones.filter((z) => z.outline).map((zone) => zone.y),
    ),
  );
  const focus = whole ? undefined : zones[plan.place];
  const view = useMemo(
    () => surveyView(w, h, aspect, line, angle, pitch, zoom, focus),
    [w, h, aspect, line, angle, pitch, zoom, focus],
  );
  const plans = useMemo(() => {
    const list: Plan[] = [];
    for (const p of others)
      if (zones[p.place]?.outline && !list[p.place]) list[p.place] = p;
    if (!teacher) list[plan.place] = plan;
    if (draft && zones[draft.place]?.outline) list[draft.place] = draft;
    return list;
  }, [others, plan, draft, teacher, zones]);
  const marks = useMemo(
    () => surveyMarks(view, zones, plans),
    [view, zones, plans],
  );
  const root = marks.find(
    (m) => m.plan.place === plan.place && m.index === active,
  );
  const side = layout ? "unknown" : (campus.survey?.fieldSide ?? "unknown");
  // Field lies down-screen in the reference view. Rotate north with the ground.
  const north =
    { north: 180, south: 0, east: 90, west: 270, unknown: 0 }[side] - angle;
  const markers =
    whole && showPins && w && h
      ? surveyPins(view, zones, ratio, shared ? plan.place : undefined)
      : [];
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
  function inspect(i: number) {
    gesture.current = null;
    preview(undefined);
    pointers.current.clear();
    const overview = i < 0 || (generated && i !== plan.place);
    if (i >= 0) {
      if ((shared && i !== plan.place) || !allZones[i]?.outline) return;
      if (teacher) select(i);
      if (teacher || i !== plan.place) props.onZone?.(i);
    }
    onError("");
    setWhole(overview);
    scale(1);
    rotate(0);
    tilt(overview ? photoPitch : 47);
  }
  function toPixel(pos: { clientX: number; clientY: number }): Point {
    const r = stage.current!.getBoundingClientRect();
    return {
      x: ((pos.clientX - r.left) * w) / r.width,
      y: ((pos.clientY - r.top) * h) / r.height,
    };
  }
  function areaAt(pt: Point) {
    const place = zones.findIndex(
      (z, i) =>
        (i === plan.place || (whole && !shared)) &&
        fits(z, { ...view.local(z, pt), size: 0 }),
    );
    if (place < 0) return null;
    return plans[place] ?? localPlan(zones[place], place, plan.mood);
  }
  function add(source: Plan, pt: Point, k: number) {
    const zone = zones[source.place];
    const item = surveyDrop(
      zone,
      {
        ...view.local(zone, pt),
        kind: k,
        size: isGravel(k) ? width : defaultSize(k),
      },
      !isGravel(k),
    );
    if (!item) return onError("화단 안쪽에 놓아 주세요.");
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
    return (
      hitMark(marks, pt, source.place, gravel, ratio * (whole ? 5 : 10))
        ?.index ?? -1
    );
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (
      busy ||
      e.button > 0 ||
      pointers.current.size >= 2 ||
      (!pointers.current.size &&
        (e.target as HTMLElement).closest("button, [data-size-controls]"))
    )
      return;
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
    if (rotateOnly) return;
    if (painting) {
      const z = zones[source.place];
      const pos = view.local(z, pt);
      if (erase || !fits(z, { ...pos, size: width })) return;
      const id =
        source.items.reduce((n, p) => Math.max(p.stroke ?? 0, n), 0) + 1;
      g.stroke = { id, last: pt };
      g.source = {
        ...source,
        items: [...source.items, { kind, size: width, ...pos, stroke: id }],
      };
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
      g.anchor = view.locate(zones[g.source.place], g.source.items[index]);
      g.index = index;
    }
  }
  function orbit(from: Point, to: Point) {
    const yaw = ((to.x - from.x) * 360) / w;
    const rise = ((to.y - from.y) * 105) / h;
    if (yaw) rotate((a) => normalizeAngle(a + yaw));
    if (rise) tilt((p) => bound(p + rise, minPitch, maxPitch));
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
        scale((z) => bound((z * next) / old, 0.58, 3));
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
      const zone = zones[g.source.place];
      const gap = Math.max(1.5, view.span(zone) * width * view.tilt * 0.25);
      if (length < gap) return;
      const steps = Math.ceil(Math.min(length, Math.hypot(w, h)) / gap);
      const marks = [];
      for (let j = 1; j <= steps; j++) {
        const sample = {
          x: previous.x + ((pt.x - previous.x) * j) / steps,
          y: previous.y + ((pt.y - previous.y) * j) / steps,
        };
        const pos = view.local(zone, sample);
        if (fits(zone, { ...pos, size: width }))
          marks.push({ ...pos, kind, size: width, stroke: g.stroke.id });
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
      const zone = zones[g.source.place];
      const pos = view.local(zone, { x: g.anchor.x + dx, y: g.anchor.y + dy });
      g.source = {
        ...g.source,
        items: g.source.items.map((it, i) =>
          i === g.index ? surveyMove(zone, it, pos) : it,
        ),
      };
      preview(g.source);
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
          ? shared
            ? "내 화단을 누르면 확대해서 꾸밀 수 있어요."
            : "화단을 누르거나 표시된 구역을 골라 보세요."
          : "테두리 안에 놓아 주세요. 빈 곳을 끌면 학교가 돌아가요.",
      );
      return;
    }
    add(target, g.start, kind);
  }
  const hint = rotateOnly
    ? "좌우로 끌어 돌리고 위아래로 끌어 높이를 바꿔요. 두 손가락으로 확대하거나 줄여요."
    : painting
      ? erase
        ? "지울 자갈길을 누르세요."
        : "화단을 쓸어 자갈길을 그려요. 밖을 끌면 학교가 돌아가요."
      : "화단을 눌러 심고, 빈 곳을 좌우로 끌어 돌리거나 위아래로 끌어 높이를 바꿔요.";
  return (
    <div className={s.studio + " " + styles.survey}>
      <div className={s.toolbar}>
        {!teacher && (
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
        )}
        <div role="group" aria-label="보는 범위">
          <button
            type="button"
            aria-pressed={!whole}
            onClick={() => inspect(plan.place)}
          >
            {teacher ? "선택한 화단" : "내 화단"}
          </button>
          <button
            type="button"
            aria-pressed={whole}
            onClick={() => inspect(-1)}
          >
            {layout ? "이 장소 전체" : "학교 전체"}
          </button>
        </div>
        {!shared && (
          <select
            aria-label="꾸밀 구역 선택"
            value={plan.place}
            onChange={(e) => inspect(+e.target.value)}
          >
            {zones.map(({ name }, i) => (
              <option key={i} value={i} disabled={!allZones[i]?.outline}>
                {letters[i]} · {name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div
        className={s.stage}
        data-survey-orbit="true"
        data-orbit-edit={!teacher}
        data-place={plan.place}
        data-site={siteIndex >= 0 ? siteIndex : undefined}
        data-angle={Math.round(view.angle)}
        data-pitch={Math.round(pitch)}
        data-zoom={zoom.toFixed(3)}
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
            tilt(
              bound(pitch + (e.key === "ArrowUp" ? 5 : -5), minPitch, maxPitch),
            );
          }
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      >
        <SurveySurface
          view={view}
          campus={campus}
          zones={zones}
          photo={photo}
          marks={marks}
        />
        {!photo && (
          <span className={styles.status} role="status">
            {src && image?.src !== src
              ? "학교 사진을 불러오고 있어요…"
              : "전경 사진을 불러오지 못해 화단 위치만 보여드려요."}
          </span>
        )}
        {side !== "unknown" && (
          <span
            className={styles.north}
            title="운동장을 아래쪽으로 놓고 추정한 북쪽"
          >
            <b style={{ transform: "rotate(" + north + "deg)" }}>↑</b>북쪽 추정
          </span>
        )}
        {w > 0 && h > 0 && !rotateOnly && (
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${w} ${h}`}
            preserveAspectRatio="none"
            className={s.guide}
            data-planted={plan.items.length > 0}
          >
            {zones.map((zone, i) =>
              zone.outline && (i === plan.place || (whole && !shared)) ? (
                <polygon
                  key={i}
                  data-bed={i}
                  data-current={i === plan.place}
                  points={zone.outline
                    ?.map((p) => view.locate(zone, p))
                    .map((p) => [p.x, p.y].join(","))
                    .join(" ")}
                  vectorEffect="non-scaling-stroke"
                />
              ) : null,
            )}
            {root && (
              <g
                data-selection={active}
                transform={`translate(${root.x} ${root.y})`}
              >
                <ellipse
                  rx={Math.max(11 * ratio, root.size * 0.32)}
                  ry={Math.max(6 * ratio, root.size * 0.1)}
                  fill="none"
                  stroke="#fff"
                  strokeWidth={4 * ratio}
                />
                <ellipse
                  rx={Math.max(11 * ratio, root.size * 0.32)}
                  ry={Math.max(6 * ratio, root.size * 0.1)}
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
        {root &&
          w > 0 &&
          h > 0 &&
          !rotateOnly &&
          !busy &&
          !painting &&
          !draft && (
            <PlantSizeControls
              orbit
              x={root.x / w}
              y={root.y / h}
              item={plan.items[active]}
              onSize={onSize}
              onDelete={onDelete}
            />
          )}
        {markers.length > 0 && (
          <svg
            aria-hidden="true"
            className={s.guide}
            viewBox={`0 0 ${w} ${h}`}
            preserveAspectRatio="none"
          >
            {markers.map(({ index, x, y, target }) => (
              <line
                key={index}
                x1={x}
                y1={y}
                x2={target.x}
                y2={target.y}
                stroke="white"
                strokeWidth={2 * ratio}
              />
            ))}
          </svg>
        )}
        {markers.map(({ index: i, x, y }) => (
          <button
            key={i}
            className={s.pin}
            type="button"
            aria-label={letters[i] + " " + zones[i].name + " 확대"}
            data-current={i === plan.place}
            style={{ left: (x * 100) / w + "%", top: (y * 100) / h + "%" }}
            onClick={() => inspect(i)}
          >
            {letters[i]}
          </button>
        ))}
        <span className={s.tag + " " + styles.label}>
          {whole
            ? site?.name || "학교 전체"
            : letters[plan.place] + " · " + zones[plan.place].name}
          {" · "}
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
        <button
          type="button"
          onClick={() => {
            rotate(0);
            tilt(whole ? photoPitch : 47);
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
            tilt(maxPitch);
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
        {generated ? "보성초 사진을 참고한 AI 정원의 입체 모형이에요." : layout
          ? "이 장소의 화단 사진으로 만든 입체 모형이에요."
          : "학교 전경 사진을 바탕으로 만든 입체 모형이에요."}{" "}
        사진에 없는 부분과 화단의 깊이는 추정했어요. 뒤에서는 건물을 숨겨 화단을
        보여줘요.
      </small>
    </div>
  );
}
