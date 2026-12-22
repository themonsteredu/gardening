"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  filmName,
  filmRate,
  filmShots,
  type GardenFilmProps,
} from "@/lib/garden-film-script";
import s from "./GardenFilm.module.css";

type Result = { url: string; filename: string };

type FilmControls = {
  disabled?: boolean;
  prepare?: (signal: AbortSignal) => Promise<GardenFilmProps["plans"]>;
  label?: string;
};

export function GardenFilm({ disabled, prepare, label, ...props }: GardenFilmProps & FilmControls) {
  const modal = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const job = useRef<AbortController | null>(null);
  const url = useRef("");
  const heading = useId();
  const [progress, show] = useState({ percent: 0, label: "" });
  const [result, save] = useState<Result>();
  const [problem, warn] = useState("");
  const [title, name] = useState("");
  const shots = filmShots(props);
  const beds = shots
    .filter((shot) => shot.before)
    .map((shot) => "ABCDEF"[shot.place]);
  const duration = shots.reduce((sum, shot) => sum + shot.frames, 0) / filmRate;
  const group =
    props.team === undefined ? "내 정원" : props.team + 1 + "모둠 정원";
  function release() {
    job.current?.abort();
    job.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = "";
  }
  useEffect(() => release, []);
  function close() {
    release();
    modal.current?.close();
    save(undefined);
    warn("");
  }
  async function make() {
    if (disabled || !modal.current || !canvas.current || !beds.length || job.current)
      return;
    const controller = new AbortController();
    const { signal } = controller;
    job.current = controller;
    name(props.school + " · " + group);
    warn("");
    show({ percent: 0, label: prepare ? "최종 제출 확인 중" : "정원 불러오는 중" });
    modal.current.showModal();
    try {
      const plans = prepare ? await prepare(signal) : props.plans;
      if (signal.aborted) return;
      const options = {
        ...props,
        plans: plans
          .filter((p) => p.items.length && props.zones[p.place])
          .map((p) => ({ ...p, items: p.items.map((item) => ({ ...item })) })),
      };
      const { renderGardenFilm } = await import("@/lib/garden-film");
      if (signal.aborted) return;
      const file = await renderGardenFilm(
        canvas.current,
        options,
        signal,
        (percent, label) => {
          if (!signal.aborted) show({ percent, label });
        },
      );
      if (signal.aborted) return;
      url.current = URL.createObjectURL(file.blob);
      save({
        url: url.current,
        filename: filmName(options.school, options.team) + file.extension,
      });
    } catch (err) {
      if (!signal.aborted)
        warn(
          err instanceof Error && /[가-힣]/.test(err.message)
            ? err.message
            : "영상을 만들지 못했어요. 다른 창을 닫고 최신 Chrome이나 Edge에서 다시 시도해 주세요.",
        );
    }
  }
  return (
    <section className={s.film} aria-label="정원 영상">
      <div className={s.row}>
        <div>
          <strong>{group} 영상</strong>
          <small>
            {beds.length
              ? beds.join(" · ") +
                " 구역　/　꾸미기 전후를 담은 " +
                Math.round(duration) +
                "초 영상"
              : prepare ? "제출된 배치를 기다리고 있어요." : "꽃이나 나무를 심으면 영상을 만들 수 있어요."}
          </small>
        </div>
        <button
          type="button"
          className={s.make}
          disabled={disabled || !beds.length}
          onClick={make}
        >
          <svg
            aria-hidden="true"
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <rect x="2" y="5" width="14" height="14" rx="3" />
            <path d="M16 10l6-4v12l-6-4z" strokeLinejoin="round" />
          </svg>
          {label ?? (props.team === undefined ? "정원 영상 만들기" : "체험 영상 만들기")}
        </button>
      </div>
      <dialog
        className={s.dialog}
        ref={modal}
        aria-labelledby={heading}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <div className={s.head}>
          <h2 id={heading}>{title}</h2>
          <button type="button" onClick={close}>
            {problem || result ? "닫기" : "취소"}
          </button>
        </div>
        <canvas
          aria-label="만드는 중인 영상"
          hidden={!!problem || !!result}
          ref={canvas}
          width={1280}
          height={720}
        />
        {problem ? (
          <p role="alert">{problem}</p>
        ) : result ? (
          <>
            <video
              controls
              playsInline
              preload="auto"
              aria-label="완성된 정원 영상"
              src={result.url}
            />
            <div className={s.finish}>
              <span>창을 닫기 전에 영상을 저장해 주세요.</span>
              <a
                className={s.make}
                download={result.filename}
                href={result.url}
              >
                {result.filename.endsWith(".mp4") ? "MP4" : "WebM"} 영상 저장
              </a>
            </div>
          </>
        ) : (
          <>
            <progress
              value={progress.percent}
              max="100"
              aria-label="영상 제작 진행률"
            />
            <div className={s.status}>
              <strong>{progress.label}</strong>
              <span>{progress.percent}%</span>
            </div>
            <small>
              내 기기에서 영상을 만들고 있어요. 이 화면을 열어 두세요.
            </small>
          </>
        )}
      </dialog>
    </section>
  );
}
