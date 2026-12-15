"use client";
import {TourGallery} from "./CampusWalk";
import { useState, useEffect } from "react";
import {
  asset,
  clipZone,
  outlineZone,
  type Point,
  clamp,
  quota,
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
  useEffect(() => {
    if (!code) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const data = await requestRoom({ code, editKey });
        if (active) {
          set(data.seats);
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
  return { seats, error, reload: () => refresh((t) => t + 1) };
}
export function ZoneSetup({
  photo,
  zones,
  change,
}: {
  photo: string;
  zones: Zone[];
  change: (zones: Zone[]) => void;
}) {
  const [i, pick] = useState(0);
  const [points, draw] = useState<Point[]>([]);
  const z = zones[i];
  const candidate = outlineZone(z.name.trim() || letters[i] + " 정원", points);
  const count = zones.filter((v) => v.outline).length;
  function patch(v: Zone) {
    change(zones.map((a, k) => (k === i ? v : a)));
  }
  return (
    <div className={s.box}>
      <h3>정원을 만들 수 있는 곳 · {count}/6</h3>
      <p>
        운동장과 건물을 피해 화단 가장자리를 한 방향으로 3~12번 찍으세요.
        안쪽으로 꺾이는 화단은 나누어 지정하세요. 경계 밖은 원본으로 유지됩니다.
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
          {letters[k]}
          {v.outline ? " ✓" : ""}
        </button>
      ))}
      <div
        className={s.map}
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
              {letters[k]}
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
      <label>
        {letters[i]} 구역 이름{" "}
        <input
          maxLength={30}
          value={z.name}
          onChange={(e) => patch({ ...z, name: e.target.value })}
          onBlur={() => {
            if (!z.name.trim()) patch({ ...z, name: letters[i] + " 정원" });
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
        {letters[i]} 구역 확정
      </button>
      <p aria-live="polite">
        {points.length >= 3 && !candidate
          ? "조금 더 넓게, 선이 교차하지 않도록 찍어 주세요."
          : points.length
            ? points.length + "개 점을 찍었어요. 확정하면 저장됩니다."
            : "한 구역에 5명씩 참여해요. 여섯 구역을 확정하면 수업을 열 수 있어요."}
      </p>
    </div>
  );
}
export function ClassMap({ project }: { project: SchoolProject }) {
  const { seats, error } = useRoom(project.classCode);
  const [selected, pick] = useState<Record<number, number>>({});
  const zones = project.zones;
  if (!zones) return null;
  if(project.campusTour==="bongsun-v1")return <TourGallery seats={seats} error={error}/>;
  return (
    <div className={s.box}>
      <h3>
        우리 반 정원 · {seats.filter((v) => v.plan).length}명 완성 /{" "}
        {seats.length}명 참여
      </h3>
      <p>
        {error ||
          "친구 이름을 누르면 해당 구역의 설계가 바뀌어요. 한 구역에 한 작품씩 함께 볼 수 있어요."}
      </p>
      <div className={s.map}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={
            project.campusModel?.frontPhoto ||
            "/assets/schools/bongsun/front-reference.jpg"
          }
          alt="우리 반 공동 정원"
        />
        {zones.map((z, i) => {
          const list = seats.filter((v) => v.zone === i && v.plan);
          const view = list.find((v) => v.seat === selected[i]) ?? list[0];
          return (
            <span
              key={i}
              style={{
                ...rect(z),
                clipPath: z.outline ? clipZone(z) : undefined,
                border: 0,
              }}
            >
              {view?.plan?.items.map((t, k) => (
                <i
                  key={k}
                  style={{
                    left: pct(t.x),
                    top: pct(t.y),
                    width: pct(t.size),
                    height: pct(t.size),
                    transform: "translate(-50%,-50%) rotate("+(t.rotation??0)+"deg)",
                    backgroundImage: "url(" + asset(t.kind) + ")",
                  }}
                />
              ))}
              <b>
                {letters[i]} {view?.nickname}
              </b>
            </span>
          );
        })}
      </div>
      {zones.map((z, i) => {
        const list = seats.filter((v) => v.zone === i);
        return (
          <div key={i}>
            <strong>
              {letters[i]}　{z.name}　{list.length}/{quota}
            </strong>{" "}
            {list.map((v) => (
              <button
                type="button"
                key={v.seat}
                disabled={!v.plan}
                aria-pressed={selected[i] === v.seat}
                onClick={() => pick({ ...selected, [i]: v.seat })}
              >
                {v.nickname}
                {!v.plan && " · 진행 중"}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
