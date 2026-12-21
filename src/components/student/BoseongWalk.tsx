"use client";

import { useEffect, useRef, useState } from "react";
import { normalizeAngle } from "@/lib/garden-orbit";
import type { FieldWalk } from "@/lib/school-walk";
import s from "./BoseongWalk.module.css";

const blend = (x: number) => x * x * (3 - 2 * x);

export function useFieldWalk(
  route: FieldWalk,
  enabled: boolean,
  angle: number,
  pitch: number,
  zoom: number,
  rotate: (n: number) => void,
  tilt: (n: number) => void,
  scale: (n: number) => void,
) {
  const { walkLength, walkPose, walkStops } = route;
  const [metres, move] = useState(0);
  const [running, setRunning] = useState(false);
  const [before, setBefore] = useState(false);
  const raf = useRef(0);
  useEffect(() => {
    if (!enabled) return;
    const pause = () => {
      cancelAnimationFrame(raf.current);
      setRunning(false);
    };
    document.addEventListener("visibilitychange", pause);
    return () => {
      document.removeEventListener("visibilitychange", pause);
      cancelAnimationFrame(raf.current);
    };
  }, [enabled]);

  function stop() {
    cancelAnimationFrame(raf.current);
    setRunning(false);
  }
  function reset() {
    stop();
    move(0);
    setBefore(false);
  }
  function go(to: number, auto = false) {
    stop();
    const replay = auto && metres >= walkLength - 0.001;
    const start = replay ? 0 : metres;
    const origin = walkPose(start);
    const yawOffset = replay
      ? 0
      : normalizeAngle(angle - origin.angle + 180) - 180;
    const pitchOffset = replay ? 0 : pitch - origin.pitch;
    const length = Math.abs(to - start);
    const quick = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = auto
      ? Math.max(850, length * 390)
      : quick || length < 0.01
        ? 0
        : Math.min(2800, 570 + length * 65);
    const started = performance.now();
    function frame(now: number) {
      const elapsed = Math.max(0, now - started);
      const t = duration ? Math.min(1, elapsed / duration) : 1;
      // The tour moves continuously. Selecting a stop eases in and out.
      const position =
        t === 1 ? to : start + (to - start) * (auto ? t : blend(t));
      const pose = walkPose(position);
      const look =
        t === 1 ? 0 : 1 - blend(Math.min(1, elapsed / Math.min(duration, 840)));
      move(position);
      rotate(normalizeAngle(pose.angle + yawOffset * look));
      tilt(pose.pitch + pitchOffset * look);
      scale(1 + (zoom - 1) * look);
      if (t < 1) raf.current = requestAnimationFrame(frame);
      else setRunning(false);
    }
    setRunning(true);
    frame(started);
  }

  const here = walkStops.find((point) => Math.abs(point.at - metres) < 0.01);
  return {
    metres,
    walkLength,
    walkStops,
    running,
    stop,
    reset,
    go,
    here,
    before,
    toggle: () => {
      stop();
      setBefore((value) => !value);
    },
  };
}

export function FieldWalkControls({
  walk,
  planted,
}: {
  walk: ReturnType<typeof useFieldWalk>;
  planted: boolean;
}) {
  const { walkLength, walkStops } = walk;
  const end = walk.metres === walkLength;
  return (
    <div className={s.walk} role="group" aria-label="운동장 산책">
      <div className={s.progress} aria-hidden="true">
        <div
          style={{ transform: "scaleX(" + walk.metres / walkLength + ")" }}
        />
      </div>
      <button
        type="button"
        className={s.play}
        onClick={() => (walk.running ? walk.stop() : walk.go(walkLength, true))}
      >
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path
            d={walk.running ? "M4 3h4v14H4zM12 3h4v14h-4z" : "M4 2L18 10 4 18Z"}
          />
        </svg>
        {walk.running
          ? "멈추기"
          : end
            ? "다시 걷기"
            : walk.metres
              ? "계속 걷기"
              : "산책 시작"}
      </button>
      <div className={s.stops} role="group" aria-label="이동할 장소">
        {walkStops.map((point) => (
          <button
            type="button"
            key={point.name}
            aria-pressed={walk.here === point}
            onClick={() => walk.go(point.at)}
          >
            {point.name}
          </button>
        ))}
      </div>
      {planted && (
        <button type="button" className={s.compare} onClick={walk.toggle}>
          {walk.before ? "심은 후 보기" : "심기 전 보기"}
        </button>
      )}
    </div>
  );
}
