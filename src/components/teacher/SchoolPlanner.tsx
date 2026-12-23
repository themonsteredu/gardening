"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { classCodePattern } from "@/lib/class-code";
import { AppHeader } from "@/components/AppHeader";
import { ClassMap, ZoneSetup } from "@/components/GardenZones";
import { TeacherWalk } from "@/components/CampusWalk";
import { SurveyOrbit } from "@/components/student/SurveyOrbit";
import {
  listPreparations,
  rememberSchoolClass,
  savePreparation,
} from "@/lib/campus-model";
import type { DirectorySchool } from "@/lib/school-index";
import type { SchoolProject } from "@/domain/models";
import {
  overlappingZones,
  subdivideZones,
  type SchoolDraft,
} from "@/lib/school-draft";
import { layoutReady } from "@/lib/school-layout";
import { SchoolPhotos } from "./SchoolPhotos";
import { isGardenScene, withBoseongScenes } from "@/lib/scene-packs";
import { draftFromClass } from "@/lib/reviewed-sites";
import { SchoolLayoutReview } from "./SchoolLayoutReview";
import { ClassJoinShare } from "./ClassJoinShare";
import s from "./SchoolPlanner.module.css";

// A preparation can keep the full input order locally. Only the reviewed
// campus and zones are sent when a class is opened.
type TeacherDraft = SchoolDraft & { localUploads?: string[] };

function hasScenes(draft?: SchoolDraft) {
  return !!draft?.campus.layout?.views.some((view) =>
    isGardenScene(view.image),
  );
}

function Evidence({ draft }: { draft: SchoolDraft }) {
  const {
    school,
    location,
    satellite,
    analyzed,
    photos,
    photoIndex,
    source,
    photoNote,
    satelliteNote,
    campus,
  } = draft;
  const selected = photos[photoIndex];
  const sceneCount =
    campus.layout?.views.filter((v) => isGardenScene(v.image)).length ?? 0;
  const sites = campus.layout?.sites ?? [];
  const editing = new Set(sites.map((site) => site.photos[0]));
  const linked = new Set(sites.flatMap((site) => site.photos));
  if (campus.layout?.mapPhoto !== undefined) linked.add(campus.layout.mapPhoto);
  const side = campus.survey?.fieldSide;
  const direction =
    side && side !== "unknown"
      ? { east: "동", west: "서", north: "북", south: "남" }[side]
      : null;
  return (
    <aside className={s.evidence}>
      <div className={s.info}>
        <h3>
          {sceneCount
            ? "학교 자료"
            : campus.layout
              ? "사진 분석 자료"
              : "학교 전경"}
        </h3>
        {sceneCount && campus.layout ? (
          <p>
            AI 예상 공간 {sceneCount}곳
            {campus.layout.views.length > sceneCount &&
              " · 참고 자료 " +
                (campus.layout.views.length - sceneCount) +
                "장"}
          </p>
        ) : campus.layout && draft.spatial ? (
          <>
            <p>
              전체 {draft.spatial.inputs}장 중 화단 편집 {editing.size}장{" · "}
              참고 {linked.size - editing.size}장
              {linked.size < campus.layout.views.length &&
                " · 미연결 " +
                  (campus.layout.views.length - linked.size) +
                  "장"}
              {draft.spatial.excluded.length > 0 &&
                " · 제외 " + draft.spatial.excluded.length + "장"}
            </p>
            {draft.spatial.sources.map((v, i) => (
              <a
                key={i}
                className={s.credit}
                href={v.url}
                target="_blank"
                rel="noreferrer"
              >
                학교 사진 {v.view + 1} 원본 ↗
              </a>
            ))}
          </>
        ) : (
          <>
            <p>
              {source === "stored"
                ? "학교 홈페이지에 공개된 전경 보관본"
                : source === "teacher"
                  ? "선생님이 고른 사진"
                  : source === "live"
                    ? "AI가 홈페이지에서 선택한 전경"
                    : photos.length || (analyzed && photoNote)
                      ? "전경으로 확인된 사진이 없어요."
                      : "홈페이지에서 전경 사진을 가져오지 못했어요."}
            </p>
            {analyzed && photoNote && (
              <p>
                <b>AI 판독　</b>
                {photoNote}
              </p>
            )}
          </>
        )}
        <div className={s.links}>
          {school.homepage && (
            <a href={school.homepage} target="_blank" rel="noreferrer">
              학교 홈페이지 ↗
            </a>
          )}
          {selected?.originalUrl && (
            <a target="_blank" rel="noreferrer" href={selected.originalUrl}>
              사진 원본 ↗
            </a>
          )}
        </div>
      </div>
      {sceneCount &&
      !satellite &&
      campus.layout?.mapPhoto === undefined ? null : campus.layout?.mapPhoto !==
          undefined && !satellite ? (
        <div className={s.info}>
          <h3>학교 지도</h3>
          <p>
            사진 {campus.layout.mapPhoto + 1}을 기준으로 위치를 표시했어요. 실제
            위치와 다르면 핀을 옮겨 주세요.
          </p>
        </div>
      ) : (
        <div className={s.info}>
          <h3>위성사진 {satellite && <small>북쪽 ↑</small>}</h3>
          {satellite ? (
            <>
              <div className={s.satellite}>
                <Image
                  alt={school.schoolName + " 주변 위성사진"}
                  unoptimized
                  src={satellite.image}
                  height={288}
                  width={288}
                />
                <span aria-hidden="true" />
              </div>
              <p>
                가운데 원은 학교 기준점이에요. 가로 {satellite.meters}m, 원본 한
                픽셀당 약 {satellite.resolution}m예요.
              </p>
              {analyzed && satelliteNote && (
                <p>
                  <b>AI 판독　</b>
                  {satelliteNote}
                </p>
              )}
              {direction && (
                <p>운동장은 본관에서 {direction}쪽으로 추정해요.</p>
              )}
              <a
                className={s.credit}
                href={satellite.url}
                target="_blank"
                rel="noreferrer"
              >
                {satellite.credit} ↗
              </a>
              {satellite.credit.includes("CC BY") && (
                <a
                  className={s.credit}
                  href="https://creativecommons.org/licenses/by/4.0/"
                  target="_blank"
                  rel="noreferrer"
                >
                  이용 조건 ↗
                </a>
              )}
            </>
          ) : (
            <p className={s.warning}>
              {location
                ? "학교 좌표는 확인했지만 위성영상을 불러오지 못했어요."
                : "학교 좌표가 확인되지 않아 위성사진을 표시할 수 없어요."}{" "}
              위성 대조는 생략했어요.
            </p>
          )}
          {location && (
            <a
              className={s.credit}
              target="_blank"
              rel="noreferrer"
              href={location.url}
            >
              위치 자료 · {location.source} ↗
            </a>
          )}
        </div>
      )}
    </aside>
  );
}

const descriptions = {
  preset:
    "봉선중학교에 미리 준비한 여섯 공간이에요. 사진에 없는 곳은 AI가 추정한 모습이에요.",
  ai: "AI가 전경에서 찾은 화단 후보예요. 실제 위치와 다른 곳을 고칠 수 있어요.",
  reference:
    "보관된 문성중학교 사진에서 본관 앞 비탈의 녹지를 여섯 구역으로 나눈 수업 예시예요.",
  divided:
    "AI가 찾은 화단 안에서 모둠원이 나눠 맡을 구역을 만들었어요. 같은 화단을 여러 구역으로 나눴을 수 있어요.",
  manual:
    "사진에서 화단 경계를 확인해 주세요. 넓은 화단 한 곳을 그린 뒤 여러 구역으로 나눌 수도 있어요.",
};
type Opened = { project: SchoolProject; teacherKey: string };
const countZones = (draft: SchoolDraft) =>
  draft.zones.filter((z) => z.outline).length;

function draftUploads(draft?: TeacherDraft): string[] {
  const layout = draft?.campus.layout;
  const sources =
    draft?.localUploads ??
    (layout
      ? (draft?.spatial?.uploads.map((i) => layout.views[i]?.image) ?? [])
      : draft?.source === "teacher" && draft.campus.frontPhoto
        ? [draft.campus.frontPhoto]
        : []);
  return sources.filter(
    (src): src is string => !!src && src.startsWith("data:image/"),
  );
}

export function SchoolPlanner() {
  const [query, type] = useState("");
  const [choices, choose] = useState<DirectorySchool[]>([]);
  const [saved, list] = useState<TeacherDraft[]>([]);
  const [draft, show] = useState<TeacherDraft>();
  const [manualSchool, offerManual] = useState<DirectorySchool>();
  const [busy, wait] = useState("");
  const [note, say] = useState("");
  const [error, warn] = useState("");
  const [view, viewAs] = useState<"edit" | "orbit">("edit");
  const [label, name] = useState("");
  const [shared, report] = useState<Opened>();
  const [uploads, pick] = useState<string[]>([]);
  const [dirty, changed] = useState(false);
  const [processing, read] = useState(false);
  const [version, revise] = useState(0);
  const [drawing, markDrawing] = useState(false);
  const [reviewed, approve] = useState(false);
  const creation = useRef<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const posting = useRef(false);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    const code = /^#review=(.+)$/i.exec(window.location.hash)?.[1]?.toUpperCase();
    if (code && classCodePattern.test(code)) {
      const pending = new AbortController();
      controller.current = pending;
      void Promise.resolve().then(async () => {
        if (!active) return;
        wait("기존 수업에서 학교 사진과 정원 공간을 불러오고 있어요.");
        try {
          const res = await fetch("/api/school-classes/" + code, {
            signal: pending.signal,
            cache: "no-store",
          });
          if (!res.ok) throw new Error();
          const { project } = await res.json();
          const copy = draftFromClass(project);
          if (!copy) throw new Error();
          if (!active || pending.signal.aborted) return;
          show(copy);
          pick(draftUploads(copy));
          type(copy.school.region + " " + copy.school.schoolName);
          say(
            "기존 수업과 학생 작품은 그대로 유지돼요. 공간을 확인하고 새 수업을 열어 주세요.",
          );
        } catch {
          if (active && !pending.signal.aborted)
            warn(
              "수업 사진을 가져오지 못했어요. 아래 저장한 학교에서 다시 열어 주세요.",
            );
        } finally {
          if (active && controller.current === pending) wait("");
        }
      });
    }
    listPreparations()
      .then((records) => {
        if (active) list(records);
      })
      .catch(() => {});
    return () => {
      active = false;
      controller.current?.abort();
    };
  }, []);
  function scroll() {
    requestAnimationFrame(() =>
      top.current?.scrollIntoView({ block: "start" }),
    );
  }
  function resetMessages() {
    say("");
    warn("");
    offerManual(undefined);
  }
  function resetDraft(value?: TeacherDraft) {
    show(value);
    report(undefined);
    pick(draftUploads(value));
    changed(false);
    choose([]);
    read(false);
    name("");
    approve(false);
    resetMessages();
    creation.current = null;
    viewAs("edit");
    revise((v) => v + 1);
    markDrawing(false);
  }
  function update(next: SchoolDraft) {
    show(next);
    resetMessages();
    creation.current = null;
    approve(false);
  }
  function load(value: TeacherDraft) {
    resetDraft(value);
    type(value.school.region + " " + value.school.schoolName);
    scroll();
  }
  async function prepare(school: DirectorySchool, manual = false) {
    if (posting.current || processing) return;
    controller.current?.abort();
    const pending = new AbortController();
    controller.current = pending;
    wait(
      school.schoolName +
        "의 " +
        (manual
          ? "사진별 편집 공간을 준비하고 있어요."
          : uploads.length
            ? "사진 " +
              uploads.length +
              "장과 학교 자료를 대조해 건물과 화단 위치를 연결하고 있어요."
            : "수업에 사용할 수 있는 학교 자료를 찾고 있어요."),
    );
    resetMessages();
    choose([]);
    try {
      const res = await fetch("/api/school-survey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          schoolCode: school.schoolCode,
          schoolName: school.schoolName,
          photos: uploads.length ? uploads : undefined,
          manual: manual || undefined,
        }),
        signal: pending.signal,
      });
      const data = await res.json();
      if (pending.signal.aborted) return;
      if (!draft && uploads.length && !manual && res.status === 422)
        offerManual(school);
      if (!res.ok) throw new Error(data.error || "자료를 찾지 못했어요.");
      if (
        draft &&
        uploads.length &&
        !manual &&
        !data.analyzed &&
        !hasScenes(data)
      ) {
        warn(
          "AI 판독에 실패했어요. 올린 사진은 그대로 있어요. 다시 분석하거나 직접 위치를 연결해 주세요.",
        );
        return;
      }
      load(uploads.length ? { ...data, localUploads: uploads } : data);
    } catch (e) {
      if (!pending.signal.aborted)
        warn(
          e instanceof Error && e.message.includes("요.")
            ? e.message
            : "학교 자료를 불러오지 못했어요. 잠시 뒤 다시 검색해 주세요.",
        );
    } finally {
      if (controller.current === pending) wait("");
    }
  }
  async function search(e: FormEvent) {
    e.preventDefault();
    if (busy || processing || query.trim().length < 2) return;
    const pending = new AbortController();
    controller.current = pending;
    wait("학교명과 공식 주소를 확인하고 있어요.");
    resetMessages();
    choose([]);
    try {
      const res = await fetch(
        "/api/school-search?q=" + encodeURIComponent(query.trim()),
        { signal: pending.signal },
      );
      if (!res.ok) throw Error();
      const data: { schools: DirectorySchool[]; notice?: string } =
        await res.json();
      if (pending.signal.aborted) return;
      if (data.schools.length === 1) {
        await prepare(data.schools[0]);
        return;
      }
      choose(data.schools);
      if (!data.schools.length)
        warn(
          data.notice ||
            "학교를 찾지 못했어요. 지역과 학교 이름을 띄어 써 보세요.",
        );
      else say(data.notice || "주소를 확인하고 학교를 골라 주세요.");
    } catch {
      if (!pending.signal.aborted)
        warn("학교 목록에 연결하지 못했어요. 다시 시도해 주세요.");
    } finally {
      if (controller.current === pending) wait("");
    }
  }
  const scenes = hasScenes(draft);
  const sceneOption = useMemo(() => {
    if (!draft || scenes) return;
    const converted = withBoseongScenes(draft);
    return hasScenes(converted) ? converted : undefined;
  }, [draft, scenes]);
  const preset = !draft?.campus.layout && draft?.zoneMode === "preset";
  const count = draft ? countZones(draft) : 0;
  const layout = draft?.campus.layout;
  const excludedUploads = draft?.spatial?.excluded.filter(
    (n) => n <= (draft.localUploads?.length ?? 0),
  );
  const overlap = !!(
    draft &&
    !layout &&
    !preset &&
    overlappingZones(draft.zones)
  );
  const ready =
    !processing &&
    !dirty &&
    !!(
      draft &&
      (layout
        ? layoutReady(layout, draft.zones)
        : preset ||
          (draft.campus.frontPhoto &&
            count === 6 &&
            !overlap &&
            draft.zones.every((z) => z.name.trim())))
    );
  async function store(value: TeacherDraft) {
    await savePreparation(value);
    list((prev) => [
      value,
      ...prev.filter(
        (entry) => entry.school.schoolCode !== value.school.schoolCode,
      ),
    ]);
  }
  async function save() {
    if (!draft || busy || drawing) return;
    resetMessages();
    wait("저장 중…");
    try {
      await store(draft);
      say(
        "이 브라우저의 ‘저장한 학교’에 보관했어요. 같은 학교는 최신 설정으로 바뀌어요.",
      );
    } catch {
      warn("이 브라우저에 저장하지 못했어요. 수업은 바로 열 수 있어요.");
    } finally {
      wait("");
    }
  }
  async function open(e: FormEvent) {
    e.preventDefault();
    if (
      !draft ||
      busy ||
      !label.trim() ||
      !ready ||
      !reviewed ||
      posting.current ||
      drawing
    )
      return;
    posting.current = true;
    wait("수업 코드를 만들고 있어요.");
    resetMessages();
    try {
      creation.current ??= crypto.randomUUID();
      const res = await fetch("/api/school-classes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          className: label.trim(),
          campus: draft.campus,
          zones: preset ? undefined : draft.zones,
          idempotencyKey: creation.current,
        }),
      });
      if (!res.ok) throw Error();
      const created: Opened = await res.json();
      report(created);
      scroll();
      try {
        rememberSchoolClass(created.project, created.teacherKey);
        await store(draft);
      } catch {
        say(
          "수업이 열렸지만 기기에 저장하지 못했어요. 입장 코드를 기록해 주세요.",
        );
      }
    } catch {
      warn(
        "수업을 열지 못했어요. 반 이름과 사진, 구역을 확인하고 다시 시도해 주세요.",
      );
    } finally {
      posting.current = false;
      wait("");
    }
  }
  const picker = (
    <SchoolPhotos
      photos={uploads}
      onChange={(photos) => {
        pick(photos);
        changed(!!draft);
        approve(false);
        if (!manualSchool || !photos.length) resetMessages();
      }}
      onBusy={read}
      disabled={!!busy || drawing}
    />
  );
  const waiting =
    busy && busy !== "수업 코드를 만들고 있어요." && busy !== "저장 중…";
  return (
    <div className={s.page}>
      <AppHeader compact current="teacher" />
      <main className={s.main} data-scenes={scenes && !shared}>
        <nav>
          <Link href="/teacher">← 수업 설계실</Link>
          {!draft ? (
            <Link href="/teacher/campuses?manual=1">
              직접 설정 · 기존 학교 목록
            </Link>
          ) : (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                resetDraft();
                type("");
              }}
            >
              다른 학교 찾기
            </button>
          )}
        </nav>
        <div className={s.start} ref={top} />
        {!draft && (
          <section className={s.search} data-files={uploads.length > 0}>
            <div className={s.intro}>
              <span className={s.kicker}>MOAKIT SCHOOL+　/　플로리스트</span>
              <h1>우리 학교 정원 수업 준비</h1>
              <p>
                학교 사진을 여러 장 올리면 AI가 건물과 화단의 위치를 비교해
                배치도에 연결해요. 학교 홈페이지와 위성사진도 확보한 경우에 함께
                살펴봐요.
              </p>
              <form id="school-search" onSubmit={search}>
                <label htmlFor="lookup">
                  지역과 학교 이름 또는 학교 홈페이지 주소
                </label>
                <div className={s.row}>
                  <input
                    id="lookup"
                    type="search"
                    autoComplete="off"
                    maxLength={2048}
                    placeholder="광주 남구 문성중학교"
                    value={query}
                    disabled={!!busy}
                    onChange={(e) => {
                      type(e.target.value);
                      choose([]);
                      resetMessages();
                    }}
                  />
                  {!uploads.length && (
                    <button
                      className={s.primary}
                      disabled={!!busy || processing || query.trim().length < 2}
                    >
                      AI로 학교 만들기
                    </button>
                  )}
                </div>
              </form>
              <div className={s.examples}>
                입력 예시
                {[
                  "전남 보성초등학교",
                  "광주 남구 문성중학교",
                  "bongsun.jge.ms.kr",
                ].map((text) => (
                  <button
                    key={text}
                    type="button"
                    disabled={!!busy}
                    onClick={() => {
                      type(text);
                      choose([]);
                      resetMessages();
                    }}
                  >
                    {text}
                  </button>
                ))}
              </div>
              <div className={s.uploader}>
                <strong>
                  학교 사진 추가 <small>선택</small>
                </strong>
                {picker}
                {uploads.length > 0 && (
                  <div className={s.actions}>
                    <button
                      className={s.primary}
                      type="submit"
                      form="school-search"
                      disabled={!!busy || processing || query.trim().length < 2}
                    >
                      사진 {uploads.length}장 함께 분석
                    </button>
                    {query.trim().length < 2 && (
                      <small>
                        위에 학교 이름이나 홈페이지 주소를 입력해 주세요.
                      </small>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className={s.cover}>
              <Image
                src="/assets/schools/bongsun/tour/d.webp"
                alt="봉선중학교 본관 옆길 AI 예상 공간"
                fill
                sizes="(max-width: 860px) 96vw, 40vw"
                priority
              />
              <span>봉선중학교　·　AI 예상 공간</span>
            </div>
          </section>
        )}
        {busy && (
          <div className={s.status} role="status">
            <span className={s.spinner} />
            <div>
              {busy}
              {waiting && (
                <small>
                  사진을 읽고 배치도를 만드는 데 1분 정도 걸릴 수 있어요.
                </small>
              )}
            </div>
            {waiting && (
              <button
                type="button"
                onClick={() => {
                  controller.current?.abort();
                  wait("");
                }}
              >
                취소
              </button>
            )}
          </div>
        )}
        {(!draft || shared) && note && (
          <p role="status" className={s.status}>
            {note}
          </p>
        )}
        {!draft && error && (
          <div role="alert" className={s.warning}>
            {error}
            {manualSchool && !busy && uploads.length > 0 && (
              <div className={s.manualRetry}>
                <span>
                  {manualSchool.region} {manualSchool.schoolName}에 올린 사진{" "}
                  {uploads.length}장을 그대로 쓸 수 있어요. 학생 얼굴이 보이는
                  사진은 먼저 삭제해 주세요.
                </span>
                <button
                  type="button"
                  className={s.primary}
                  disabled={processing}
                  onClick={() => void prepare(manualSchool, true)}
                >
                  직접 위치 연결
                </button>
              </div>
            )}
          </div>
        )}
        {!draft && !busy && choices.length > 0 && (
          <div className={s.list}>
            {choices.map((school) => (
              <button
                key={school.schoolCode}
                disabled={processing}
                onClick={() => void prepare(school)}
              >
                <strong>
                  {school.schoolName}　·　{school.region}
                </strong>
                <span>{school.address || school.homepage}</span>
              </button>
            ))}
          </div>
        )}
        {!draft && !busy && !choices.length && saved.length > 0 && (
          <section>
            <h2>
              저장한 학교 <small>이 브라우저</small>
            </h2>
            <div className={s.list}>
              {saved.map((value) => (
                <button
                  disabled={processing}
                  key={value.school.schoolCode}
                  onClick={() => load(value)}
                >
                  <strong>{value.school.schoolName}</strong>
                  <span>
                    {value.school.region} · {countZones(value)}/6 구역
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
        {!draft && (
          <p className={s.foot}>
            학교 정보는 나이스 학교기본정보로 확인해요. 분석을 누르면 올린
            사진과 공개 학교 자료를 AI가 판독해요. 배치도는 사진에서 추정한 상대
            위치를 보여 줍니다.
          </p>
        )}
        {draft && shared && (
          <section className={s.panel}>
            <h1>
              {draft.school.schoolName} · {shared.project.className}
            </h1>
            <ClassJoinShare code={shared.project.classCode} />
            <div className={s.actions}>
              <Link href="/teacher/lesson">수업 자료 열기 ↗</Link>
              <button
                type="button"
                onClick={() => {
                  report(undefined);
                  name("");
                  creation.current = null;
                  resetMessages();
                  scroll();
                }}
              >
                같은 학교로 다른 반 열기
              </button>
            </div>
            <ClassMap key={shared.project.id} project={shared.project} teacherKey={shared.teacherKey} />
          </section>
        )}
        {draft && !shared && (
          <>
            <header className={s.heading}>
              <div>
                <span className={s.kicker}>
                  {scenes
                    ? "AI 정원 수업"
                    : layout?.mapPhoto !== undefined
                      ? "사진 대조 · 정원 수정안"
                      : draft.analyzed
                        ? layout && !count
                          ? "화단 경계 확인 필요"
                          : "AI 판독 완료"
                        : "학교 자료 확인"}
                  　/　
                  {draft.school.region}
                </span>
                <h1>{draft.school.schoolName}</h1>
                {!scenes && (
                  <p>{draft.school.address || draft.school.region}</p>
                )}
              </div>
              <div className={s.headActions}>
                {scenes && draft.school.schoolCode === "8602014" && (
                  <Link
                    href="/preview/boseong"
                    target="_blank"
                    rel="noopener noreferrer"
                    prefetch={false}
                  >
                    학생 화면에서 연습 ↗
                  </Link>
                )}
                <button
                  type="button"
                  disabled={
                    !!busy ||
                    drawing ||
                    processing ||
                    dirty ||
                    (!layout && !preset && !draft.campus.frontPhoto)
                  }
                  onClick={() => void save()}
                >
                  이 기기에 학교 저장
                </button>
              </div>
            </header>
            {sceneOption && !dirty && (
              <div className={s.convert}>
                <div>
                  <strong>보성초 AI 정원 6곳</strong>
                  <p>
                    학교 사진을 참고해 만든 여섯 장면으로 바꿔 보세요. 기존
                    수업은 유지되며 이 수정안의 화단 경계가 바뀌어요.
                  </p>
                </div>
                <button
                  type="button"
                  className={s.primary}
                  disabled={!!busy || processing || drawing}
                  onClick={() => {
                    load({ ...sceneOption, localUploads: uploads });
                    say(
                      "넓은 화단 여섯 곳을 준비했어요. 확인 후 새 수업을 열어 주세요.",
                    );
                  }}
                >
                  AI 예상 공간 6곳 적용
                </button>
              </div>
            )}
            {note && (
              <p role="status" className={s.status}>
                {note}
              </p>
            )}
            {!dirty && !!excludedUploads?.length && (
              <p className={s.warning} role="status">
                올린 순서로 {excludedUploads.join("번, ")}번 사진이 분석
                결과에서 빠졌어요. 아래 목록에 남아 있어 다시 분석할 수 있어요.
              </p>
            )}
            <details
              className={s.morePhotos}
              key={"pick" + version}
              open={
                (!layout && !preset && !draft.campus.frontPhoto) || undefined
              }
            >
              <summary>
                {layout
                  ? "학교 사진 추가 · 다시 분석"
                  : "학교 사진 여러 장으로 배치도 만들기"}
              </summary>
              {picker}
              <p>
                {scenes
                  ? "추가한 원본 사진을 함께 분석해 새 배치도를 만들어요. 다시 분석하면 현재 AI 예상 공간과 화단 경계가 바뀔 수 있어요."
                  : "현재 목록의 사진을 모두 함께 분석해요. 다시 분석하면 수정한 구역이 새 배치도로 바뀝니다."}
              </p>
              <div className={s.actions}>
                <button
                  type="button"
                  className={s.primary}
                  disabled={!uploads.length || processing || !!busy || drawing}
                  onClick={() => void prepare(draft.school)}
                >
                  사진 {uploads.length}장 함께 분석
                </button>
                {uploads.length > 0 && (
                  <button
                    type="button"
                    disabled={processing || !!busy || drawing}
                    onClick={() => void prepare(draft.school, true)}
                  >
                    직접 위치 연결
                  </button>
                )}
                {dirty && (
                  <button
                    type="button"
                    disabled={processing || !!busy}
                    onClick={() => {
                      pick(draftUploads(draft));
                      changed(false);
                      resetMessages();
                    }}
                  >
                    사진 변경 취소
                  </button>
                )}
              </div>
            </details>
            {dirty && (
              <p className={s.warning} role="status">
                사진을 변경했어요. 다시 분석하거나 사진 변경을 취소하면 수업을
                열 수 있어요.
              </p>
            )}
            {error && (
              <p role="alert" className={s.warning}>
                {error}
              </p>
            )}
            {!dirty &&
              !sceneOption &&
              layout?.sites.length === 1 &&
              (layout.views.length > 1 ||
                (draft.localUploads?.length ?? 0) > 1) && (
                <p role="status" className={s.warning}>
                  <strong>여섯 구역이 모두 한 장소에 있어요.</strong> 다른 곳도
                  꾸미려면 아래 ‘장소 나누기’에서 구역을 옮겨 주세요.
                </p>
              )}
            <div className={s.layout}>
              <div className={s.left}>
                {layout ? (
                  <SchoolLayoutReview
                    key={version}
                    draft={draft}
                    update={update}
                    drawing={drawing}
                    onDrawing={markDrawing}
                    disabled={!!busy || processing}
                  />
                ) : preset ? (
                  <>
                    <p>{descriptions.preset}</p>
                    <TeacherWalk />
                  </>
                ) : (
                  <>
                    {!draft.analyzed && (
                      <p className={s.warning}>
                        AI 판독 결과가 없어요. 확인된 사진을 검토하거나 다른
                        사진을 선택할 수 있어요.
                      </p>
                    )}
                    {draft.campus.frontPhoto ? (
                      <>
                        <div className={s.actions}>
                          <button
                            type="button"
                            aria-pressed={view === "edit"}
                            onClick={() => viewAs("edit")}
                          >
                            사진에서 구역 확인
                          </button>
                          <button
                            type="button"
                            disabled={!ready || drawing}
                            aria-pressed={view === "orbit"}
                            onClick={() => viewAs("orbit")}
                          >
                            360° 미리보기
                          </button>
                        </div>
                        <p>{descriptions[draft.zoneMode]}</p>
                        {view === "orbit" ? (
                          <SurveyOrbit
                            teacher
                            campus={draft.campus}
                            zones={draft.zones}
                          />
                        ) : (
                          <>
                            <ZoneSetup
                              key={version}
                              photo={draft.campus.frontPhoto}
                              zones={draft.zones}
                              onDrawing={markDrawing}
                              change={(zones) =>
                                update({ ...draft, zones, zoneMode: "manual" })
                              }
                            />
                            {count > 0 && count < 6 && (
                              <button
                                type="button"
                                disabled={overlap || drawing}
                                onClick={() => {
                                  const zones = subdivideZones(draft.zones);
                                  if (
                                    zones.filter((z) => z.outline).length ===
                                    count
                                  ) {
                                    warn(
                                      "지금 화단은 더 나누기 어려워요. 다른 화단을 추가해 주세요.",
                                    );
                                    return;
                                  }
                                  update({
                                    ...draft,
                                    zones,
                                    zoneMode: "manual",
                                  });
                                  revise((v) => v + 1);
                                }}
                              >
                                확인한 화단을 최대 6구역으로 나누기
                              </button>
                            )}
                            {overlap && (
                              <p role="alert" className={s.warning}>
                                서로 겹치는 구역이 있어요. 경계를 다시 그려
                                주세요.
                              </p>
                            )}
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <h2>화단이 보이는 전경 한 장이 필요해요</h2>
                        <p>
                          학생 얼굴이 나오지 않고 건물 아래 화단과 땅이 보이는
                          가로 사진을 골라 주세요.
                        </p>
                      </>
                    )}
                  </>
                )}
                <form className={s.launch} onSubmit={open}>
                  <h2>모둠 수업 열기</h2>
                  <p>
                    최대 5모둠이 같은 학교를 꾸며요. 모둠별로 A~F 구역을 나눠 맡고
                    다른 모둠과 비교해요. 한 학생이 여러 구역을 맡을 수 있어요.
                  </p>
                  {ready && !drawing ? (
                    <label className={s.check}>
                      <input
                        type="checkbox"
                        checked={reviewed}
                        onChange={(e) => approve(e.target.checked)}
                      />
                      학교와 여섯 구역을 확인했어요.
                    </label>
                  ) : (
                    <p className={s.warning}>
                      {drawing
                        ? "그리던 구역을 확정하거나 점을 취소해 주세요."
                        : dirty
                          ? "‘학교 사진 추가 · 다시 분석’에서 사진 변경을 적용하거나 취소해 주세요."
                          : "여섯 구역을 모두 확인하면 수업을 열 수 있어요."}
                    </p>
                  )}
                  <label htmlFor="class">반 이름</label>
                  <div className={s.row}>
                    <input
                      id="class"
                      maxLength={50}
                      value={label}
                      placeholder="예) 1학년 2반"
                      disabled={!!busy}
                      onChange={(e) => {
                        name(e.target.value);
                        creation.current = null;
                      }}
                    />
                    <button
                      className={s.primary}
                      disabled={
                        !!busy ||
                        !ready ||
                        drawing ||
                        !label.trim() ||
                        !reviewed
                      }
                    >
                      수업 열기
                    </button>
                  </div>
                </form>
              </div>
              <Evidence draft={draft} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}
