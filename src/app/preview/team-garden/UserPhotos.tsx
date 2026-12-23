import Image from "next/image";
import { useMemo, useRef, useState, type PointerEvent } from "react";
import { SchoolPhotos } from "@/components/teacher/SchoolPhotos";
import { SurveyOrbit } from "@/components/student/SurveyOrbit";
import { GardenFilm } from "@/components/student/GardenFilm";
import {
  palette,
  fits,
  clamp,
  type Zone,
  type Plan,
  type Point,
} from "@/lib/florist";
import { groundAsset } from "@/lib/campus-tour";
import type { CampusModel } from "@/lib/campus-model";

type Area = Pick<Zone, "x" | "y" | "w" | "h">;
type Bed = { name?: string; area?: Area; items?: Plan["items"] };
type Beds = Map<string, Bed>;
const initial: Area = { x: 0.2, y: 0.63, w: 0.6, h: 0.23 };
const unit = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
const labels = "ABCDEF";
function centered(x: number, y: number, w: number, h: number): Area {
  return { x: clamp(x - w / 2, 1 - w), y: clamp(y - h / 2, 1 - h), w, h };
}
function Outline({
  src,
  saved,
  done,
  cancel,
}: {
  src: string;
  saved?: Area;
  done: (area: Area) => void;
  cancel: () => void;
}) {
  const [area, update] = useState<Area | undefined>(saved);
  const start = useRef<(Point & { id: number; previous?: Area }) | null>(null);
  const box = area || initial;
  function point(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - rect.left) / rect.width),
      y: clamp((e.clientY - rect.top) / rect.height),
    };
  }
  function adjust(e: PointerEvent<HTMLDivElement>) {
    const a = start.current;
    if (!a || a.id !== e.pointerId) return;
    const b = point(e),
      w = Math.abs(b.x - a.x),
      h = Math.abs(b.y - a.y);
    if (w < 0.025 && h < 0.025) {
      const prev = a.previous || initial;
      update(centered(a.x, a.y, prev.w, prev.h));
    } else
      update(
        centered(
          (a.x + b.x) / 2,
          (a.y + b.y) / 2,
          Math.max(w, 0.08),
          Math.max(h, 0.07),
        ),
      );
  }
  return (
    <>
      <p className="up-hint">
        사진 속 땅을 눌러 화단을 놓거나, 모서리에서 반대쪽까지 끌어 범위를 그려
        주세요.
      </p>
      <div className="up-bg">
        <div
          role="group"
          tabIndex={0}
          aria-label="화단 범위 선택. 방향키로 위치를 옮길 수 있어요."
          className="up-photo"
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = { ...point(e), id: e.pointerId, previous: area };
            adjust(e);
          }}
          onPointerMove={adjust}
          onPointerUp={(e) => {
            if (start.current?.id === e.pointerId) {
              adjust(e);
              start.current = null;
            }
          }}
          onPointerCancel={(e) => {
            if (start.current?.id === e.pointerId) {
              update(start.current.previous);
              start.current = null;
            }
          }}
          onKeyDown={(e) => {
            if (!e.key.startsWith("Arrow")) return;
            e.preventDefault();
            update({
              ...box,
              x: clamp(
                box.x +
                  (e.key === "ArrowLeft"
                    ? -0.02
                    : e.key === "ArrowRight"
                      ? 0.02
                      : 0),
                1 - box.w,
              ),
              y: clamp(
                box.y +
                  (e.key === "ArrowUp"
                    ? -0.02
                    : e.key === "ArrowDown"
                      ? 0.02
                      : 0),
                1 - box.h,
              ),
            });
          }}
        >
          {/* Local photo dimensions define the bed drawing surface. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img draggable={false} src={src} alt="화단을 그릴 학교 사진" />
          {area && (
            <div
              className="up-rect"
              style={{
                left: 100 * box.x + "%",
                top: 100 * box.y + "%",
                width: 100 * box.w + "%",
                height: 100 * box.h + "%",
              }}
            />
          )}
        </div>
      </div>
      <div className="up-controls">
        {(["w", "h"] as const).map((axis) => (
          <label key={axis}>
            {axis === "w" ? "너비" : "깊이"}
            <input
              type="range"
              disabled={!area}
              min={axis === "w" ? 8 : 7}
              max={100}
              value={Math.round(100 * box[axis])}
              onChange={(e) => {
                const n = +e.target.value / 100;
                update(
                  centered(
                    box.x + box.w / 2,
                    box.y + box.h / 2,
                    axis === "w" ? n : box.w,
                    axis === "h" ? n : box.h,
                  ),
                );
              }}
            />
          </label>
        ))}
        {saved && <button onClick={cancel}>취소</button>}
        <button
          className="up-main"
          disabled={!area}
          onClick={() => area && done(area)}
        >
          이곳에 심기
        </button>
      </div>
    </>
  );
}

export function UserPhotos({ team }: { team: number }) {
  const [list, photos] = useState<string[]>([]);
  const [editing, edit] = useState(false);
  const [busy, wait] = useState(false);
  const [name, write] = useState("");
  const [all, save] = useState<Map<number, Beds>>(() => new Map());
  const [chosen, choose] = useState("");
  const school = name.trim() || "우리 학교";
  const frames = useMemo(() => list.slice(0, 6), [list]);
  const beds = useMemo(
    () => all.get(team) || new Map<string, Bed>(),
    [team, all],
  );
  const i = Math.max(0, frames.indexOf(chosen));
  const src = frames[i];
  function change(patch: Bed) {
    save((prev) => {
      const copy = new Map(prev.get(team));
      copy.set(src, { ...copy.get(src), ...patch });
      return new Map(prev).set(team, copy);
    });
  }
  const { zones, plans, campus } = useMemo(() => {
    const zones: Zone[] = frames.map((url, j) => {
      const v = beds.get(url);
      return {
        ...(v?.area || initial),
        name: v?.name?.trim() || "화단 " + labels[j],
        outline: v?.area ? unit : undefined,
      };
    });
    const plans: Plan[] = zones.map(({ x, y, w, h }, j) => ({
      place: j,
      x,
      y,
      w,
      h,
      mood: 0,
      items: beds.get(frames[j])?.items || [],
    }));
    const campus: CampusModel = {
      id: "local-photos",
      kind: "generated",
      schoolName: school,
      region: "",
      floors: 3,
      bays: 8,
      wallColor: "#c9b6a0",
      roofColor: "#5d6e66",
      frontPhoto: frames[0],
      layout: {
        summary: "학교 사진별로 정한 화단",
        northUp: false,
        landmarks: [],
        assignments: frames.map((_, j) => j),
        views: frames.map((image, j) => ({
          image,
          groundLine: zones[j].y,
          note: zones[j].name,
        })),
        sites: zones.map((z, j) => ({
          name: z.name,
          x: z.x + z.w / 2,
          y: z.y + z.h / 2,
          photos: [j],
          certainty: "teacher",
          note: z.name,
        })),
      },
    };
    return { zones, plans, campus };
  }, [frames, beds, school]);
  return (
    <section className="up-root" aria-label="우리 학교 사진으로 정원 만들기">
      <div className="up-head">
        <label>
          학교 이름{" "}
          <input
            value={name}
            maxLength={28}
            placeholder="우리 학교"
            onChange={(e) => write(e.target.value)}
          />
        </label>
        {editing && (
          <button onClick={() => edit(false)}>사진 추가·순서 변경</button>
        )}
      </div>
      {!editing ? (
        <div className="up-picker">
          <SchoolPhotos
            localOnly
            photos={list}
            onChange={(next) => {
              const removed = list.filter((url) => !next.includes(url));
              if (
                removed.length &&
                [...all.values()].some((t) =>
                  removed.some((url) => t.get(url)?.items?.length),
                ) &&
                !window.confirm(
                  "삭제할 사진에 심은 식물이 있어요. 이 사진을 모든 모둠에서 지울까요?",
                )
              )
                return;
              if (removed.length)
                save(
                  new Map(
                    [...all].map(([k, value]) => [
                      k,
                      new Map([...value].filter(([key]) => next.includes(key))),
                    ]),
                  ),
                );
              photos(next);
            }}
            onBusy={wait}
          />
          <p className="up-hint">
            사진 한 장마다 화단 한 곳을 직접 정해요. 첫 사진을 전경으로 쓰고,
            모둠이 꾸민 화단을 이어 영상으로 만들어요. 원본은 기기 밖으로
            전송하지 않아요.
          </p>
          {list.length > 6 && (
            <p role="status" className="up-warning">
              체험판에서는 앞의 6장만 사용해요. 원하는 사진이 앞에 오도록 순서를
              바꿔 주세요.
            </p>
          )}
          <button
            className="up-main"
            disabled={busy || !frames.length}
            onClick={() => edit(true)}
          >
            {frames.length
              ? frames.length + "장으로 화단 꾸미기"
              : "사진을 먼저 골라 주세요"}
          </button>
        </div>
      ) : (
        src && (
          <>
            <div className="up-tabs" role="group" aria-label="사진별 화단">
              {frames.map((url, j) => (
                <button
                  key={j}
                  aria-pressed={i === j}
                  onClick={() => choose(url)}
                >
                  <Image alt="" src={url} width={160} height={90} unoptimized />
                  <span>
                    {labels[j]}
                    {plans[j].items.length
                      ? " · " + plans[j].items.length + "개"
                      : ""}
                  </span>
                </button>
              ))}
            </div>
            <PhotoEditor
              key={team + ":" + i}
              {...{ src, i, plans, zones, campus, change }}
              bed={beds.get(src)}
            />
            <div className="up-film">
              <GardenFilm
                key={team}
                {...{ school, team, plans, zones, campus }}
              />
            </div>
          </>
        )
      )}
      <footer>
        이 기기에서만 편집할 수 있어요. 창을 닫거나 새로 고치면 사진과 정원이
        사라져요. 완성한 영상은 기기에 저장해 주세요.
      </footer>
    </section>
  );
}
function PhotoEditor({
  src,
  i,
  bed,
  plans,
  zones,
  campus,
  change,
}: {
  src: string;
  i: number;
  bed?: Bed;
  plans: Plan[];
  zones: Zone[];
  campus: CampusModel;
  change: (patch: Bed) => void;
}) {
  const [adjusting, adjust] = useState(false);
  const [kind, material] = useState(0),
    [active, select] = useState(-1),
    [free, rotate] = useState(false),
    [message, tell] = useState("");
  const plan = plans[i];
  function apply(items: Plan["items"], id: number) {
    change({ items });
    select(id);
    tell("");
  }
  const drawing = !bed?.area || adjusting;
  return (
    <>
      <div className="up-head">
        <label>
          {labels[i]} · 장소 이름{" "}
          <input
            value={bed?.name ?? ""}
            maxLength={22}
            placeholder={"화단 " + labels[i]}
            onChange={(e) => change({ name: e.target.value })}
          />
        </label>
        {!drawing && (
          <button
            onClick={() => {
              adjust(true);
              select(-1);
              tell("");
            }}
          >
            화단 위치 다시 정하기
          </button>
        )}
      </div>
      {drawing ? (
        <Outline
          src={src}
          saved={bed?.area}
          done={(area) => {
            change({ area });
            adjust(false);
          }}
          cancel={() => adjust(false)}
        />
      ) : (
        <>
          <section className="plants up-plants" aria-label="식물 선택">
            {[0, 1, 8, 10, 2, 4].map((id) => (
              <button
                key={id}
                aria-pressed={kind === id && !free}
                onClick={() => {
                  material(id);
                  select(-1);
                  rotate(false);
                  tell("");
                }}
              >
                <Image alt="" src={groundAsset(id)} width={30} height={30} unoptimized />
                {palette[id][0]}
              </button>
            ))}
            <button
              className="remove"
              disabled={!plan.items.length}
              onClick={() =>
                apply(
                  plan.items.filter(
                    (_, j) =>
                      j !== (active >= 0 ? active : plan.items.length - 1),
                  ),
                  -1,
                )
              }
            >
              {active >= 0 ? "선택 지우기" : "마지막 식물 지우기"}
            </button>
          </section>
          {message && (
            <div role="status" className="up-warning">
              {message}
            </div>
          )}
          <SurveyOrbit
            ref={null}
            campus={campus}
            zones={zones}
            plan={plan}
            others={[]}
            kind={kind}
            active={active}
            width={0.12}
            erase={false}
            shared={true}
            overview={false}
            busy={false}
            rotateOnly={free}
            free={rotate}
            onZone={() => {}}
            onEdit={(p, j) => apply(p.items, j)}
            onDelete={() => apply(plan.items.filter((_, j) => j !== active), -1)}
            onSize={(size) => {
              const items = plan.items.map((item, j) =>
                j === active ? { ...item, size } : item,
              );
              if (!items[active] || !fits(zones[i], items[active])) {
                tell("화단 안에 있는 재료를 선택해 주세요.");
                return;
              }
              apply(items, active);
            }}
            onSelect={select}
            onError={tell}
            onErased={() => {}}
          />
        </>
      )}
    </>
  );
}
