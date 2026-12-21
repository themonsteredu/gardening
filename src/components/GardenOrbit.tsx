"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { groundAsset, tourNames } from "@/lib/campus-tour";
import { elementCount, type Plan } from "@/lib/florist";
import {
  centerOfBed,
  mapGarden,
  normalizeAngle,
  projectOrbit,
  type OrbitCamera,
  type OrbitItem,
} from "@/lib/garden-orbit";
import {
  bedAngle,
  bedElevation,
  frontAngle,
  frontElevation,
  loadCampusPhotos,
  schoolView,
} from "@/lib/garden-photo-view";
import { drawBoseongFallback } from "@/lib/boseong-orbit-fallback";
import { drawCampusFallback } from "@/lib/garden-orbit-fallback";
import s from "./GardenOrbit.module.css";
type Choice = { plan: Plan; name: string };
type Renderer = ReturnType<
  typeof import("@/lib/garden-webgl").createOrbitRenderer
>;
const letters = "ABCDEF";
const minPitch = 8,
  maxPitch = 89;
const limit = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n));
const zoomLimit = (value: number) => limit(value, 0.6, 4);
export function OrbitSurface({
  boseong = false,
  view,
  items,
  editablePlace,
  setPerspective,
}: {
  boseong?: boolean;
  view: OrbitCamera;
  items: OrbitItem[];
  editablePlace?: number;
  setPerspective: (enabled: boolean) => void;
}) {
  const cache = useRef(new Map<number, Promise<HTMLImageElement>>());
  const ref = useRef<HTMLDivElement>(null);
  const [renderer, setRenderer] = useState<Renderer>();
  const [warning, warn] = useState("");
  const [loaded, setLoaded] = useState<{
    items: OrbitItem[];
    editablePlace?: number;
  }>();
  useEffect(() => {
    const host = ref.current!;
    let ended = false;
    let photos: ReadonlyMap<string, HTMLImageElement> = new Map();
    let engine: Renderer | undefined;
    const mount = (
      canvas: HTMLCanvasElement,
      renderer: Renderer,
      mode: string,
    ) => {
      if (ended) {
        renderer.dispose();
        return;
      }
      engine = renderer;
      canvas.setAttribute("aria-label", "학교 건물과 정원 배치");
      canvas.dataset.mode = mode;
      host.replaceChildren(canvas);
      setPerspective(mode === "webgl");
      setRenderer(renderer);
    };
    function fallback() {
      if (ended) return;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        warn("학교 모형을 열 수 없어요. 다른 브라우저에서 확인해 주세요.");
        return;
      }
      let edit: number | undefined;
      let materials: OrbitItem[] = [],
        images = new Map<number, HTMLImageElement>();
      mount(
        canvas,
        {
          draw(v) {
            if (canvas.width !== v.width) canvas.width = v.width;
            if (canvas.height !== v.height) canvas.height = v.height;
            ctx.clearRect(0, 0, v.width, v.height);
            (boseong ? drawBoseongFallback : drawCampusFallback)(
              ctx,
              v,
              materials,
              images,
              edit,
              photos,
            );
          },
          setGarden(data, map, place) {
            edit = place;
            materials = data;
            images = map;
          },
          dispose() {
            images = new Map();
          },
        },
        "canvas",
      );
    }
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
    const lost = () => {
      if (!ended) {
        engine?.dispose();
        fallback();
      }
    };
    const webglModule = gl
      ? import("@/lib/garden-webgl").catch(() => null)
      : null;
    Promise.all([loadCampusPhotos(boseong), webglModule]).then(
      ([textures, api]) => {
        if (ended) return;
        photos = textures;
        if (
          !gl ||
          !api ||
          gl.isContextLost() ||
          !photos.has(boseong ? "a" : "front")
        )
          return fallback();
        canvas.addEventListener("webglcontextlost", lost);
        try {
          mount(
            canvas,
            api.createOrbitRenderer(canvas, gl, photos, boseong),
            "webgl",
          );
        } catch {
          canvas.removeEventListener("webglcontextlost", lost);
          fallback();
        }
      },
    );
    return () => {
      ended = true;
      canvas.removeEventListener("webglcontextlost", lost);
      engine?.dispose();
      host.replaceChildren();
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [setPerspective, boseong]);
  useEffect(() => {
    if (!renderer) return;
    let cancelled = false;
    const images = new Map<number, HTMLImageElement>();
    const kinds = [...new Set(items.map((item) => item.kind))];
    Promise.allSettled(
      kinds.map(async (k) => {
        let requested = cache.current.get(k);
        if (!requested) {
          const image = new Image();
          image.src = groundAsset(k);
          requested = image
            .decode()
            .then(() => image)
            .catch((err) => {
              cache.current.delete(k);
              throw err;
            });
          cache.current.set(k, requested);
        }
        images.set(k, await requested);
      }),
    ).then(() => {
      if (cancelled) return;
      renderer.setGarden(items, images, editablePlace);
      setLoaded({ items, editablePlace });
      warn(
        images.size !== kinds.length
          ? "일부 재료 사진을 불러오지 못했어요."
          : "",
      );
    });
    return () => {
      cancelled = true;
    };
  }, [renderer, items, editablePlace]);
  useEffect(() => {
    if (!renderer || !view.width || !view.height) return;
    // Walking is already driven by the animation clock. Scheduling a second
    // frame here can cancel the draw when the next pose arrives first.
    if (view.fieldWalk) {
      renderer.draw(view);
      return;
    }
    const id = requestAnimationFrame(() => renderer.draw(view));
    return () => cancelAnimationFrame(id);
  }, [renderer, view, loaded]);
  return (
    <>
      <div
        ref={ref}
        className={s.surface}
        data-objects={items.length}
        data-loaded={
          loaded?.items === items && loaded.editablePlace === editablePlace
        }
      />
      {(warning || !renderer || !loaded) && (
        <span className={s.loading} role="status">
          {warning || "학교 사진으로 3D 공간을 준비하고 있어요…"}
        </span>
      )}
    </>
  );
}

function Viewer({
  choices,
  initial,
  close,
}: {
  choices: Choice[];
  initial: number;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [dimensions, resize] = useState([0, 0]);
  const [perspective, setPerspective] = useState(false);
  const [angle, rotate] = useState(
    initial < 0 ? frontAngle : bedAngle(initial),
  );
  const [pitch, tilt] = useState(initial < 0 ? frontElevation : 46);
  const [zoom, scale] = useState(1);
  const [markers, mark] = useState(true);
  const [focus, focusOn] = useState(-1);
  const [selected, select] = useState<Record<number, number>>({});
  // Incremental positions let either finger continue the orbit after a pinch.
  // No stale starting angle or original drag distance survives a handoff.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  function releasePointer({ pointerId }: { pointerId: number }) {
    pointers.current.delete(pointerId);
  }
  const groups = useMemo(
    () =>
      tourNames.map((_, i) =>
        choices.filter((c) => c.plan.place === i && c.plan.items.length),
      ),
    [choices],
  );
  const plans = useMemo(
    () => groups.map((g, i) => g[selected[i] ?? 0]),
    [groups, selected],
  );
  const items = useMemo(
    () => plans.flatMap((c) => (c ? mapGarden(c.plan) : [])),
    [plans],
  );
  const [w, h] = dimensions;
  const view = useMemo(
    () => schoolView(w, h, angle, pitch, zoom, focus, perspective),
    [w, h, angle, pitch, zoom, focus, perspective],
  );
  useEffect(() => {
    const node = dialog.current!,
      area = stage.current!;
    node.showModal();
    // Let the pointer handler own the orbit gesture. A browser fling after a
    // fast turn can consume the first tap on a nearby control.
    const startOrbit = (event: TouchEvent) => {
      if (
        event.cancelable &&
        event.target instanceof Element &&
        !event.target.closest("button")
      )
        event.preventDefault();
    };
    area.addEventListener("touchstart", startOrbit, { passive: false });
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const measure = () => {
      const ratio = Math.min(devicePixelRatio || 1, 1.75);
      resize([
        Math.round(area.clientWidth * ratio),
        Math.round(area.clientHeight * ratio),
      ]);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => {
      area.removeEventListener("touchstart", startOrbit);
      observer.disconnect();
      document.body.style.overflow = original;
      node.close();
    };
  }, []);
  function inspect(i: number) {
    focusOn(i);
    scale(1);
    rotate(i < 0 ? frontAngle : bedAngle(i));
    tilt(i < 0 ? frontElevation : bedElevation(i));
  }
  function turn(deg: number) {
    rotate((a) => normalizeAngle(a + deg));
  }
  return (
    <dialog
      className={s.dialog}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label="학교 360° 전경"
    >
      <div className={s.head}>
        <strong>
          봉선중학교 <span>360° 전경</span>
        </strong>
        <button type="button" onClick={close} autoFocus>
          닫기　×
        </button>
      </div>
      <div className={s.layout}>
        <div className={s.scene}>
          <div
            className={s.stage}
            ref={stage}
            tabIndex={0}
            role="group"
            aria-label="학교 전경. 좌우로 회전하고 위아래로 높이를 바꿔요. 방향키로도 움직일 수 있어요."
            data-pitch={Math.round(pitch)}
            data-zoom={zoom.toFixed(3)}
            data-angle={Math.round(view.angle)}
            data-focus={focus}
            onKeyDown={(e) => {
              if (
                !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(
                  e.key,
                )
              )
                return;
              e.preventDefault();
              if (e.key === "ArrowLeft" || e.key === "ArrowRight")
                turn(e.key === "ArrowLeft" ? -10 : 10);
              else
                tilt(
                  limit(
                    pitch + (e.key === "ArrowUp" ? 5 : -5),
                    minPitch,
                    maxPitch,
                  ),
                );
            }}
            onPointerDown={(e) => {
              const points = pointers.current;
              if (
                e.button !== 0 ||
                points.size === 2 ||
                (!points.size && (e.target as Element).closest("button"))
              )
                return;
              e.currentTarget.setPointerCapture(e.pointerId);
              points.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }}
            onPointerMove={(e) => {
              const points = pointers.current;
              const was = points.get(e.pointerId);
              if (!was || !e.currentTarget.hasPointerCapture(e.pointerId))
                return;
              const next = { x: e.clientX, y: e.clientY };
              points.set(e.pointerId, next);
              if (points.size === 2) {
                const [a, b] = points.values();
                const other = a === next ? b : a;
                const before = Math.hypot(was.x - other.x, was.y - other.y);
                const after = Math.hypot(next.x - other.x, next.y - other.y);
                if (Math.min(before, after) > 10)
                  scale((z) => zoomLimit((z * after) / before));
                return;
              }
              const yaw =
                ((next.x - was.x) * 360) / e.currentTarget.clientWidth;
              const rise =
                ((next.y - was.y) * 105) / e.currentTarget.clientHeight;
              if (yaw) turn(yaw);
              if (rise) tilt((p) => limit(p + rise, minPitch, maxPitch));
            }}
            onPointerUp={releasePointer}
            onPointerCancel={releasePointer}
            onLostPointerCapture={releasePointer}
          >
            <OrbitSurface
              setPerspective={setPerspective}
              view={view}
              items={items}
            />
            {markers &&
              focus === -1 &&
              w > 0 &&
              h > 0 &&
              tourNames.map((name, i) => {
                const p = centerOfBed(i);
                const pt = projectOrbit(view, p.x, 2, p.z);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-label={letters[i] + " " + name + " 확대"}
                    className={s.pin}
                    data-current={i === initial}
                    data-planted={!!plans[i]}
                    style={{
                      left: (100 * pt.x) / w + "%",
                      top: (100 * pt.y) / h + "%",
                    }}
                    onClick={() => inspect(i)}
                  >
                    {letters[i]}
                  </button>
                );
              })}
            <div className={s.tag}>
              {focus < 0
                ? "학교 전체"
                : letters[focus] + "　" + tourNames[focus]}
              　·　{Math.round(view.angle) % 360}°
            </div>
            <div className={s.zoom}>
              {focus < 0 && (
                <button
                  type="button"
                  className={s.markers}
                  onClick={() => mark(!markers)}
                >
                  {markers ? "표시 숨기기" : "A~F 표시"}
                </button>
              )}
              <button
                type="button"
                aria-label="축소"
                onClick={() => scale((z) => zoomLimit(z / 1.23))}
              >
                −
              </button>
              <button
                type="button"
                aria-label="확대"
                onClick={() => scale((z) => zoomLimit(z * 1.23))}
              >
                ＋
              </button>
            </div>
          </div>
          <div className={s.bar}>
            <button
              type="button"
              onClick={() => turn(-30)}
              aria-label="왼쪽으로 30도 회전"
            >
              ↶
            </button>
            <input
              aria-label="학교 회전 각도"
              type="range"
              min={0}
              max={360}
              value={Math.round(angle)}
              onChange={(e) => rotate(+e.target.value)}
            />
            <button
              type="button"
              onClick={() => turn(30)}
              aria-label="오른쪽으로 30도 회전"
            >
              ↷
            </button>
            <label className={s.pitch}>
              높이
              <input
                type="range"
                min={minPitch}
                max={maxPitch}
                aria-label="시점 높이"
                aria-valuetext={Math.round(pitch) + "도"}
                value={Math.round(pitch)}
                onChange={(e) => tilt(+e.target.value)}
              />
              <span>{Math.round(pitch)}°</span>
            </label>
            <button
              type="button"
              onClick={() => {
                rotate(0);
                tilt(focus < 0 ? 25 : 39);
                scale(1);
              }}
            >
              앞
            </button>
            <button
              type="button"
              onClick={() => {
                rotate(180);
                tilt(focus < 0 ? 33 : 41);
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
          </div>
        </div>
        <div className={s.side}>
          <p>
            좌우로 끌어 돌리고 위아래로 끌어 높이를 바꿔요. 두 손가락을 벌리면
            확대돼요. A~F를 눌러 정원을 살펴보세요.
          </p>
          <button
            className={s.all}
            type="button"
            aria-pressed={focus === -1}
            onClick={() => inspect(-1)}
          >
            학교 전체 보기
          </button>
          <div className={s.beds}>
            {tourNames.map((name, i) => (
              <button
                type="button"
                key={name}
                aria-pressed={focus === i}
                onClick={() => inspect(i)}
              >
                <b>{letters[i]}</b>
                <span>{name}</span>
                {plans[i] && (
                  <small>{elementCount(plans[i].plan.items)}개</small>
                )}
              </button>
            ))}
          </div>
          {focus >= 0 && groups[focus].length > 1 && (
            <div className={s.versions}>
              <p>같은 곳의 다른 설계</p>
              {groups[focus].map((c, j) => (
                <button
                  key={j}
                  type="button"
                  aria-pressed={plans[focus] === c}
                  onClick={() => select({ ...selected, [focus]: j })}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
          <p className={s.note}>
            학교 사진과 배치도를 참고한 수업용 모형이에요. 구역마다 설계
            하나씩을 보여 주며, 위치와 크기는 실제와 다를 수 있어요.
          </p>
        </div>
      </div>
    </dialog>
  );
}

export function GardenOrbit({
  options,
  initial = -1,
  label = "학교 360° 보기",
}: {
  options: () => Choice[];
  initial?: number;
  label?: string;
}) {
  const [snapshot, open] = useState<Choice[]>();
  return (
    <>
      <button
        type="button"
        className={s.launch}
        aria-haspopup="dialog"
        onClick={() => open(options())}
      >
        <svg
          width="23"
          height="20"
          viewBox="0 0 26 22"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M8 15C4 14 1 12.6 1 10c0-3 5-5 12-5s12 2.2 12 5c0 2.7-4.1 5-11 5H9m4-4-4 4 4 4" />
        </svg>{" "}
        {label}
      </button>
      {snapshot &&
        createPortal(
          <Viewer
            initial={initial}
            choices={snapshot}
            close={() => open(undefined)}
          />,
          document.body,
        )}
    </>
  );
}
