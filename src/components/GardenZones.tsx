"use client";
import { TeamGardens } from "./TeamGardens";
import { TeacherFilms } from "./teacher/TeacherFilms";
import { CLASS_HISTORY_KEY, readSchoolClasses } from "@/lib/campus-model";
import { useBrowserStorageValue } from "@/lib/use-browser-storage";
import { useState, useEffect, useRef } from "react";
import {
  clipZone,
  outlineZone,
  type Point,
  clamp,
  type Seat,
  type Zone,
} from "@/lib/florist";
import type { SchoolProject } from "@/domain/models";
import s from "./GardenZones.module.css";
export const letters = "ABCDEF";
const pct = (n: number) => n * 100 + "%";
export function rect(z: Zone) {
  return { left: pct(z.x), top: pct(z.y), width: pct(z.w), height: pct(z.h) };
}
export async function requestRoom(data: object) {
  const res = await fetch("/api/florist/room", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await res.json();
  if (!res.ok) throw Error(body.error || "연결을 확인하세요.");
  return body;
}
export function useRoom(code?: string, editKey?: string) {
  const [seats, set] = useState<Seat[]>([]);
  const [error, warn] = useState("");
  const [tick, refresh] = useState(0);
  const [ready, loaded] = useState(false);
  useEffect(() => {
    if (!code) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const data = await requestRoom({ code, editKey });
        if (active) {
          set(data.seats);
          loaded(true);
          warn("");
        }
      } catch {
        if (active) warn("구역 현황을 다시 불러오는 중입니다.");
      } finally {
        if (active) timer = setTimeout(load, 6000);
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [code, editKey, tick]);
  return { seats, error, ready, setSeats: set, reload: () => refresh((t) => t + 1) };
}
export function ZoneSetup({
  photo,
  zones,
  change,
  onDrawing,
  zoneLetters = letters,
}: {
  zoneLetters?: string;
  onDrawing?: (drawing: boolean) => void;
  photo: string;
  zones: Zone[];
  change: (zones: Zone[]) => void;
}) {
  const [i, pick] = useState(0);
  const [points, draw] = useState<Point[]>([]);
  useEffect(() => {
    onDrawing?.(points.length > 0);
  }, [onDrawing, points.length]);
  const z = zones[i];
  const [zoom, setZoom] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const cx = z.x + z.w / 2,
    cy = z.y + z.h / 2;
  useEffect(() => {
    const box = viewport.current;
    if (!box || zoom === 1) return;
    box.scrollLeft = cx * box.scrollWidth - box.clientWidth / 2;
    box.scrollTop = cy * box.scrollHeight - box.clientHeight / 2;
  }, [cx, cy, zoom]);
  const candidate = outlineZone(z.name.trim() || zoneLetters[i] + " 정원", points);
  const count = zones.filter((v) => v.outline).length;
  function patch(v: Zone) {
    change(zones.map((a, k) => (k === i ? v : a)));
  }
  return (
    <div className={s.box}>
      <h3>정원을 만들 수 있는 곳 · {count}/{zones.length}</h3>
      <p>
        {count === zones.length
          ? "구역을 누르고 확대해서 경계를 확인하세요. 고칠 때만 화단 가장자리를 한 방향으로 3~12번 찍으세요."
          : "운동장과 건물을 피해 화단 가장자리를 한 방향으로 3~12번 찍으세요. 안쪽으로 꺾이는 화단은 나누어 지정하세요."}
      </p>
      {zones.map((v, k) => (
        <button
          type="button"
          key={k}
          aria-pressed={i === k}
          onClick={() => {
            pick(k);
            draw([]);
          }}
        >
          {zoneLetters[k]}
          {v.outline ? " ✓" : ""}
        </button>
      ))}
      <div className={s.magnify} role="group" aria-label="화단 사진 확대">
        {[1, 2, 4].map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={zoom === n}
            onClick={() => setZoom(n)}
          >
            {n === 1 ? "전체" : n + "배 확대"}
          </button>
        ))}
      </div>
      <div className={s.viewport} ref={viewport} data-zoom={zoom > 1}>
        <div
          className={s.map}
          style={{ width: zoom * 100 + "%", maxWidth: "none", margin: 0 }}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            if (points.length < 12)
              draw([
                ...points,
                {
                  x: clamp((e.clientX - r.left) / r.width),
                  y: clamp((e.clientY - r.top) / r.height),
                },
              ]);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="수업 전경" src={photo} draggable={false} />
          {zones.map((v, k) =>
            v.outline && !(k === i && points.length) ? (
              <span
                key={k}
                data-active={k === i}
                style={{
                  ...rect(v),
                  clipPath: clipZone(v),
                  display: "grid",
                  placeItems: "center",
                  border: 0,
                }}
              >
                {zoneLetters[k]}
              </span>
            ) : null,
          )}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              zIndex: 3,
            }}
          >
            {zones.map((v, k) =>
              v.outline && !(k === i && points.length) ? (
                <polygon
                  key={k}
                  points={v.outline
                    .map((p) =>
                      [(v.x + v.w * p.x) * 100, (v.y + v.h * p.y) * 100].join(
                        ",",
                      ),
                    )
                    .join(" ")}
                  fill="none"
                  stroke={i === k ? "#ffdd66" : "#fff"}
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={i === k ? 2 : 1.25}
                />
              ) : null,
            )}
            <polygon
              points={points.map((p) => p.x * 100 + "," + p.y * 100).join(" ")}
              fill={candidate ? "#00795880" : "#ffcd4455"}
              stroke="#fff"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
            {points.map((p, k) => (
              <circle
                key={k}
                cx={100 * p.x}
                cy={100 * p.y}
                r=".55"
                fill="#ffd85c"
                stroke="#183d32"
                strokeWidth=".18"
              />
            ))}
          </svg>
        </div>
      </div>
      <label>
        {zoneLetters[i]} 구역 이름{" "}
        <input
          maxLength={30}
          value={z.name}
          onChange={(e) => patch({ ...z, name: e.target.value })}
          onBlur={() => {
            if (!z.name.trim()) patch({ ...z, name: zoneLetters[i] + " 정원" });
          }}
        />
      </label>
      <button
        type="button"
        disabled={!points.length}
        onClick={() => draw(points.slice(0, -1))}
      >
        한 점 취소
      </button>
      <button
        type="button"
        onClick={() => {
          draw([]);
          patch({ ...z, outline: undefined });
        }}
      >
        다시 그리기
      </button>
      <button
        type="button"
        disabled={!candidate}
        onClick={() => {
          if (!candidate) return;
          patch(candidate);
          draw([]);
          const next = zones.findIndex((a, k) => k !== i && !a.outline);
          if (next >= 0) pick(next);
        }}
      >
        {zoneLetters[i]} 구역 확정
      </button>
      <p aria-live="polite">
        {points.length >= 3 && !candidate
          ? "조금 더 넓게, 선이 교차하지 않도록 찍어 주세요."
          : points.length
            ? points.length + "개 점을 찍었어요. 확정하면 저장됩니다."
            : count === zones.length
              ? "구역이 준비됐어요. 바꾸려면 구역을 선택하고 경계를 다시 그리세요."
              : "표시된 구역을 확정해 주세요. 한 학생이 같은 모둠의 여러 구역을 맡을 수 있어요."}
      </p>
    </div>
  );
}
export function ClassMap({ project, teacherKey }: { project: SchoolProject; teacherKey?: string }) {
  const { seats, error, reload } = useRoom(project.classCode);
  const history = useBrowserStorageValue("local", CLASS_HISTORY_KEY);
  const key = teacherKey ?? readSchoolClasses(history).find(item => item.code === project.classCode)?.teacherKey;
  const [picked, select] = useState<number>();
  const team = picked ?? (seats.length ? Math.min(...seats.map(seat => seat.seat)) : 0);
  if (!project.zones) return null;
  const tour = project.campusTour === "bongsun-v1";
  return (
    <div style={{ minWidth: 0, margin: "16px 0" }}>
      <TeacherFilms
        project={project}
        teacherKey={key}
        seats={seats}
        error={error}
        reload={reload}
        team={team}
        select={select}
      />
      <TeamGardens
        teacherChoice={{ team, select }}
        seats={seats}
        layout={project.campusModel?.layout}
        names={tour ? undefined : project.zones.map((v) => v.name)}
        photo={
          tour || project.campusModel?.layout
            ? undefined
            : project.campusModel?.frontPhoto ||
              "/assets/schools/bongsun/front-reference.jpg"
        }
      />
    </div>
  );
}
