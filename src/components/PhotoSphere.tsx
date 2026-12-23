"use client";
import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type Ref,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  tourNames,
  groundAnchor,
  groundAsset,
  sceneUrl,
  expandPlan,
  groundPath,
  moveOnGround,
  onGround,
} from "@/lib/campus-tour";
import {
  defaultSize,
  fits,
  isGravel,
  isTree,
  removeItem,
  type Plan,
  type Point,
  type Zone,
} from "@/lib/florist";
import { surveyDrop, surveyMove } from "@/lib/survey-orbit";
import {
  bedAspect,
  bedFrame,
  bedPoint,
  brushDistance,
} from "@/lib/panorama-placement";
import {
  fitCamera,
  home,
  aimCamera,
  loadPanorama,
  paintPanorama,
  type PhotoCamera,
  type Panorama,
} from "@/lib/garden-panorama";
import { PlantedItems } from "./PlantedItems";
import { PlantSizeControls } from "./PlantSizeControls";
import { OrbitPreview } from "./student/OrbitEditor";
import { boseongOrbit } from "@/lib/boseong-orbit";
import { gardenSceneIndex, makeBoseongDraft } from "@/lib/scene-packs";
import s from "./PhotoSphere.module.css";

export type PhotoMemory = { place: number; camera: PhotoCamera };
type ScreenPoint = { clientX: number; clientY: number };
type Edit = {
  tools: Ref<{ drop: (kind: number, point: ScreenPoint) => void }>;
  plan: Plan;
  kind: number;
  active: number;
  width: number;
  erase: boolean;
  busy: boolean;
  rotateOnly: boolean;
  free: (value: boolean) => void;
  onEdit: (p: Plan, i: number) => void;
  onSize: (size: number) => void;
  onDelete: () => void;
  onSelect: (index: number) => void;
  onError: (message: string) => void;
  onErased: () => void;
};
type Action = {
  start: Point;
  camera: PhotoCamera;
  distance: number;
  moved: boolean;
  item: number;
  noTap: boolean;
  trail?: Plan["items"];
  movedItems?: Plan["items"];
};
type Scene = { image: string; zone: Zone };
type Props = {
  place: number;
  scene?: Scene;
  initialAngle?: number;
  plan?: Plan;
  onReturn?: () => void;
  cameraRef?: RefObject<PhotoMemory | null>;
  edit?: Edit;
};
const norm = (p: ScreenPoint, r: DOMRect) => ({
  x: (p.clientX - r.left) / r.width,
  y: (p.clientY - r.top) / r.height,
});
const dist = (a: Point, b: Point) =>
  Math.hypot(((a.x - b.x) * 1672) / 941, a.y - b.y);
const mid = (a: Point, b: Point) => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
function initialView(angle: number) {
  return { ...home, yaw: Number.isFinite(angle) ? angle : 0 };
}
export function PhotoSphere(props: Props) {
  const { scene, place, plan, edit, initialAngle } = props;
  const site = gardenSceneIndex(scene?.image);
  const [photo, setPhoto] = useState(!!initialAngle);
  const zone = scene?.zone;
  const model = useMemo(() => {
    if (edit || site < 0 || !zone) return;
    // A submitted team plan may omit its outline. The reference image still identifies the bed.
    const shape = zone.outline?.length ? zone : makeBoseongDraft()?.zones[site];
    if (shape) return boseongOrbit([{ ...shape, name: zone.name }], [site]);
  }, [site, zone, edit]);
  if (!model) return <PictureView {...props} />;
  if (!photo)
    return (
      <OrbitPreview
        key={site}
        boseong={model}
        plan={plan}
        place={place}
        showPhoto={() => setPhoto(true)}
      />
    );
  return <PictureView {...props} toOrbit={() => setPhoto(false)} />;
}

function PictureView({
  toOrbit,
  place,
  scene,
  initialAngle = 0,
  plan,
  onReturn,
  cameraRef,
  edit,
}: Props & { toOrbit?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [camera, setCamera] = useState(() =>
    fitCamera(initialView(initialAngle)),
  );
  const [images, load] = useState<Panorama>();
  const [failed, fail] = useState(false);
  const [retry, refresh] = useState(0);
  const [guide, setGuide] = useState(false);
  const [draft, preview] = useState<Plan["items"]>();
  const fingers = useRef(new Map<number, Point>());
  const gesture = useRef<Action | null>(null);
  const extended = images?.extended ?? true;
  const source = scene?.image;
  const rooted = gardenSceneIndex(source) >= 0;
  const zone = scene?.zone;
  useEffect(() => {
    let closed = false;
    loadPanorama(place, source)
      .then((value) => {
        if (!closed) {
          load(value);
          const previous = cameraRef?.current;
          setCamera((c) =>
            fitCamera(
              previous?.place === place ? previous.camera : c,
              value.extended,
            ),
          );
        }
      })
      .catch(() => {
        if (!closed) fail(true);
      });
    return () => {
      closed = true;
    };
  }, [place, source, retry, cameraRef]);
  useLayoutEffect(() => {
    if (images && canvas.current) paintPanorama(canvas.current, images, camera);
    if (images && cameraRef) cameraRef.current = { camera, place };
  }, [images, camera, cameraRef, place]);
  const view = bedFrame(camera, zone);
  const pct = (n: number) => n * 100 + "%";
  const active = edit && !edit.rotateOnly && !edit.busy;
  const painting = !!(edit && active && isGravel(edit.kind));
  const reset = () => {
    setCamera(home);
    setGuide(false);
    edit?.onError("");
  };
  function look(change: Partial<PhotoCamera>) {
    setCamera((c) => fitCamera({ ...c, ...change }, extended));
  }
  function add(k: number, p: Point) {
    if (!edit || edit.busy) return;
    const items = edit.plan.items;
    const erasing = isGravel(k) && edit.erase && edit.kind === k;
    const candidate = {
      ...p,
      kind: k,
      size: isGravel(k) ? edit.width : defaultSize(k, rooted),
    };
    const added = zone
      ? surveyDrop(zone, candidate, !isGravel(k), rooted)
      : onGround(place, p)
        ? candidate
        : undefined;
    if (erasing && (zone || added)) {
      const id = items.findLastIndex(
        (t) => isGravel(t.kind) && brushDistance(t, p, zone) <= 0.62,
      );
      if (id < 0) {
        edit.onError("지울 자갈길을 눌러 주세요.");
        return;
      }
      edit.onEdit({ ...edit.plan, items: removeItem(items, id) }, -1);
      edit.onErased();
      return;
    }
    if (!added) {
      setGuide(true);
      edit.onError(
        zone
          ? "점선 안쪽의 흙을 눌러 주세요. 화단이 안 보이면 ‘처음 방향’을 눌러요."
          : "내 화단의 흙이나 보도를 눌러 주세요. 화단이 안 보이면 ‘처음 방향’을 눌러요.",
      );
      return;
    }
    edit.onEdit(
      { ...edit.plan, items: [...items, added] },
      isGravel(k) ? -1 : items.length,
    );
  }
  useImperativeHandle(edit?.tools, () => ({
    drop(k: number, event: ScreenPoint) {
      if (!stage.current || !images || edit?.busy) return;
      const p = norm(event, stage.current.getBoundingClientRect());
      if (p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)
        add(k, bedPoint(view, p));
    },
  }));
  function begin(e: PointerEvent<HTMLDivElement>) {
    if (
      !images ||
      e.button > 0 ||
      edit?.busy ||
      (!fingers.current.size &&
        (e.target as HTMLElement).closest("button, [data-size-controls]")) ||
      fingers.current.size >= 2
    )
      return;
    const r = e.currentTarget.getBoundingClientRect(),
      pt = norm(e, r);
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, pt);
    const [a, b] = fingers.current.values();
    preview(undefined);
    edit?.onError("");
    if (b) {
      gesture.current = {
        start: mid(a, b),
        distance: Math.max(0.005, dist(a, b)),
        camera,
        moved: true,
        item: -1,
        noTap: true,
      };
      return;
    }
    const plant = (e.target as HTMLElement).closest<HTMLElement>("[data-idx]");
    const item = active && !painting && plant ? Number(plant.dataset.idx) : -1;
    const g: Action = {
      start: pt,
      distance: 0,
      camera,
      moved: false,
      item,
      noTap: false,
    };
    gesture.current = g;
    const p = bedPoint(view, pt);
    if (
      painting &&
      edit &&
      !edit.erase &&
      (zone ? fits(zone, { ...p, size: edit.width }) : onGround(place, p))
    ) {
      const stroke =
        edit.plan.items.reduce((n, t) => Math.max(n, t.stroke ?? 0), 0) + 1;
      g.trail = [{ ...p, kind: edit.kind, size: edit.width, stroke }];
    }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || !fingers.current.has(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect(),
      pt = norm(e, r);
    fingers.current.set(e.pointerId, pt);
    const [a, b] = fingers.current.values();
    if (b && g.distance) {
      setCamera(
        aimCamera(
          g.camera,
          g.start,
          mid(a, b),
          dist(a, b) / g.distance,
          extended,
        ),
      );
      return;
    }
    if (
      !g.moved &&
      Math.hypot((pt.x - g.start.x) * r.width, (pt.y - g.start.y) * r.height) <
        6
    )
      return;
    g.moved = true;
    const frame = bedFrame(g.camera, zone);
    if (active && edit && g.trail) {
      const prev = g.trail[g.trail.length - 1],
        pos = bedPoint(frame, pt);
      if (
        zone ? !fits(zone, { ...pos, size: prev.size }) : !onGround(place, pos)
      )
        return;
      const steps = Math.floor(brushDistance(prev, pos, zone) / 0.21);
      for (let i = 1; i <= steps; i++) {
        const t = {
          ...prev,
          x: prev.x + ((pos.x - prev.x) * i) / steps,
          y: prev.y + ((pos.y - prev.y) * i) / steps,
        };
        if (zone ? fits(zone, t) : onGround(place, t)) g.trail.push(t);
      }
      preview([...edit.plan.items, ...g.trail]);
      return;
    }
    if (active && edit && g.item >= 0 && !g.noTap) {
      const item = edit.plan.items[g.item];
      if (!item) return;
      const target = {
        x: item.x + (pt.x - g.start.x) / frame.w,
        y: item.y + (pt.y - g.start.y) / frame.h,
      };
      const pos = zone
        ? surveyMove(zone, item, target, rooted)
        : moveOnGround(place, target);
      g.movedItems = edit.plan.items.map((v, i) =>
        i === g.item ? { ...item, ...pos } : v,
      );
      preview(g.movedItems);
      return;
    }
    setCamera(aimCamera(g.camera, g.start, pt, 1, extended));
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    if (!fingers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    const [remaining] = fingers.current.values();
    gesture.current = remaining
      ? {
          camera,
          start: remaining,
          distance: 0,
          noTap: true,
          item: -1,
          moved: true,
        }
      : null;
    preview(undefined);
    if (!g || g.noTap || !edit || !active || e.type !== "pointerup") return;
    if (g.trail)
      edit.onEdit(
        { ...edit.plan, items: [...edit.plan.items, ...g.trail] },
        -1,
      );
    else if (g.item >= 0) {
      if (g.movedItems)
        edit.onEdit({ ...edit.plan, items: g.movedItems }, g.item);
      else edit.onSelect(g.item);
    } else if (!g.moved)
      add(edit.kind, bedPoint(bedFrame(g.camera, zone), g.start));
  }
  const angle = Math.round(camera.yaw);
  const label = (zone?.name ?? tourNames[place]) + " 360° 예상 풍경";
  const items =
    draft ??
    edit?.plan.items ??
    (plan ? (zone ? plan.items : expandPlan(plan).items) : []);
  const chosen = edit && items[edit.active];
  const noBed =
    !!edit &&
    (view.x >= 0.94 ||
      view.x + view.w <= 0.06 ||
      view.y + (zone ? 0 : 0.66) * view.h >= 1.02 ||
      view.y + view.h < 0.12);
  const hint = !images
    ? "주변 풍경을 불러오는 중이에요…"
    : !extended
      ? "위아래 풍경을 불러오지 못했어요. 확대해서 움직여 보세요."
      : !active
        ? "사진을 상하좌우로 끌어 보세요. 두 손가락으로 확대하거나 줄일 수 있어요."
        : noBed
          ? "‘처음 방향’을 누르면 내 화단으로 돌아와요."
          : painting
            ? edit?.erase
              ? "지울 자갈길을 눌러요."
              : "흙 위를 쓸어 자갈길을 그려요. 두 손가락으로 화면을 옮겨요."
            : "바닥을 톡 눌러 심고, 식물을 끌어 옮겨요. 빈 곳을 끌면 풍경이 움직여요.";
  return (
    <div className={s.viewer}>
      <div
        className={s.scene}
        ref={stage}
        data-panorama={place}
        data-angle={angle}
        data-ready={!!images}
        data-lift={camera.lift.toFixed(4)}
        data-zoom={camera.zoom.toFixed(3)}
        data-edit={!!edit}
        data-placing={!!active}
        tabIndex={0}
        role="group"
        aria-label={label}
        onKeyDown={(e) => {
          if (e.currentTarget !== e.target || !images) return;
          switch (e.key) {
            case "ArrowLeft":
              look({ yaw: camera.yaw - 12 / camera.zoom });
              break;
            case "ArrowRight":
              look({ yaw: camera.yaw + 12 / camera.zoom });
              break;
            case "ArrowUp":
              look({ lift: camera.lift + 0.14 / camera.zoom });
              break;
            case "ArrowDown":
              look({ lift: camera.lift - 0.14 / camera.zoom });
              break;
            case "Home":
              reset();
              break;
            case "+":
            case "=":
              look({ zoom: camera.zoom * 1.24 });
              break;
            case "-":
              look({ zoom: camera.zoom / 1.24 });
              break;
            default:
              return;
          }
          e.preventDefault();
        }}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
      >
        {!images ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={source ?? sceneUrl(place)} alt={label} draggable={false} />
        ) : (
          <canvas
            ref={canvas}
            width={images.viewWidth}
            height={images.viewHeight}
            aria-label={label}
          />
        )}
        {images && (items.length > 0 || guide) && (
          <div
            className={s.bed}
            data-passive={!active || painting}
            style={{
              left: pct(view.x),
              top: pct(view.y),
              width: pct(view.w),
              height: pct(view.h),
            }}
          >
            {guide && (
              <svg
                className={s.guide}
                viewBox="0 0 600 338"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d={
                    zone
                      ? "M" +
                        zone.outline
                          ?.map((p) => [p.x * 600, p.y * 338].join(" "))
                          .join(" L") +
                        " Z"
                      : groundPath(place) + " L600 338 L0 338 Z"
                  }
                  fill="#7dc8911f"
                  stroke="#fff"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            )}
            {zone ? (
              <BedItems items={items} zone={zone} active={edit?.active ?? -1} />
            ) : (
              <PlantedItems
                grounded
                items={items}
                active={edit?.active ?? -1}
              />
            )}
          </div>
        )}
        {images && edit && active && !painting && !draft && chosen && (
          <PlantSizeControls
            x={view.x + chosen.x * view.w}
            y={view.y + chosen.y * view.h}
            item={chosen}
            rooted={rooted}
            onSize={edit.onSize}
            onDelete={edit.onDelete}
          />
        )}
        <div className={s.tag}>
          {scene ? "AI 예상 사진" : "360°　AI 예상 공간"}
        </div>
        {onReturn && (
          <button type="button" className={s.back} onClick={onReturn}>
            {scene ? "학교 사진 보기" : "실제 전경 보기"}
          </button>
        )}
        {edit && (
          <button
            className={s.back}
            aria-pressed={edit.rotateOnly}
            onClick={() => {
              edit.free(!edit.rotateOnly);
              edit.onError("");
            }}
          >
            {edit.rotateOnly ? "배치로 돌아가기" : "둘러보기"}
          </button>
        )}
      </div>
      <div className={s.bar}>
        {toOrbit ? (
          <button type="button" className={s.reset} onClick={toOrbit}>
            360°로 돌아가기
          </button>
        ) : (
          <output aria-live="off">{angle}°</output>
        )}
        {!scene && (
          <input
            aria-label="사진 회전 각도"
            type="range"
            min="0"
            max="360"
            step="1"
            value={angle}
            disabled={!images}
            onChange={(e) => look({ yaw: +e.target.value })}
          />
        )}
        <div className={s.controls}>
          {[-1, 1].map((dir) => (
            <button
              type="button"
              key={dir}
              disabled={!images}
              className={s.icon}
              aria-label={
                dir < 0 ? "사진 왼쪽으로 회전" : "사진 오른쪽으로 회전"
              }
              onClick={() =>
                look({ yaw: camera.yaw + (dir * 25) / camera.zoom })
              }
            >
              <Chevron angle={dir < 0 ? -90 : 90} />
            </button>
          ))}
          {[1, -1].map((dir) => (
            <button
              type="button"
              key={dir}
              disabled={!images}
              className={s.icon}
              aria-label={dir > 0 ? "위쪽 보기" : "아래쪽 보기"}
              onClick={() =>
                look({ lift: camera.lift + (dir * 0.24) / camera.zoom })
              }
            >
              <Chevron angle={dir > 0 ? 0 : 180} />
            </button>
          ))}
          <button
            type="button"
            className={s.icon}
            disabled={!images || camera.zoom <= 1}
            aria-label="사진 축소"
            onClick={() => look({ zoom: camera.zoom / 1.3 })}
          >
            −
          </button>
          <button
            type="button"
            className={s.icon}
            disabled={!images || camera.zoom >= 3}
            aria-label="사진 확대"
            onClick={() => look({ zoom: camera.zoom * 1.3 })}
          >
            ＋
          </button>
          <button
            type="button"
            className={s.reset}
            disabled={!images}
            onClick={reset}
          >
            처음 방향
          </button>
        </div>
      </div>
      {failed ? (
        <div role="alert">
          사진을 불러오지 못했어요.{" "}
          <button
            type="button"
            onClick={() => {
              fail(false);
              refresh((t) => t + 1);
            }}
          >
            다시 열기
          </button>
        </div>
      ) : (
        <div className={s.hint}>
          {hint}
          {edit && (
            <button
              type="button"
              aria-pressed={guide}
              onClick={() => setGuide(!guide)}
            >
              {guide ? "안내선 숨기기" : "배치 범위"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
// Same centered sprites, layer order and relative dimensions as the still
// photo and AI mask. The square hit target ignores unused space on either side.
export function BedItems({
  items,
  zone,
  active,
}: {
  items: Plan["items"];
  zone: Pick<Zone, "x" | "y" | "w" | "h">;
  active: number;
}) {
  const wide = bedAspect(zone) >= 1;
  return items.map((item, index) => (
    <span
      key={index}
      className={s.material}
      data-idx={index}
      data-selected={active === index}
      data-gravel={isGravel(item.kind)}
      style={{
        left: item.x * 100 + "%",
        top: item.y * 100 + "%",
        width: wide ? "auto" : item.size * 100 + "%",
        height: wide ? item.size * 100 + "%" : "auto",
        backgroundImage: "url(" + groundAsset(item.kind) + ")",
        transformOrigin:
          "50% " +
          (isTree(item.kind) ? groundAnchor(item.kind) * 100 : 50) +
          "%",
        transform:
          "translate(-50%, -" +
          (isTree(item.kind) ? groundAnchor(item.kind) * 100 : 50) +
          "%) rotate(" +
          (item.rotation ?? 0) +
          "deg)",
      }}
    />
  ));
}

function Chevron({ angle }: { angle: number }) {
  return (
    <svg
      style={{ transform: "rotate(" + angle + "deg)" }}
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 15 6-6 6 6" />
    </svg>
  );
}
type ReviewProps = { plan: Plan; scene?: Scene };
function Review({ plan, scene, close }: ReviewProps & { close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => {
      el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={s.modal}
      onCancel={close}
      aria-label={scene ? "360° 정원 보기" : "360° 사진 보기"}
    >
      <div className={s.head}>
        <strong>
          {"ABCDEF"[plan.place]}　{scene?.zone.name ?? tourNames[plan.place]}
        </strong>
        <button type="button" onClick={close}>
          {scene ? "닫기" : "사진 닫기"}
        </button>
      </div>
      <PhotoSphere place={plan.place} plan={plan} scene={scene} />
    </dialog>
  );
}
export function PhotoReview({ plan, scene }: ReviewProps) {
  const [opened, open] = useState(false);
  return (
    <>
      <button type="button" className={s.launch} onClick={() => open(true)}>
        {scene ? "360° 정원 보기" : "360° 사진 보기"}
      </button>
      {opened &&
        createPortal(
          <Review plan={plan} scene={scene} close={() => open(false)} />,
          document.body,
        )}
    </>
  );
}
