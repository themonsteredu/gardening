"use client";

import { useMemo, useState } from "react";
import { reviewedSites } from "@/lib/reviewed-sites";
import { SchoolMap } from "@/components/SchoolMap";
import { ZoneSetup, letters } from "@/components/GardenZones";
import { SurveyOrbit } from "@/components/student/SurveyOrbit";
import {
  layoutOverlap,
  siteZones,
  type SchoolLayout,
} from "@/lib/school-layout";
import {
  emptyZones,
  polygon,
  prepareZones,
  type SchoolDraft,
} from "@/lib/school-draft";
import type { Zone } from "@/lib/florist";
import s from "./SchoolLayoutReview.module.css";

type Props = {
  draft: SchoolDraft;
  update: (value: SchoolDraft) => void;
  onDrawing: (drawing: boolean) => void;
  drawing: boolean;
  disabled: boolean;
};
const blank = emptyZones();

export function SchoolLayoutReview({
  draft,
  update,
  drawing,
  onDrawing,
  disabled,
}: Props) {
  const layout = draft.campus.layout!;
  const [active, focus] = useState(0);
  const [shown, show] = useState<number>();
  const [mode, setMode] = useState<"edit" | "orbit">("edit");
  const [last, remember] = useState<SchoolDraft>();
  const [notice, say] = useState("");
  const { sites, views, assignments } = layout;
  const site = sites[active];
  const reviewed = useMemo(() => layout.sites.length===1 ? reviewedSites(draft) : undefined,[draft,layout.sites.length]);
  const ids = siteZones(layout, active);
  const labels = ids.map((i) => letters[i]).join("");
  const anchor = site.photos[0];
  const related =
    shown !== undefined && site.photos.includes(shown) && anchor !== shown
      ? shown
      : undefined;
  const visible = related ?? anchor;
  const local = ids.map((i) => draft.zones[i]);
  const pinConflict = layout.landmarks.find(
    (m) =>
      (m.kind === "field" || m.kind === "building") &&
      Math.abs(m.x - site.x) < m.w / 2 &&
      Math.abs(m.y - site.y) < m.h / 2,
  );
  const overlap = layoutOverlap(layout, draft.zones);
  const done = draft.zones.filter((z) => z.outline).length;
  const freeze = disabled || drawing;
  function select(index: number) {
    focus(index);
    show(undefined);
    setMode("edit");
    say("");
  }
  function save(next: SchoolLayout, zones = draft.zones, undo = false) {
    if (undo) remember(draft);
    else remember(undefined);
    update({ ...draft, campus: { ...draft.campus, layout: next }, zones });
  }
  function patch(
    index: number,
    change: Partial<SchoolLayout["sites"][number]>,
  ) {
    return {
      ...layout,
      sites: sites.map((v, i) => (i === index ? { ...v, ...change } : v)),
    };
  }
  function replace(next: Zone[], undo = false) {
    const zones = [...draft.zones];
    ids.forEach((index, i) => {
      zones[index] = next[i];
    });
    save(layout, zones, undo);
    say("");
  }
  function rename(name: string) {
    const zones = [...draft.zones];
    ids.forEach((index, j) => {
      const suffix = ids.length > 1 ? " " + (j + 1) : "";
      const current = zones[index];
      if (current.name === site.name.slice(0, 25) + suffix)
        zones[index] = { ...current, name: name.slice(0, 25) + suffix };
    });
    save(patch(active, { name }), zones);
  }
  function changeAnchor(photo: number) {
    if (photo === anchor) return;
    const photos = [photo, ...site.photos.filter((i) => i !== photo)];
    const next = patch(active, {
      photos,
      certainty: "teacher",
      note: "선생님이 사진 연결을 수정했어요.",
    });
    save(
      next,
      draft.zones.map((z, i) =>
        ids.includes(i) ? { ...blank[i], name: z.name } : z,
      ),
      true,
    );
    select(active);
    say(
      "다른 사진의 경계는 옮기지 않았어요. 이 장소의 화단을 다시 표시해 주세요.",
    );
  }
  function relink(index: number, adding: boolean) {
    const photos = adding
      ? [...site.photos, index]
      : site.photos.filter((i) => i !== index);
    save(
      patch(active, {
        photos,
        certainty: "teacher",
        note: "선생님이 사진 연결을 수정했어요.",
      }),
      draft.zones,
      true,
    );
    if (!adding && shown === index) show(undefined);
  }
  function separate(photo: number) {
    const donor = assignments.findLastIndex(
      (id) => siteZones(layout, id).length > 1 && id === active,
    );
    const id =
      donor >= 0
        ? donor
        : assignments.findLastIndex((id) => siteZones(layout, id).length > 1);
    if (id < 0 || sites.length >= 6) return;
    const next = {
      ...layout,
      sites: [
        ...sites.map((v, i) =>
          i === active && v.photos[0] !== photo
            ? { ...v, photos: v.photos.filter((p) => p !== photo) }
            : v,
        ),
        {
          name: "새 장소",
          x: Math.max(
            0.1,
            Math.min(0.9, site.x + (site.x > 0.5 ? -0.16 : 0.16)),
          ),
          y: site.y,
          photos: [photo],
          note: "위치를 확인해 주세요.",
          certainty: "unknown" as const,
        },
      ],
      assignments: assignments.map((n, i) => (i === id ? sites.length : n)),
    };
    save(
      next,
      draft.zones.map((z, i) =>
        i === id ? { ...blank[i], name: "새 장소" } : z,
      ),
      true,
    );
    select(sites.length);
    say(
      letters[id] + " 구역을 새 장소로 옮겼어요. 위치와 경계를 표시해 주세요.",
    );
  }
  function moveZone(index: number, to: number) {
    if (to === active) return;
    const remove = ids.length === 1;
    const target = sites[to];
    const newSites = sites
      .map((v, i) =>
        i === to && remove
          ? {
              ...v,
              photos: Array.from(new Set([...target.photos, ...site.photos])),
              certainty: "teacher" as const,
              note: "선생님이 두 장소를 연결했어요.",
            }
          : v,
      )
      .filter((_, i) => !remove || i !== active);
    const shift = (i: number) => (remove && i > active ? i - 1 : i);
    const next = {
      ...layout,
      sites: newSites,
      assignments: assignments.map((n, i) => shift(i === index ? to : n)),
    };
    save(
      next,
      draft.zones.map((z, i) =>
        i === index
          ? {
              ...blank[i],
              name: target.name.slice(0, 25) + " " + letters[index],
            }
          : z,
      ),
      true,
    );
    select(shift(to));
    say(letters[index] + " 구역의 경계를 새 사진에 표시해 주세요.");
  }
  function split() {
    const inside = local
      .filter((z) => z.outline)
      .map((z) => ({ name: z.name, points: polygon(z) }));
    const divided = prepareZones(inside, 1.8, ids.length).zones.slice(
      0,
      ids.length,
    );
    if (divided.some((z) => !z.outline)) {
      say("이 화단은 더 나누기 어려워요. 다른 쪽에 화단을 추가해 주세요.");
      return;
    }
    replace(
      divided.map((z, i) => ({ ...z, name: local[i].name })),
      true,
    );
  }
  return (
    <section className={s.review}>
      <header>
        <h2>학교 배치도</h2>
        <b>
          사진 {views.length}장　·　장소 {sites.length}곳　·　구역 {done}/6
        </b>
      </header>
      <p>{layout.summary}</p>
      {!draft.analyzed && layout.mapPhoto===undefined && draft.zoneMode==="manual" && !done && (
        <p className={s.alert}>
          AI 판독 결과가 없어 사진별로 임시 위치를 표시했어요. 다시 분석하거나
          장소를 직접 연결해 주세요.
        </p>
      )}
      {sites.length<6 && (
        <div className={s.moreSites}>
          <strong>장소 나누기</strong>
          {reviewed && (
            <button type="button" disabled={freeze} onClick={()=>{
              remember(draft);
              update(reviewed);
              select(0);
              say("지도에 여섯 장소를 연결했어요. A~F를 눌러 경계를 확인해 주세요.");
            }}>보성초 6곳으로 나누기</button>
          )}
          <details>
            <summary>사진에서 새 장소 추가</summary>
            <p>같은 전경도 여러 구역에 쓸 수 있어요. 한 구역을 새 장소로 옮기면 해당 경계만 다시 그려요.</p>
            <div className={s.shots}>
              {views.map((view,i)=>i===layout.mapPhoto || (view.groundLine===0 && /지도|배치도|위성/.test(view.note)) ? null :
                <button type="button" key={i} disabled={freeze} onClick={()=>separate(i)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={view.image} alt="" />사진 {i+1}에 추가
                </button>)}
            </div>
          </details>
        </div>
      )}
      <SchoolMap
        layout={layout}
        active={active}
        disabled={freeze}
        onSelect={select}
        onMove={(index, x, y) =>
          save(patch(index, { x, y, certainty: "teacher" }), draft.zones, true)
        }
      />
      {pinConflict && (
        <p className={s.alert} role="status">
          {labels.split("").join("·")} 핀이 ‘{pinConflict.name}’ 영역과 겹쳐요.
          실제 화단 위치를 확인하고 필요하면 핀을 옮겨 주세요.
        </p>
      )}
      <div className={s.site}>
        <header>
          <h3>
            {labels.split("").join(" · ")}　{site.name}
          </h3>
          <span>연결 사진 {site.photos.length}장</span>
        </header>
        <p>{site.note}</p>
        <div className={s.shots}>
          {site.photos.map((id, k) => (
            <button
              type="button"
              key={id}
              aria-pressed={visible === id}
              disabled={freeze}
              onClick={() => {
                show(id);
                setMode("edit");
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={views[id].image} alt="" />
              <span className={s.shotNumber} aria-hidden="true">
                {id + 1}
              </span>
              {k ? "참고 시점 " + k : "화단 편집"}
            </button>
          ))}
        </div>
        <p className={s.note}>{views[visible].note}</p>
        <details className={s.config} key={"details-" + active}>
          <summary>장소 이름과 사진 연결 수정</summary>
          <fieldset disabled={freeze}>
            <label>
              장소 이름{" "}
              <input
                maxLength={30}
                value={site.name}
                onChange={(e) => rename(e.target.value)}
                onBlur={() => {
                  if (!site.name.trim()) rename("장소 " + (active + 1));
                }}
              />
            </label>
            <p>
              편집 사진을 바꾸면 이 장소의 화단 경계를 다시 그려야 해요. 참고
              사진은 여러 장소에 연결할 수 있어요.
            </p>
            <div className={s.pool}>
              {views.map((view, i) => (
                <div key={i}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={view.image} alt={view.note} />
                  <label>
                    <input
                      type="checkbox"
                      checked={site.photos.includes(i)}
                      disabled={anchor === i || layout.mapPhoto===i}
                      onChange={(e) => relink(i, e.target.checked)}
                    />
                    사진 {i + 1}
                  </label>
                  <button
                    type="button"
                    disabled={anchor === i || layout.mapPhoto===i}
                    onClick={() => changeAnchor(i)}
                  >
                    {i === anchor ? "현재 편집 사진" : "편집 사진으로"}
                  </button>
                  {sites.length < 6 && i !== layout.mapPhoto &&
                    !sites.some((v) => v.photos[0] === i) && (
                      <button type="button" onClick={() => separate(i)}>
                        새 장소로 분리
                      </button>
                    )}
                </div>
              ))}
            </div>
            {sites.length > 1 && (
              <>
                <p>
                  다른 장소로 구역을 옮기면 해당 경계를 다시 그려야 해요. 마지막
                  구역까지 옮기면 두 장소의 사진이 합쳐져요.
                </p>
                <div className={s.assign}>
                  {ids.map((i) => (
                    <label key={i}>
                      {letters[i]} 구역{" "}
                      <select
                        value={active}
                        onChange={(e) => moveZone(i, Number(e.target.value))}
                      >
                        {sites.map((v, index) => (
                          <option key={index} value={index}>
                            {v.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </>
            )}
          </fieldset>
        </details>
        {notice && <p role="status">{notice}</p>}
        {last && (
          <button
            type="button"
            disabled={freeze}
            onClick={() => {
              update(last);
              remember(undefined);
              select(Math.min(active, last.campus.layout!.sites.length - 1));
            }}
          >
            마지막 변경 취소
          </button>
        )}
        {related !== undefined ? (
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className={s.reference}
              src={views[related].image}
              alt={views[related].note}
            />
            <p>
              같은 장소를 확인하는 참고 사진이에요. 화단의 경계는 편집
              사진에서만 그려요.
            </p>
            <button type="button" onClick={() => show(undefined)}>
              화단 편집으로 돌아가기
            </button>
          </div>
        ) : (
          <>
            <div className={s.assign}>
              <button
                type="button"
                aria-pressed={mode === "edit"}
                onClick={() => setMode("edit")}
              >
                화단 경계
              </button>
              <button
                type="button"
                aria-pressed={mode === "orbit"}
                disabled={freeze || local.some((z) => !z.outline)}
                onClick={() => setMode("orbit")}
              >
                360° 미리보기
              </button>
            </div>
            {mode === "orbit" ? (
              <SurveyOrbit
                key={active + "-" + anchor}
                teacher
                initialPlace={ids[0]}
                campus={draft.campus}
                zones={draft.zones}
              />
            ) : (
              <>
                <ZoneSetup
                  key={active + "-" + anchor + labels}
                  photo={views[anchor].image}
                  zoneLetters={labels}
                  zones={local}
                  onDrawing={onDrawing}
                  change={replace}
                />
                {local.some((z) => z.outline) &&
                  local.some((z) => !z.outline) && (
                    <button type="button" disabled={freeze} onClick={split}>
                      이 화단을 {ids.length}구역으로 나누기
                    </button>
                  )}
              </>
            )}
          </>
        )}
        {overlap && (
          <p role="alert" className={s.alert}>
            같은 편집 사진 안에서 겹치는 화단이 있어요. 경계를 다시 확인해
            주세요.
          </p>
        )}
      </div>
    </section>
  );
}
