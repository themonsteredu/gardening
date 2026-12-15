"use client";
import { useRef, useState, type PointerEvent } from "react";
import type { SchoolProject } from "@/domain/models";
import {
  asset,
  clamp,
  design,
  gardenNotes,
  moods,
  palette,
  places,
  type Plan,
} from "@/lib/florist";
import { translateGarden } from "@/lib/florist";
import { DEMO_MINI_GARDEN_KIT } from "@/data/demo-mini-garden";
import { getStudentMiniGardenDesignStorageKey } from "@/lib/project-store";
import { writeBrowserStorage } from "@/lib/use-browser-storage";
import s from "./Florist.module.css";

const initial: Plan = {
  place: 0,
  mood: 0,
  x: 0.25,
  y: 0.52,
  w: 0.5,
  h: 0.38,
  items: [],
};
const pct = (x: number) => x * 100 + "%";
function restore(key: string) {
  try {
    return design.parse(JSON.parse(localStorage.getItem(key) ?? "null"));
  } catch {
    return initial;
  }
}
export default function Florist({
  project,
  session,
  nickname,
  legacy,
  next,
}: {
  project: SchoolProject;
  session: string;
  nickname: string;
  legacy: () => void;
  next: () => void;
}) {
  const key = "schoolPlus:" + project.id + ":" + session;
  const source = project.campusModel?.frontPhoto;
  const bongsun =
    project.campusModel?.kind === "bongsun" ||
    project.classCode === "BONGSUN3D";
  const photo = source || "/assets/schools/bongsun/front-reference.jpg";
  const [d, set] = useState(() => restore(key));
  const [step, go] = useState(0);
  const [active, select] = useState(-1);
  const [kind, pick] = useState(0);
  const [busy, wait] = useState(false);
  const [error, note] = useState("");
  const [result, show] = useState("");
  const [compare, toggle] = useState(false);
  const [missing, setMissing] = useState(false);
  const [count, used] = useState(() =>
    typeof window === "undefined"
      ? 0
      : Number(sessionStorage.getItem(key + ":count") || 0),
  );
  const drag = useRef(-1);
  const [ratio, resize] = useState(1.6);
  const chosen = d.items[active];
  function update(p: Partial<Plan>) {
    const value = { ...d, ...p };
    set(value);
    note("");
    toggle(false);
    if (result) {
      URL.revokeObjectURL(result);
      show("");
    }
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      note("기기 저장 공간이 부족해요. 화면을 닫기 전에 설계도를 인쇄하세요.");
    }
  }
  function point(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - r.left) / r.width),
      y: clamp((e.clientY - r.top) / r.height),
    };
  }
  function moveArea(e: PointerEvent<HTMLDivElement>) {
    if (step !== 0) return;
    const { x, y } = point(e);
    update({ x: clamp(x - d.w / 2, 1 - d.w), y: clamp(y - d.h / 2, 1 - d.h) });
  }
  function place(e: PointerEvent<HTMLDivElement>, start: boolean) {
    if (step !== 1) return;
    const p = point(e);
    if (start) {
      e.currentTarget.setPointerCapture(e.pointerId);
      const target = (e.target as HTMLElement).closest("[data-idx]");
      if (!target) {
        if (d.items.length >= 24) {
          note("재료는 24개까지 놓을 수 있어요.");
          return;
        }
        drag.current = d.items.length;
        select(d.items.length);
        update({
          items: [...d.items, { ...p, kind, size: kind < 2 ? 0.38 : 0.23 }],
        });
        return;
      }
      drag.current = Number(target.getAttribute("data-idx"));
      select(drag.current);
      return;
    }
    if (drag.current >= 0 && e.currentTarget.hasPointerCapture(e.pointerId)) {
      update({
        items: d.items.map((v, i) => (i === drag.current ? { ...v, ...p } : v)),
      });
    }
  }
  function openKit() {
    const storage = getStudentMiniGardenDesignStorageKey(session);
    if (
      project.miniGardenKitId === DEMO_MINI_GARDEN_KIT.id &&
      !localStorage.getItem(storage)
    ) {
      const entry = {
        id: "mini-design-" + session,
        studentSessionId: session,
        miniGardenKitId: project.miniGardenKitId,
        ...translateGarden(d),
        makingSteps: [],
        completedMakingStepIds: [],
        renderedImageUrl: null,
        finalPhotoUrl: null,
        finalPhotoStorageKey: null,
        finalPhotoName: null,
        finalPhotoMimeType: null,
        finalPhotoUploadedAt: null,
        finalComparisonChecklistIds: [],
        finalComparisonReflection: "",
        completedAt: null,
      };
      writeBrowserStorage("local", storage, JSON.stringify(entry));
    }
    next();
  }
  async function renderAI() {
    wait(true);
    note("");
    try {
      const response = await fetch("/api/florist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: project.classCode, session, plan: d }),
      });
      if (!response.ok) {
        note((await response.json()).error);
        return;
      }
      const blob = await response.blob();
      if (result) URL.revokeObjectURL(result);
      show(URL.createObjectURL(blob));
      toggle(false);
      used(count + 1);
      sessionStorage.setItem(key + ":count", String(count + 1));
    } catch {
      note("연결을 확인해 주세요. 내 설계는 그대로예요.");
    } finally {
      wait(false);
    }
  }
  const titles = [
    "어디에 자연을 더할까요?",
    "선택한 공간을 직접 꾸며요",
    "내 설계와 AI 시안을 비교해요",
    "내 정원을 유리병에 담아요",
  ];
  const editing = step === 1;

  const canAI = source && project.sharedClass;
  return (
    <main className={s.wrap}>
      <div className={s.top}>
        <b>MOAKIT SCHOOL+　/　플로리스트</b>
        <span>
          {project.schoolName} · {nickname}
        </span>
        <button onClick={legacy} disabled={busy}>
          기존 3D 수업
        </button>
      </div>
      <div className={s.steps}>
        {["공간 선택", "정원 꾸미기", "AI 시안", "테라리움"].map((v, i) => (
          <span key={v} data-on={step === i}>
            0{i + 1}　{v}
          </span>
        ))}
      </div>
      <h1>{titles[step]}</h1>
      <section className={s.grid}>
        <div>
          <div
            style={{ aspectRatio: editing ? (ratio * d.w) / d.h : ratio }}
            className={s.frame}
            data-edit={editing}
            onPointerDown={(e) => {
              if (step === 0) {
                e.currentTarget.setPointerCapture(e.pointerId);
                moveArea(e);
              }
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) moveArea(e);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt="학교 전경"
              draggable={false}
              src={photo}
              onLoad={(e) =>
                resize(
                  e.currentTarget.naturalWidth / e.currentTarget.naturalHeight,
                )
              }
              onError={() => setMissing(true)}
              style={
                editing
                  ? {
                      width: pct(1 / d.w),
                      height: pct(1 / d.h),
                      left: pct(-d.x / d.w),
                      top: pct(-d.y / d.h),
                    }
                  : {}
              }
            />
            {result && !compare && step >= 2 && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={s.ai} src={result} alt="AI가 그린 정원 예상도" />
            )}
            <div
              className={s.area}
              data-zone={step === 0}
              style={
                editing
                  ? { inset: 0 }
                  : {
                      left: pct(d.x),
                      top: pct(d.y),
                      width: pct(d.w),
                      height: pct(d.h),
                    }
              }
              onPointerDown={(e) => place(e, true)}
              onPointerMove={(e) => place(e, false)}
              onLostPointerCapture={() => {
                drag.current = -1;
              }}
            >
              {(!result || compare || step < 2) &&
                d.items.map((item, i) => (
                  <span
                    key={i}
                    data-idx={i}
                    data-selected={editing && i === active}
                    style={{
                      left: pct(item.x),
                      top: pct(item.y),
                      width: pct(item.size),
                      height: pct(item.size),
                      backgroundImage: "url(" + asset(item.kind) + ")",
                    }}
                  />
                ))}
            </div>
          </div>
          <p>
            {!source && !bongsun
              ? "연습 사진 · 봉선중학교 (수업 사진 미등록)"
              : project.schoolName}
            　/　{places[d.place]}　·　{moods[d.mood]}
          </p>
          {missing && (
            <p role="alert">
              사진을 불러오지 못했어요. 선생님께 사진 등록을 요청하세요.
            </p>
          )}
          {step === 0 && (
            <p>
              사진을 누르거나 끌어 초록 테두리를 옮겨요. 출입구와 운동하는
              자리는 비워 주세요.
            </p>
          )}
          {editing && (
            <p>
              재료를 고르고 사진을 톡 누르세요. 놓은 재료를 끌어서 옮길 수
              있어요.
            </p>
          )}
        </div>
        <aside>
          {step === 0 && (
            <>
              <strong>꾸밀 곳을 고르고 위치를 맞춰요</strong>
              <div className={s.choices}>
                {places.map((p, i) => (
                  <button
                    key={p}
                    aria-pressed={d.place === i}
                    onClick={() => {
                      const [x, y, w, h] = [
                        [0.25, 0.52, 0.5, 0.38],
                        [0.48, 0.65, 0.31, 0.35],
                        [0.67, 0.47, 0.3, 0.52],
                        [d.x, d.y, d.w, d.h],
                      ][i];
                      update({ place: i, x, y, w, h });
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <label>
                구역 너비
                <input
                  type="range"
                  min="22"
                  max="80"
                  value={Math.round(d.w * 100)}
                  onChange={(e) => {
                    const w = Number(e.target.value) / 100;
                    update({ w, x: clamp(d.x + (d.w - w) / 2, 1 - w) });
                  }}
                />
              </label>
              <label>
                구역 높이
                <input
                  type="range"
                  min="18"
                  max="80"
                  value={Math.round(d.h * 100)}
                  onChange={(e) => {
                    const h = Number(e.target.value) / 100;
                    update({ h, y: clamp(d.y + (d.h - h) / 2, 1 - h) });
                  }}
                />
              </label>
              <label>
                누구를 위한 공간일까요?
                <select
                  value={d.mood}
                  onChange={(e) => update({ mood: Number(e.target.value) })}
                >
                  {moods.map((m, i) => (
                    <option key={m} value={i}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {editing && (
            <>
              <strong>정원 재료　{d.items.length} / 24</strong>
              <div className={s.choices}>
                {palette.map(([name], i) => (
                  <button
                    key={name}
                    aria-pressed={kind === i}
                    onClick={() => {
                      pick(i);
                      select(-1);
                    }}
                  >
                    <i style={{ backgroundImage: "url(" + asset(i) + ")" }} />
                    {name}
                  </button>
                ))}
              </div>
              {chosen && (
                <label>
                  {palette[chosen.kind][0]} 크기
                  <input
                    type="range"
                    min="10"
                    max="60"
                    value={chosen.size * 100}
                    onChange={(e) =>
                      update({
                        items: d.items.map((v, i) =>
                          i === active
                            ? { ...v, size: Number(e.target.value) / 100 }
                            : v,
                        ),
                      })
                    }
                  />
                </label>
              )}
              <button
                disabled={!chosen}
                onClick={() => {
                  update({ items: d.items.filter((_, i) => i !== active) });
                  select(-1);
                }}
              >
                선택 삭제
              </button>
              <button
                disabled={!d.items.length}
                onClick={() => {
                  update({ items: d.items.slice(0, -1) });
                  select(-1);
                }}
              >
                마지막 배치 취소
              </button>
            </>
          )}
          {step === 2 && (
            <>
              <strong>
                {result
                  ? compare
                    ? "내가 직접 놓은 재료"
                    : "AI 완성 예상도"
                  : "내가 직접 놓은 재료"}
              </strong>
              <p>
                {Array.from(
                  new Set(d.items.map((i) => palette[i.kind][0])),
                ).join(" · ")}
              </p>
              <p>
                나무의 위치가 맞나요? 길을 가린 곳은 없나요? AI가 다르게
                그렸다면 배치를 고쳐 보세요.
              </p>
              {canAI ? (
                <>
                  <p>
                    선택한 사진 구역과 배치 정보가 이미지 생성 서비스로
                    전송돼요. 사람이 없는 구역을 사용하세요.
                  </p>
                  <button disabled={busy || count >= 2} onClick={renderAI}>
                    {busy
                      ? "AI가 정원을 그리는 중…"
                      : "AI 시안 만들기 (" + count + "/2)"}
                  </button>
                </>
              ) : (
                <p>
                  연습 모드에서는 내 설계로 진행해요. AI 생성은 학교 사진을
                  등록한 공유 수업에서 열려요.
                </p>
              )}
              {result && (
                <button onClick={() => toggle(!compare)}>
                  {compare ? "AI 시안 보기" : "내 배치 보기"}
                </button>
              )}
            </>
          )}
          {step === 3 && (
            <>
              <strong>나의 테라리움 설계도</strong>
              <p>
                선생님과 같은 순서로 자갈과 색모래, 흙을 쌓아요. 정원의 색을
                보고 강조할 모래색을 골라요.
              </p>
              {gardenNotes(d).map((n, i) => (
                <p key={i}>
                  {i + 1}. {n}
                </p>
              ))}
              <button onClick={() => window.print()}>설계도 인쇄</button>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className={s.actions}>
            {step > 0 && (
              <button
                disabled={busy}
                onClick={() => {
                  toggle(false);
                  go(step - 1);
                }}
              >
                이전
              </button>
            )}
            <button
              className={s.primary}
              disabled={busy || missing || (editing && !d.items.length)}
              onClick={() => {
                if (step === 3) {
                  openKit();
                  return;
                }
                toggle(false);
                go(step + 1);
              }}
            >
              {
                [
                  "이 구역 꾸미기",
                  "AI 시안으로",
                  "유리병에 담기",
                  "색모래 쌓기",
                ][step]
              }
            </button>
          </div>
        </aside>
      </section>
    </main>
  );
}
