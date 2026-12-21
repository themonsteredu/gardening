"use client";

import { useEffect, useId, useRef, useState } from "react";
import { MAX_LAYOUT_PHOTOS } from "@/lib/school-layout";
import s from "./SchoolPhotos.module.css";

type Props = {
  photos: string[];
  onChange: (photos: string[]) => void;
  onBusy: (processing: boolean) => void;
  disabled?: boolean;
  localOnly?: boolean;
};

const formats = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 16 * 1024 * 1024;
const maxLength = 220_000;

// Re-encode locally, retaining the complete frame and stripping EXIF (including GPS).
// Decode one image at a time to keep a full camera roll off the tablet's canvas.
async function prepare(file: File) {
  if (
    !formats.includes(file.type) &&
    (file.type || !/\.(jpe?g|png|webp)$/i.test(file.name))
  )
    throw Error("JPG, PNG, WebP 파일만 사용할 수 있어요.");
  if (!file.size || file.size > maxBytes)
    throw Error("사진 한 장은 16MB 이하여야 해요.");
  const url = URL.createObjectURL(file);
  const picture = new Image();
  const canvas = document.createElement("canvas");
  try {
    picture.src = url;
    await picture.decode().catch(() => {
      throw Error("사진을 읽지 못했어요.");
    });
    const w = picture.naturalWidth,
      h = picture.naturalHeight;
    if (w < 180 || h < 75)
      throw Error("사진이 너무 작아요. 더 큰 원본을 골라 주세요.");
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw Error("이 기기에서 사진을 준비할 수 없어요.");
    for (const [edge, quality] of [
      [1600, 0.89],
      [1400, 0.81],
      [1240, 0.75],
      [1024, 0.68],
      [800, 0.6],
      [640, 0.5],
    ]) {
      const scale = Math.min(1, edge / Math.max(w, h));
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      if (canvas.width < 180 || canvas.height < 75) break;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const jpeg = canvas.toDataURL("image/jpeg", quality);
      if (
        jpeg.startsWith("data:image/jpeg;base64,") &&
        jpeg.length <= maxLength
      )
        return jpeg;
    }
    throw Error("사진 용량을 줄이기 어려워요. 다른 사진으로 시도해 주세요.");
  } finally {
    URL.revokeObjectURL(url);
    picture.removeAttribute("src");
    canvas.width = canvas.height = 0;
  }
}

export function SchoolPhotos({
  photos,
  onChange,
  onBusy,
  disabled,
  localOnly,
}: Props) {
  const files = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const seq = useRef(0);
  const tip = useId();
  const [names, setNames] = useState(new Map<string, string>());
  const [progress, setProgress] = useState("");
  const [drag, setDrag] = useState(false);
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<number>();
  const locked = disabled || !!progress;
  const full = photos.length >= MAX_LAYOUT_PHOTOS;
  useEffect(
    () => () => {
      seq.current++;
    },
    [],
  );

  async function add(items: File[]) {
    if (locked || !items.length) return;
    const token = ++seq.current;
    const next = [...photos];
    const titles = new Map(next.map((p) => [p, names.get(p) ?? ""]));
    const warnings: string[] = [];
    onBusy(true);
    setNotice("");
    try {
      for (const [i, file] of items.entries()) {
        if (next.length >= MAX_LAYOUT_PHOTOS) {
          warnings.push(
            "최대 " +
              MAX_LAYOUT_PHOTOS +
              "장까지 추가할 수 있어요. 남은 " +
              (items.length - i) +
              "장은 제외했어요.",
          );
          break;
        }
        setProgress("사진 준비 중　" + (i + 1) + " / " + items.length);
        try {
          const image = await prepare(file);
          if (token !== seq.current) return;
          if (next.includes(image))
            warnings.push(file.name + " · 이미 추가한 사진이에요.");
          else {
            next.push(image);
            titles.set(image, file.name);
          }
        } catch (e) {
          if (token !== seq.current) return;
          warnings.push(
            file.name +
              " · " +
              (e instanceof Error ? e.message : "읽을 수 없는 파일이에요."),
          );
        }
      }
      if (next.length > photos.length) {
        setNames(titles);
        onChange(next);
      }
      setNotice(
        warnings.length > 3
          ? warnings.slice(0, 3).join(" ") +
              " 외 " +
              (warnings.length - 3) +
              "건"
          : warnings.join(" "),
      );
    } finally {
      if (token === seq.current) {
        setProgress("");
        onBusy(false);
      }
    }
  }

  function remove(index?: number) {
    const next =
      index === undefined ? [] : photos.filter((_, i) => i !== index);
    setNames(new Map(next.map((p) => [p, names.get(p) ?? ""])));
    onChange(next);
    setNotice("");
  }

  function movePhoto(from: number, to: number) {
    if (locked || from === to) return;
    const next = [...photos];
    const [photo] = next.splice(from, 1);
    next.splice(to, 0, photo);
    onChange(next);
  }

  return (
    <section
      className={s.picker}
      aria-label="학교 사진 모음"
      aria-busy={!!progress}
    >
      <div className={s.guide} id={tip}>
        <strong>학교 사진은 4~6장을 추천해요</strong>
        <ol aria-label="추천 촬영 구도">
          <li>운동장 중앙에서 본관</li>
          <li>운동장 왼쪽에서 본관</li>
          <li>운동장 오른쪽에서 본관</li>
          <li>꾸밀 화단과 주변 길</li>
        </ol>
        <div className={s.tip}>
          뒤뜰이나 정문까지 보여 주려면 본관 뒤쪽과 정문 사진을 추가하세요.
          이웃한 사진에는 같은 건물이나 나무가 보이게 찍고 학생 얼굴은 피해
          주세요.
        </div>
      </div>
      <input
        hidden
        ref={files}
        type="file"
        accept={formats.join(",")}
        multiple
        disabled={locked || full}
        aria-label="학교 사진 여러 장 선택"
        onChange={(e) => {
          const chosen = Array.from(e.currentTarget.files ?? []);
          e.currentTarget.value = "";
          void add(chosen);
        }}
      />
      <div
        className={s.drop}
        data-drag={drag}
        onDragOver={(e) => {
          e.preventDefault();
          if (!locked && !full) setDrag(true);
        }}
        onDragLeave={(e) => {
          if (
            !(e.relatedTarget instanceof Node) ||
            !e.currentTarget.contains(e.relatedTarget)
          )
            setDrag(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void add(Array.from(e.dataTransfer.files));
        }}
      >
        <button
          className={s.add}
          type="button"
          disabled={locked || full}
          aria-describedby={tip}
          onClick={() => files.current?.click()}
        >
          <svg
            aria-hidden="true"
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            <path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
          </svg>
          사진 여러 장 추가
        </button>
        <span className={s.limit}>
          여기에 끌어 놓아도 돼요. <br />
          JPG, PNG, WebP · 장당 16MB · 최대 {MAX_LAYOUT_PHOTOS}장
        </span>
        <strong role="status">{progress || photos.length + "장 선택"}</strong>
      </div>
      {notice && (
        <div className={s.warning} role="alert">
          {notice}
        </div>
      )}
      {!!photos.length && (
        <>
          {photos.length > 1 && (
            <div className={s.tip}>
              사진 아래에서 순서를 바꿀 수 있어요. 운동장 전경을 첫 번째로 두면
              다른 사진과 비교하기 좋아요.
            </div>
          )}
          <ol className={s.gallery}>
            {photos.map((url, i) => (
              <li key={url}>
                <button
                  type="button"
                  className={s.thumb}
                  aria-label={i + 1 + "번 사진 크게 보기"}
                  aria-haspopup="dialog"
                  onClick={() => {
                    setPreview(i);
                    dialog.current?.showModal();
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img alt="" src={url} />
                  <span>{i + 1}</span>
                </button>
                <span className={s.filename} title={names.get(url)}>
                  {names.get(url) || "사진 " + (i + 1)}
                </span>
                <div className={s.caption}>
                  {photos.length > 1 && (
                    <select
                      aria-label={i + 1 + "번 사진 순서"}
                      value={i}
                      disabled={locked}
                      onChange={(e) => movePhoto(i, Number(e.target.value))}
                    >
                      {photos.map((_, order) => (
                        <option value={order} key={order}>
                          {order + 1}번째
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={locked}
                    aria-label={i + 1 + "번 사진 삭제"}
                    onClick={() => remove(i)}
                  >
                    삭제
                  </button>
                </div>
              </li>
            ))}
          </ol>
          <div className={s.footer}>
            <span>
              {localOnly
                ? "사진은 이 기기에서만 사용해요."
                : "분석을 시작할 때 사진을 함께 전송해요."}
            </span>
            <button type="button" disabled={locked} onClick={() => remove()}>
              전체 삭제
            </button>
          </div>
        </>
      )}
      <dialog
        ref={dialog}
        className={s.preview}
        aria-label="학교 사진 미리보기"
        onClose={() => setPreview(undefined)}
      >
        {preview !== undefined && photos[preview] && (
          <>
            <header>
              <strong>
                {preview + 1} / {photos.length}　{names.get(photos[preview])}
              </strong>
              <button type="button" onClick={() => dialog.current?.close()}>
                닫기
              </button>
            </header>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photos[preview]} alt={preview + 1 + "번 학교 사진"} />
            {photos.length > 1 && (
              <footer>
                <button
                  type="button"
                  disabled={!preview}
                  onClick={() => setPreview(preview - 1)}
                >
                  ← 이전 사진
                </button>
                <button
                  type="button"
                  disabled={preview === photos.length - 1}
                  onClick={() => setPreview(preview + 1)}
                >
                  다음 사진 →
                </button>
              </footer>
            )}
          </>
        )}
      </dialog>
    </section>
  );
}
