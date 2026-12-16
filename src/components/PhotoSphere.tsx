"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { tourNames, sceneUrl } from "@/lib/campus-tour";
import {
  wrapYaw,
  loadPanorama,
  paintPanorama,
  photoFov,
  type Panorama,
} from "@/lib/garden-panorama";
import type { Plan } from "@/lib/florist";
import s from "./PhotoSphere.module.css";

export function PhotoSphere({
  place,
  initialAngle = 0,
  plan,
  onReturn,
}: {
  place: number;
  initialAngle?: number;
  plan?: Plan;
  onReturn?: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [yaw, turn] = useState(() =>
    Number.isFinite(initialAngle) ? wrapYaw(initialAngle) : 0,
  );
  const [images, load] = useState<Panorama>();
  const [failed, fail] = useState(false);
  const [retry, refresh] = useState(0);
  const drag = useRef<{ id: number; x: number; start: number }>(null);
  useEffect(() => {
    let closed = false;
    loadPanorama(place, plan)
      .then((images) => {
        if (!closed) load(images);
      })
      .catch(() => {
        if (!closed) fail(true);
      });
    return () => {
      closed = true;
    };
  }, [place, plan, retry]);
  useEffect(() => {
    const el = canvas.current;
    if (!el || !images) return;
    const frame = requestAnimationFrame(() => paintPanorama(el, images, yaw));
    return () => cancelAnimationFrame(frame);
  }, [images, yaw]);
  const angle = Math.round(yaw);
  const label = tourNames[place] + " 360° 예상 풍경";
  return (
    <div className={s.viewer}>
      <div
        className={s.scene}
        data-panorama={place}
        data-angle={angle}
        data-ready={!!images}
        tabIndex={0}
        role="group"
        aria-label={label}
        onKeyDown={(e) => {
          if (e.currentTarget !== e.target || !images) return;
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            turn(wrapYaw(yaw + (e.key === "ArrowLeft" ? -10 : 10)));
          } else if (e.key === "Home") {
            e.preventDefault();
            turn(0);
          }
        }}
        onPointerDown={(e) => {
          if (
            !images ||
            !e.isPrimary ||
            e.button !== 0 ||
            (e.target as Element).closest("button")
          )
            return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, start: yaw };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d?.id === e.pointerId)
            turn(
              wrapYaw(
                d.start +
                  ((d.x - e.clientX) * photoFov) / e.currentTarget.clientWidth,
              ),
            );
        }}
        onLostPointerCapture={(e) => {
          if (drag.current?.id === e.pointerId) drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {!images && <img src={sceneUrl(place)} alt={label} draggable={false} />}
        {images && (
          <canvas
            ref={canvas}
            width={images.viewWidth}
            height={images.strip.height}
            aria-label={label}
          />
        )}
        <div className={s.tag}>360°　AI 예상 공간</div>
        {onReturn && (
          <button className={s.back} type="button" onClick={onReturn}>
            실제 전경 보기
          </button>
        )}
        {[-1, 1].map((dir) => (
          <button
            key={dir}
            type="button"
            disabled={!images}
            className={s.arrow}
            data-right={dir > 0}
            aria-label={dir > 0 ? "사진 오른쪽으로 회전" : "사진 왼쪽으로 회전"}
            onClick={() => turn(wrapYaw(yaw + dir * 30))}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden
            >
              <path
                d={dir > 0 ? "M7 3L14 10L7 17" : "M13 3L6 10L13 17"}
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        ))}
      </div>
      <div className={s.bar}>
        <output aria-live="off">{angle}°</output>
        <input
          type="range"
          aria-label="사진 회전 각도"
          min={0}
          max={360}
          step={1}
          value={angle}
          disabled={!images}
          onChange={(e) => turn(+e.target.value)}
        />
        <button type="button" onClick={() => turn(0)}>
          처음 방향
        </button>
      </div>
      {failed ? (
        <div role="alert">
          주변 풍경을 불러오지 못했어요.{" "}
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
          {images
            ? "사진을 좌우로 끌어 보세요. 사진 밖은 AI로 이어 만든 풍경이에요."
            : "주변 풍경을 불러오는 중이에요…"}
        </div>
      )}
    </div>
  );
}
function Review({ plan, close }: { plan: Plan; close: () => void }) {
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
      aria-label="360° 사진 보기"
    >
      <div className={s.head}>
        <strong>
          {"ABCDEF"[plan.place]}　{tourNames[plan.place]}
        </strong>
        <button type="button" onClick={close}>
          사진 닫기
        </button>
      </div>
      <PhotoSphere place={plan.place} plan={plan} />
    </dialog>
  );
}
export function PhotoReview({ plan }: { plan: Plan }) {
  const [opened, open] = useState(false);
  return (
    <>
      <button type="button" className={s.launch} onClick={() => open(true)}>
        360° 사진 보기
      </button>
      {opened &&
        createPortal(
          <Review plan={plan} close={() => open(false)} />,
          document.body,
        )}
    </>
  );
}
