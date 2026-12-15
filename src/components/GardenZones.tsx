"use client";
import { useState, useEffect } from "react";
import { asset, clamp, quota, type Seat, type Zone } from "@/lib/florist";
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
  const z = zones[i];
  function patch(p: Partial<Zone>) {
    change(zones.map((v, k) => (k === i ? { ...v, ...p } : v)));
  }
  return (
    <div className={s.box}>
      <h3>전경 한 장으로 꾸미는 여섯 정원</h3>
      <p>
        아래에서 구역을 고른 뒤 사진을 눌러 옮기세요. 보이는 장소에 맞게 이름과
        범위를 바꿀 수 있어요. 한 곳에 5명까지 참여합니다.
      </p>
      <div
        className={s.map}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          patch({
            x: clamp((e.clientX - r.left) / r.width - z.w / 2, 1 - z.w),
            y: clamp((e.clientY - r.top) / r.height - z.h / 2, 1 - z.h),
          });
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="수업 전경" src={photo} />
        {zones.map((v, k) => (
          <span key={k} data-active={i === k} style={rect(v)}>
            {letters[k]}
          </span>
        ))}
      </div>
      {zones.map((_, k) => (
        <button
          type="button"
          key={k}
          aria-pressed={i === k}
          onClick={() => pick(k)}
        >
          {letters[k]}
        </button>
      ))}
      <label>
        구역 이름{" "}
        <input
          maxLength={30}
          value={z.name}
          onChange={(e) => patch({ name: e.target.value })}
          onBlur={() => {
            if (!z.name.trim()) patch({ name: letters[i] + " 정원" });
          }}
        />
      </label>
      <label>
        너비{" "}
        <input
          type="range"
          min="10"
          max="80"
          value={Math.round(z.w * 100)}
          onChange={(e) => {
            const w = +e.target.value / 100;
            patch({ w, x: Math.min(z.x, 1 - w) });
          }}
        />
      </label>
      <label>
        높이{" "}
        <input
          type="range"
          min="10"
          max="80"
          value={Math.round(z.h * 100)}
          onChange={(e) => {
            const h = +e.target.value / 100;
            patch({ h, y: Math.min(z.y, 1 - h) });
          }}
        />
      </label>
    </div>
  );
}
export function ClassMap({ project }: { project: SchoolProject }) {
  const { seats, error } = useRoom(project.classCode);
  const [selected, pick] = useState<Record<number, number>>({});
  const zones = project.zones;
  if (!zones) return null;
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
            <span key={i} style={rect(z)}>
              {view?.plan?.items.map((t, k) => (
                <i
                  key={k}
                  style={{
                    left: pct(t.x),
                    top: pct(t.y),
                    width: pct(t.size),
                    height: pct(t.size),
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
