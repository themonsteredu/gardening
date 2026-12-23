import { useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { isGravel, palette, sizeLimit, type GardenItem } from "@/lib/florist";
import s from "./PlantSizeControls.module.css";

type Props = {
  /** Plant contact point in the visible stage, not the original photo. */
  x: number;
  y: number;
  item: GardenItem;
  onSize: (size: number) => void;
  onDelete: () => void;
  orbit?: boolean;
  rooted?: boolean;
};

export function PlantSizeControls({
  x,
  y,
  item,
  onSize,
  onDelete,
  orbit,
  rooted,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // Some touch browsers omit the first click after dragging a plant.
  // Handle the release directly and ignore its optional compatibility click.
  function button(action: () => void) {
    return {
      onPointerDown(e: PointerEvent<HTMLButtonElement>) {
        if (!e.isPrimary) return;
        if (e.pointerType === "touch") e.currentTarget.dataset.touch = String(e.pointerId);
        else delete e.currentTarget.dataset.touch;
      },
      onPointerUp(e: PointerEvent<HTMLButtonElement>) {
        if (e.pointerType !== "touch" || e.currentTarget.dataset.touch !== String(e.pointerId)) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right &&
            e.clientY >= r.top && e.clientY <= r.bottom) action();
      },
      onClick(e: MouseEvent<HTMLButtonElement>) {
        if (e.detail === 0 || !e.currentTarget.dataset.touch) action();
      },
    };
  }
  const [box, measure] = useState({ w: 0, h: 0, width: 0, height: 0 });
  useLayoutEffect(() => {
    const bar = ref.current!;
    const stage = bar.parentElement!;
    const read = () =>
      measure({
        w: stage.clientWidth,
        h: stage.clientHeight,
        width: bar.offsetWidth,
        height: bar.offsetHeight,
      });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(stage);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  // Keep the buttons still as the plant grows. Prefer the ground below it,
  // then the side with more space, leaving the root free for dragging.
  const { w, h, width, height } = box;
  const px = x * w,
    py = y * h;
  const clamp = (n: number, limit: number) =>
    Math.max(6, Math.min(limit - 6, n));
  let left = clamp(px - width / 2, w - width);
  let top = py + 17;
  const hitsZoom = () =>
    orbit && left + width > w - 108 && top + height > h - 58;
  if (top + height > h - 6 || hitsZoom()) {
    if (Math.max(px, w - px) >= width + 30) {
      left = px > w / 2 ? px - width - 24 : px + 24;
      top = py - height / 2;
    } else {
      top = py - height - 56;
    }
    if (hitsZoom()) top = h - height - 60;
    top = clamp(Math.max(48, top), h - height);
  }

  // The anchor may be outside the viewport after zooming. Keep edits
  // available when a student chooses a hidden item from the list.
  left = clamp(left, w - width);
  top = clamp(top, h - height);
  if (hitsZoom()) top = clamp(h - height - 62, h - height);

  const size = Math.round(item.size * 100);
  const max = sizeLimit(item.kind, rooted);
  const step = max > 60 ? 5 : 2;
  const visible =
    w > 0 && Number.isFinite(x) && Number.isFinite(y) && !isGravel(item.kind);
  return (
    <div
      ref={ref}
      role="group"
      data-size-controls=""
      onPointerDown={(event) => event.stopPropagation()}
      className={s.controls}
      aria-label={palette[item.kind][0] + " 크기 조절"}
      style={{ left, top, visibility: visible ? "visible" : "hidden" }}
    >
      <button
        type="button"
        aria-label="크기 줄이기"
        disabled={size <= 10}
        {...button(() => onSize(Math.max(10, size - step) / 100))}
      >
        −
      </button>
      <output aria-live="polite">
        크기 <b>{size}</b>
      </output>
      <button
        type="button"
        aria-label="크기 키우기"
        disabled={size >= max}
        {...button(() => onSize(Math.min(max, size + step) / 100))}
      >
        +
      </button>
      <button
        type="button"
        className={s.deleteItem}
        aria-label={palette[item.kind][0] + " 삭제"}
        {...button(onDelete)}
      >
        삭제
      </button>
    </div>
  );
}
