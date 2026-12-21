"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { boseongOrbit } from "@/lib/boseong-orbit";
import { gardenSceneIndex, isGardenScene } from "@/lib/scene-packs";
import { GardenFilm } from "./GardenFilm";
import { teamFilmPlans } from "@/lib/garden-film-script";
import { SurveyOrbit } from "./SurveyOrbit";
import { SchoolMap } from "@/components/SchoolMap";
import { zonePhoto, type SchoolLayout } from "@/lib/school-layout";
import { OrbitEditor, type OrbitTools } from "./OrbitEditor";
import { GardenOrbit } from "@/components/GardenOrbit";
import { TeamGardens } from "@/components/TeamGardens";
import {
  BedItems,
  PhotoSphere,
  PhotoReview,
  type PhotoMemory,
} from "@/components/PhotoSphere";
import { PlantSizeControls } from "@/components/PlantSizeControls";
import { GardenColors } from "./GardenColors";
import { isClassCodeValid, normalizeClassCode } from "@/lib/class-code";
import { CampusWalk, PlantedItems } from "@/components/CampusWalk";
import {
  sceneUrl,
  tourNames,
  tourZones,
  expandPlan,
  groundFrame,
  groundAsset,
  onGround,
} from "@/lib/campus-tour";
import {
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type RefObject,
} from "react";
import type { SchoolProject } from "@/domain/models";
import {
  asset,
  sections,
  isGravel,
  defaultSize,
  sizeLimit,
  elementCount,
  removeItem,
  type GardenItem,
  type Point,
  clamp,
  design,
  gardenNotes,
  moods,
  palette,
  defaults,
  quota,
  type Plan,
  type Seat,
  type Zone,
} from "@/lib/florist";
import { fits, clipZone, translateGarden } from "@/lib/florist";
import { DEMO_MINI_GARDEN_KIT } from "@/data/demo-mini-garden";
import { getStudentMiniGardenDesignStorageKey } from "@/lib/project-store";
import { writeBrowserStorage } from "@/lib/use-browser-storage";
import { letters, rect, requestRoom, useRoom } from "@/components/GardenZones";
import { getStudentWorkEditKey } from "@/lib/student-work-key";
import s from "./Florist.module.css";

const subscribeHydration = () => () => {};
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
function useGardenViews(
  seats: Seat[],
  team: number | undefined,
  shared: boolean,
  tourEditor: boolean,
  key: string,
  place: number,
  prepared?: Zone[],
) {
  const teamMembers = useMemo(
    () => seats.filter((member) => member.seat === team),
    [seats, team],
  );
  const otherBeds = useMemo(() => {
    if (!tourEditor) return [];
    if (shared)
      return teamMembers.flatMap((seat) =>
        seat.plan?.items.length && !seat.mine && seat.plan.place !== place
          ? [{ name: seat.nickname, plan: seat.plan }]
          : [],
      );
    return tourNames.flatMap((_, i) => {
      if (i === place) return [];
      const saved = restore(key + ":bed:" + i);
      if (prepared && saved.place === i && saved.items.length) {
        const { x, y, w, h, name } = prepared[i];
        return [
          {
            name,
            plan: {
              ...saved,
              x,
              y,
              w,
              h,
              items: saved.items.filter((item) =>
                fits(prepared[i], item, true),
              ),
            },
          },
        ];
      }
      return saved.place === i && saved.items.length
        ? [{ name: tourNames[i], plan: expandPlan(saved) }]
        : [];
    });
  }, [tourEditor, shared, teamMembers, key, place, prepared]);
  return { teamMembers, otherBeds };
}
function SitePhotos({
  layout,
  site,
  zones,
  selected,
  onChoose,
  disabled,
}: {
  layout: SchoolLayout;
  site: number;
  zones: Zone[];
  selected: number;
  onChoose?: (zone: number) => void;
  disabled?: (zone: number) => boolean;
}) {
  const [angle, look] = useState(0);
  const location = layout.sites[site];
  const generated = isGardenScene(layout.views[location?.photos[0]]?.image);
  const index = location?.photos[angle];
  const photo = layout.views[index];
  if (!photo) return <p>이 장소에 연결된 사진이 없어요.</p>;
  return (
    <section
      className={s.sitePhotos}
      aria-label={location.name + (generated ? " 정원 자료" : " 현장 사진")}
    >
      <div className={s.shot} data-view={index}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.image}
          alt={
            location.name +
            (angle === 0
              ? generated
                ? " AI 예상 공간"
                : " 화단 사진"
              : " 참고 사진 " + angle)
          }
        />
        {angle === 0 &&
          onChoose &&
          zones.map(
            (z, zone) =>
              layout.assignments[zone] === site &&
              z.outline && (
                <button
                  type="button"
                  className={s.zone}
                  key={zone}
                  aria-pressed={selected === zone}
                  aria-label={letters[zone] + " " + z.name}
                  style={{ ...rect(z), clipPath: clipZone(z) }}
                  disabled={disabled?.(zone)}
                  onClick={() => onChoose(zone)}
                >
                  {letters[zone]}
                </button>
              ),
          )}
      </div>
      {location.photos.length > 1 && (
        <div className={s.shots} role="group" aria-label="같은 장소의 사진">
          {location.photos.map((id, i) => (
            <button
              key={id}
              type="button"
              aria-pressed={angle === i}
              onClick={() => look(i)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={layout.views[id]?.image} alt="" />
              {i ? "참고 " + i : generated ? "AI 예상 공간" : "꾸밀 사진"}
            </button>
          ))}
        </div>
      )}
      <p aria-live="polite">
        {angle > 0
          ? generated
            ? "학교 참고 사진이에요. "
            : "다른 각도에서 본 모습이에요. "
          : ""}
        {photo.note || location.note}
      </p>
    </section>
  );
}
// Each thumbnail follows the assignment, even after teachers rearrange the sites.
// Native reference frames never inherit polygons from the generated camera.
function GardenTour({
  layout,
  zones,
  at,
  initialAngle,
  cameraRef,
  plan,
  onPick,
  busy,
  members,
  taken,
  children,
}: {
  layout: SchoolLayout;
  zones: Zone[];
  at: number;
  initialAngle: number;
  cameraRef: RefObject<PhotoMemory | null>;
  plan?: Plan;
  onPick: (zone: number) => void;
  busy: boolean;
  members?: Seat[];
  taken?: number;
  children: React.ReactNode;
}) {
  const [comparison, compare] = useState<{ at: number; index: number }>();
  const reference = comparison?.at === at ? comparison.index : 0;
  const [map, setMap] = useState(false);
  const [failed, setFailed] = useState<string>();
  const site = layout.sites[layout.assignments[at]];
  const photos = site.photos.filter(
    (id, i) =>
      !i || (id !== layout.mapPhoto && !isGardenScene(layout.views[id].image)),
  );
  const image = layout.views[photos[reference] ?? photos[0]];
  const name = zones[at].name;
  function pickZone(zone: number) {
    if (busy) return;
    setMap(false);
    compare(undefined);
    const next = (zone + zones.length) % zones.length;
    if (next !== at) cameraRef.current = null;
    onPick(next);
  }
  return (
    <section className={s.grid + " " + s.sceneTour}>
      <div>
        {map ? (
          <SchoolMap
            layout={layout}
            active={layout.assignments[at]}
            disabled={busy}
            onSelect={(index) => {
              const first = layout.assignments.indexOf(index);
              if (first >= 0) pickZone(first);
            }}
          />
        ) : reference === 0 ? (
          <PhotoSphere
            key={at + "-" + image.image}
            place={at}
            scene={{ image: image.image, zone: zones[at] }}
            initialAngle={initialAngle}
            cameraRef={cameraRef}
            plan={plan}
            onReturn={
              photos.length > 1 ? () => compare({ at, index: 1 }) : undefined
            }
          />
        ) : (
          <div className={s.scenePicture}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={photos[reference]}
              src={image.image}
              alt={name + " 학교 참고 사진"}
              fetchPriority="high"
              draggable={false}
              onError={() => setFailed(image.image)}
              onLoad={() => setFailed(undefined)}
            />
            <span className={s.sceneBadge}>학교 참고 사진</span>
            <button
              type="button"
              className={s.sceneCompare}
              onClick={() => compare(undefined)}
            >
              360° 공간 보기
            </button>
            {failed === image.image && (
              <span role="alert">
                사진을 불러오지 못했어요. 연결을 확인해 주세요.
              </span>
            )}
          </div>
        )}
        {reference > 0 && !map && photos.length > 2 && (
          <div
            className={s.referenceTabs}
            role="group"
            aria-label="학교 참고 사진"
          >
            {photos.slice(1).map((id, i) => (
              <button
                key={id}
                type="button"
                aria-pressed={reference === i + 1}
                onClick={() => compare({ at, index: i + 1 })}
              >
                사진 {i + 1}
              </button>
            ))}
          </div>
        )}
        <div className={s.sceneCaption} aria-live="polite">
          <strong>
            {letters[at]}　{name}
          </strong>
          <div className={s.sceneNav} role="group" aria-label="장소 이동">
            <span>
              {at + 1} / {zones.length}
            </span>
            {[-1, 1].map((direction) => (
              <button
                key={direction}
                type="button"
                disabled={busy}
                className={s.sceneArrow}
                data-right={direction > 0}
                aria-label={direction > 0 ? "다음 장소" : "이전 장소"}
                onClick={() => pickZone(at + direction)}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="24"
                  height="24"
                  aria-hidden="true"
                >
                  <path
                    d={direction > 0 ? "M8 4l8 8-8 8" : "M16 4l-8 8 8 8"}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            ))}
          </div>
        </div>
        <nav className={s.sceneStrip} aria-label="여섯 장소 둘러보기">
          {zones.map((z, i) => {
            const member = members?.find((m) => m.zone === i);
            const anchor = layout.sites[layout.assignments[i]].photos[0];
            return (
              <button
                type="button"
                key={i}
                disabled={busy}
                aria-pressed={i === at}
                onClick={() => pickZone(i)}
              >
                <span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={layout.views[anchor].image}
                    alt=""
                    draggable={false}
                  />
                  <b>{letters[i]}</b>
                </span>
                <strong>{z.name}</strong>
                {members && (
                  <small data-held={!!member && !member.mine}>
                    {taken === i
                      ? "내 구역"
                      : member
                        ? member.nickname + " 담당"
                        : taken === undefined
                          ? "선택 가능"
                          : "빈 구역"}
                  </small>
                )}
              </button>
            );
          })}
        </nav>
      </div>
      <aside>
        <button
          type="button"
          className={s.showMap}
          aria-pressed={map}
          onClick={() => setMap(!map)}
        >
          {map ? "정원으로 돌아가기" : "학교 지도 보기"}
        </button>
        <strong>
          {letters[at]} · {name}
        </strong>
        <p className={s.guide}>
          {reference && !map ? image.note : site.note || image.note}
        </p>
        {children}
        <p className={s.micro}>
          학교 사진과 배치도를 참고한 3D예요. AI 예상 사진과 실제 모습은 다를 수
          있어요.
        </p>
      </aside>
    </section>
  );
}

export default function Florist({
  project,
  session,
  nickname,
  next,
}: {
  project: SchoolProject;
  session: string;
  nickname: string;
  next: () => void;
}) {
  const layout = project.campusModel?.layout;
  const shared = !!(project.zones && project.sharedClass);
  const tour =
    project.campusTour === "bongsun-v1" ||
    (!project.campusModel?.frontPhoto && !layout && !project.zones);
  const key =
    (tour ? "schoolWalk:v1:" : "schoolPlus:") + project.id + ":" + session;
  const zones =
    project.zones ??
    (tour ? tourZones : defaults.map((z) => ({ ...z, outline: undefined })));
  const sceneTour =
    !!layout &&
    zones.length === 6 &&
    zones.every((_, i) => isGardenScene(zonePhoto(project.campusModel, i)));
  const boseong = useMemo(() => {
    if (!sceneTour || !project.zones?.every((z) => z.outline?.length)) return;
    const sites = project.zones.map((_, i) =>
      gardenSceneIndex(zonePhoto(project.campusModel, i)),
    );
    // A teacher can reassign the six beds. Look up physical sites by image.
    if (new Set(sites).size !== 6) return;
    return boseongOrbit(project.zones, sites);
  }, [sceneTour, project.zones, project.campusModel]);
  const practiceScenes = sceneTour && !shared;
  const query = useSearchParams();
  const zone =
    !shared && (session === "bongsun-tour" || sceneTour)
      ? query.get("zone")
      : null;
  const preview = zone && zone.length === 1 ? letters.indexOf(zone) : -1;
  const [d, set] = useState(() => {
    let saved = restore(key);
    if (practiceScenes && preview >= 0 && saved.place !== preview) {
      const prior = restore(key + ":bed:" + preview);
      saved = prior.place === preview ? prior : { ...initial, place: preview };
    }
    if (tour) return expandPlan(saved);
    const { x, y, w, h } = zones[saved.place];
    return {
      ...saved,
      x,
      y,
      w,
      h,
      items: saved.items.filter((t) => fits(zones[saved.place], t, sceneTour)),
    };
  });
  // A teacher can link straight to a direction in the public practice tour.
  // Class sessions always start with their own team and space selection.
  const [explore, visit] = useState(tour || shared ? preview : d.place);
  const [browsing, browse] = useState<number>();
  const source = zonePhoto(project.campusModel, d.place);
  const scene =
    sceneTour && source ? { image: source, zone: zones[d.place] } : undefined;
  const photo = tour
    ? sceneUrl(d.place)
    : source ||
      (layout ? undefined : "/assets/schools/bongsun/front-reference.jpg");
  // A practice shortcut can open the whole school without claiming a classroom seat.
  const openOrbit =
    ((tour && session === "bongsun-tour" && !shared && preview < 0) ||
      practiceScenes) &&
    query.get("view") === "orbit";
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const [step, go] = useState(openOrbit ? 1 : 0);
  const [view, setView] = useState<"orbit" | "photo">("orbit");
  const [wide, startWide] = useState(openOrbit && (!boseong || preview < 0));
  const [rotateOnly, setRotateOnly] = useState(false);
  const tourEditor = tour && step === 1;
  const survey =
    !tour && source && (layout || project.campusModel?.survey) && project.zones
      ? project.campusModel
      : undefined;
  const surveyEditor = Boolean(survey && step === 1);
  const inOrbit = (tourEditor || surveyEditor) && view === "orbit";
  const interactive = tourEditor || inOrbit || (!!boseong && surveyEditor);
  const cameraRef = useRef<PhotoMemory | null>(null);
  const initialAngle =
    preview >= 0 && explore === preview ? Number(query.get("angle")) : 0;
  const [active, select] = useState(-1);
  const [kind, pick] = useState(tour ? 2 : 0);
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
  const [aiCode, typeCode] = useState("");
  const [category, categoryTo] = useState(tour ? 0 : 1);
  const [width, setWidth] = useState(0.14);
  const [erase, eraser] = useState(false);
  const drag = useRef<{
    index: number;
    offset: Point;
    id: number;
    trail?: GardenItem[];
  } | null>(null);
  const orbit = useRef<OrbitTools>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const transfer = useRef<{
    pointer: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const skipClick = useRef(false);
  function pickFromPalette(
    e: PointerEvent<HTMLButtonElement>,
    material: number,
  ) {
    if (!interactive || busy || !e.isPrimary || e.button !== 0) return;
    skipClick.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    transfer.current = {
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    };
    if (ghost.current)
      ghost.current.style.backgroundImage =
        "url(" + (sceneTour ? asset(material) : groundAsset(material)) + ")";
  }
  function dragFromPalette(e: PointerEvent<HTMLButtonElement>) {
    const g = transfer.current;
    if (!g || g.pointer !== e.pointerId || !ghost.current) return;
    if (!g.moved && Math.hypot(g.x - e.clientX, g.y - e.clientY) < 7) return;
    g.moved = true;
    ghost.current.hidden = false;
    ghost.current.style.transform =
      "translate3d(" + (e.clientX - 32) + "px," + (e.clientY - 65) + "px,0)";
  }
  function finishFromPalette(
    e: PointerEvent<HTMLButtonElement>,
    material: number,
  ) {
    const g = transfer.current;
    if (!g || g.pointer !== e.pointerId) return;
    if (ghost.current) ghost.current.hidden = true;
    transfer.current = null;
    if (e.type !== "pointerup" || !g.moved) return;
    skipClick.current = true;
    tool(material);
    orbit.current?.drop(material, e);
  }
  const painting = isGravel(kind);
  function tool(i: number) {
    setRotateOnly(false);
    pick(i);
    select(-1);
    eraser(false);
    note("");
  }
  function allowed(place: number, t: GardenItem) {
    return tour ? onGround(place, t) : fits(zones[place], t, sceneTour);
  }
  const [ratio, resize] = useState(1.6);
  const chosen = d.items[active];
  // A rotated plant can be partly outside the frame or hidden by a taller one.
  const recoverable = editingOptions();
  function editingOptions() {
    if (step !== 1 || !d.items.some((t) => !isGravel(t.kind))) return null;
    let nth = 0;
    return (
      <select
        aria-label="배치한 재료 선택"
        className={s.itemSelect}
        value={active}
        onChange={(e) => {
          const i = Number(e.target.value),
            t = d.items[i];
          if (!t) return;
          select(i);
          setRotateOnly(false);
          pick(t.kind);
          categoryTo(
            sections.findIndex((c) => c.kinds.some((k) => k === t.kind)),
          );
          eraser(false);
          note("");
        }}
      >
        <option value={-1} disabled>
          놓은 재료 선택
        </option>
        {d.items.map((t, i) =>
          isGravel(t.kind) ? null : (
            <option value={i} key={i}>
              {++nth}. {palette[t.kind][0]}
            </option>
          ),
        )}
      </select>
    );
  }
  function update(p: Partial<Plan>) {
    const value = { ...d, ...p };
    if (!value.items.every((t) => allowed(value.place, t))) {
      note("재료가 경계를 벗어나요. 안쪽으로 옮기거나 크기를 줄여 주세요.");
      return;
    }
    set(value);
    note("");
    toggle(false);
    if (result) {
      URL.revokeObjectURL(result);
      show("");
    }
    try {
      localStorage.setItem(key, JSON.stringify(value));
      if ((tour || sceneTour) && !shared)
        localStorage.setItem(
          key + ":bed:" + value.place,
          JSON.stringify(value),
        );
    } catch {
      note("기기 저장 공간이 부족해요. 화면을 닫기 전에 설계도를 인쇄하세요.");
    }
  }
  function adjust(patch: Partial<GardenItem>) {
    if (!chosen) return;
    update({
      items: d.items.map((v, i) => (i === active ? { ...v, ...patch } : v)),
    });
  }
  function point(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: clamp((e.clientX - r.left) / r.width),
      y: clamp((e.clientY - r.top) / r.height),
    };
  }

  const [editKey] = useState(() =>
    shared && typeof window !== "undefined"
      ? getStudentWorkEditKey(session)
      : undefined,
  );
  const room = useRoom(shared ? project.classCode : undefined, editKey);
  const [teamChoice, pickTeam] = useState<number>();
  const [savedBed, markSaved] = useState<Plan>();
  const [locked, lock] = useState<{ team: number; zone: number }>();
  const mine = room.seats.find((v) => v.mine);
  // A reservation is immediate. Keep it pinned during the next room refresh,
  // and recover it from the server when the student rejoins the lesson.
  const team = mine?.seat ?? locked?.team ?? teamChoice;
  const taken = mine?.zone ?? locked?.zone;
  const { teamMembers, otherBeds } = useGardenViews(
    room.seats,
    team,
    shared,
    (interactive || (step >= 2 && (tour || !!boseong))) &&
      (!practiceScenes || !!boseong),
    key,
    d.place,
    boseong?.zones,
  );
  const otherPlans = useMemo(
    () => otherBeds.map(({ plan }) => plan),
    [otherBeds],
  );
  const filmPlans = shared
    ? team === undefined
      ? []
      : teamFilmPlans(room.seats, team, d, taken)
    : [d, ...otherPlans];
  const occupant = (zone: number) => teamMembers.find((v) => v.zone === zone);
  const needsTeam = shared && team === undefined;
  const selection = tour ? explore : (taken ?? explore);
  const activeSite = layout?.assignments[d.place] ?? 0;
  const sceneZone = explore >= 0 ? explore : (taken ?? d.place);
  const galleryPlan = useMemo(() => {
    if (!sceneTour || step !== 0) return;
    if (shared) {
      if (mine?.zone !== sceneZone) return;
      return d.place === sceneZone && d.items.length ? d : mine.plan;
    }
    const saved =
      sceneZone === d.place ? d : restore(key + ":bed:" + sceneZone);
    return saved.place === sceneZone && saved.items.length ? saved : undefined;
  }, [sceneTour, step, shared, mine, sceneZone, d, key]);
  const shownSite = browsing ?? layout?.assignments[selection] ?? activeSite;
  const location = layout?.sites[shownSite];
  const unavailable = (i: number) =>
    busy ||
    needsTeam ||
    !zones[i]?.outline ||
    (taken !== undefined ? taken !== i : !!occupant(i));
  function choose(i: number) {
    if (unavailable(i)) return;
    if (!tour) visit(i);
    const { x, y, w, h } = tour ? groundFrame : zones[i];
    const previous =
      (tour || sceneTour) && !shared ? restore(key + ":bed:" + i) : undefined;
    update({
      place: i,
      x,
      y,
      w,
      h,
      items:
        i === d.place
          ? d.items
          : previous?.place === i
            ? tour
              ? expandPlan(previous).items
              : previous.items.filter((t) => fits(zones[i], t, sceneTour))
            : [],
    });
  }
  function changeView(mode: "orbit" | "photo") {
    setView(mode);
    setRotateOnly(false);
    setMissing(false);
    eraser(false);
    note("");
  }
  function switchPlace(i: number) {
    if (shared || i === d.place || unavailable(i)) return;
    if (sceneTour) cameraRef.current = null;
    choose(i);
    visit(i);
    select(-1);
    eraser(false);
    setRotateOnly(false);
    setMissing(false);
    startWide(false);
  }
  function startOrbit() {
    if (busy || needsTeam) return;
    if (step === 0) {
      if (shared && explore < 0 && taken === undefined) {
        visit(zones.findIndex((_, i) => !unavailable(i)));
        note("먼저 꾸밀 구역을 골라 주세요.");
        return;
      }
      const target = taken ?? (explore >= 0 ? explore : d.place);
      if (unavailable(target)) return;
      visit(target);
      void proceed(target, !shared && explore < 0);
      return;
    }
    toggle(false);
    changeView("orbit");
    startWide(false);
    go(1);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  async function shareBed() {
    if (busy || team === undefined || taken !== d.place || !d.items.length)
      return;
    wait(true);
    note("");
    try {
      await requestRoom({
        code: project.classCode,
        editKey,
        nickname,
        team,
        zone: d.place,
        plan: d,
      });
      markSaved(d);
      room.reload();
    } catch (e) {
      note(e instanceof Error ? e.message : "모둠에 저장하지 못했어요.");
    } finally {
      wait(false);
    }
  }
  async function proceed(target?: number, overview = false) {
    const nextPlace = step === 0 ? (target ?? selection) : d.place;
    if (step === 3) {
      openKit();
      return;
    }
    if (shared && (step === 0 || step === 1)) {
      if (team === undefined || unavailable(nextPlace)) return;
      wait(true);
      note("");
      try {
        await requestRoom({
          code: project.classCode,
          editKey,
          nickname,
          team,
          zone: nextPlace,
          plan: step === 1 ? d : undefined,
        });
        lock({ team, zone: nextPlace });
      } catch (e) {
        note(e instanceof Error ? e.message : "다시 시도해 주세요.");
        return;
      } finally {
        wait(false);
        room.reload();
      }
    }
    if (step === 0) {
      if (
        mine?.plan &&
        mine.plan.place === nextPlace &&
        (nextPlace !== d.place || !d.items.length)
      ) {
        update(tour ? expandPlan(mine.plan) : mine.plan);
      } else if (nextPlace !== d.place) choose(nextPlace);
      if (layout) browse(layout.assignments[nextPlace]);
      changeView("orbit");
      startWide(overview);
      select(-1);
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    toggle(false);
    go(step + 1);
  }
  function place(e: PointerEvent<HTMLDivElement>, start: boolean) {
    if (tour || step !== 1 || busy || !e.isPrimary || e.button > 0) return;
    const p = point(e);
    const frame = e.currentTarget;
    const gesture = drag.current;
    if (start) {
      const target = (e.target as HTMLElement).closest("[data-idx]");
      const index = target ? Number(target.getAttribute("data-idx")) : -1;
      const hit = d.items[index];
      if (painting && erase) {
        const aspect = frame.clientWidth / frame.clientHeight;
        const gravel = d.items.findLastIndex(
          (t) =>
            isGravel(t.kind) &&
            Math.hypot((t.x - p.x) * aspect, t.y - p.y) < t.size * 0.55,
        );
        if (gravel < 0) {
          note("지울 자갈길 위를 눌러 주세요.");
          return;
        }
        update({ items: removeItem(d.items, gravel) });
        eraser(false);
        select(-1);
        return;
      }
      if (!painting && hit && !isGravel(hit.kind)) {
        frame.setPointerCapture(e.pointerId);
        drag.current = {
          index,
          offset: { x: p.x - hit.x, y: p.y - hit.y },
          id: e.pointerId,
        };
        select(index);
        note("");
        return;
      }
      const item: GardenItem = {
        ...p,
        kind,
        size: painting ? width : defaultSize(kind, sceneTour),
      };
      if (!painting)
        while (!fits(zones[d.place], item, sceneTour) && item.size > 0.1)
          item.size = Math.max(0.1, item.size - 0.03);
      if (!allowed(d.place, item)) {
        note("화단 안쪽을 눌러 주세요.");
        return;
      }
      frame.setPointerCapture(e.pointerId);
      if (painting)
        item.stroke =
          d.items.reduce((id, t) => Math.max(id, t.stroke ?? 0), 0) + 1;
      const items = [...d.items, item];
      drag.current = {
        index: d.items.length,
        offset: { x: 0, y: 0 },
        id: e.pointerId,
        trail: painting ? items : undefined,
      };
      select(painting ? -1 : d.items.length);
      update({ items });
      return;
    }
    if (
      !gesture ||
      gesture.id !== e.pointerId ||
      !frame.hasPointerCapture(e.pointerId)
    )
      return;
    if (gesture.trail) {
      const items = gesture.trail;
      const prev = items[items.length - 1];
      const ratio = frame.clientWidth / frame.clientHeight;
      const length = Math.hypot((p.x - prev.x) * ratio, p.y - prev.y);
      const spacing = prev.size * 0.21;
      if (length < spacing) return;
      const more: GardenItem[] = [];
      const steps = Math.floor(length / spacing);
      for (let j = 1; j <= steps; j++) {
        const t = {
          ...prev,
          x:
            Math.round((prev.x + ((p.x - prev.x) * j) / steps) * 10000) / 10000,
          y:
            Math.round((prev.y + ((p.y - prev.y) * j) / steps) * 10000) / 10000,
        };
        if (allowed(d.place, t)) more.push(t);
      }
      if (more.length) {
        gesture.trail = items.concat(more);
        update({ items: gesture.trail });
      }
      return;
    }
    const pos = { x: p.x - gesture.offset.x, y: p.y - gesture.offset.y };
    update({
      items: d.items.map((v, i) =>
        i === gesture.index ? { ...v, ...pos } : v,
      ),
    });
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
      let code = project.classCode,
        requestSession = session;
      if (!canAI) {
        if (!tour || !isClassCodeValid(aiCode)) {
          note("선생님이 만든 봉선중학교 수업 코드를 입력해 주세요.");
          return;
        }
        const lookup = await fetch(
          "/api/school-classes/" + encodeURIComponent(aiCode),
          { cache: "no-store" },
        );
        if (!lookup.ok) {
          note("수업을 찾지 못했어요. 코드를 확인해 주세요.");
          return;
        }
        const { project: room } = await lookup.json();
        if (
          room?.campusTour !== "bongsun-v1" ||
          !room.sharedClass ||
          room.status !== "open" ||
          room.classCode !== aiCode
        ) {
          note("진행 중인 봉선중학교 여섯 정원 수업 코드를 사용해 주세요.");
          return;
        }
        code = room.classCode;
        const idKey = key + ":preview:" + code;
        requestSession = sessionStorage.getItem(idKey) || crypto.randomUUID();
        sessionStorage.setItem(idKey, requestSession);
      }
      const response = await fetch("/api/florist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, session: requestSession, plan: d }),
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

  const vw = Math.min(1, Math.max(0.14, d.w * 1.34)),
    vh = Math.min(1, Math.max(0.22, d.h * 1.34));
  const vx = clamp(d.x + (d.w - vw) / 2, 1 - vw),
    vy = clamp(d.y + (d.h - vh) / 2, 1 - vh);
  const canAI = Boolean(((tour && shared) || source) && project.sharedClass);
  const zoom = editing && !tour && !sceneTour;
  const aim = (
    <label>
      어떤 정원을 만들까요?
      <select
        disabled={busy}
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
  );
  const chooseTeam = shared && step === 0 && (
    <section className={s.teamPanel} aria-label="모둠 선택">
      {taken !== undefined && team !== undefined ? (
        <>
          <strong>
            {team + 1}모둠 · {letters[taken]} {zones[taken].name}
          </strong>
          {!tour && !sceneTour && (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                visit(taken);
                void proceed(taken);
              }}
            >
              내 구역 이어서 꾸미기　→
            </button>
          )}
        </>
      ) : (
        <>
          <div>
            <strong>내 모둠을 골라요</strong>
            <p>
              모둠 친구들과 정원의 주제를 정하고, A~F를 한 곳씩 나눠 맡아요.
            </p>
          </div>
          <div className={s.teams} role="group" aria-label="내 모둠">
            {Array.from({ length: quota }, (_, i) => {
              const members = room.seats.filter((v) => v.seat === i).length;
              const full = members >= zones.length;
              return (
                <button
                  type="button"
                  key={i}
                  aria-pressed={team === i}
                  aria-label={i + 1 + "모둠"}
                  aria-describedby={"team-size-" + i}
                  disabled={busy || full}
                  onClick={() => {
                    if (!tour && !sceneTour && team !== i) visit(-1);
                    pickTeam(i);
                    note("");
                  }}
                >
                  <b>{i + 1}모둠</b>
                  <small id={"team-size-" + i}>
                    {full ? "마감" : members + " / " + zones.length + "명"}
                  </small>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
  const enter = needsTeam ? (
    <button type="button" className={s.enter} disabled>
      먼저 내 모둠을 골라요
    </button>
  ) : taken !== undefined ? (
    <button
      type="button"
      className={s.enter}
      disabled={busy}
      onClick={() => {
        visit(taken);
        void proceed(taken);
      }}
    >
      {busy ? "입장 중…" : "내 구역 이어서 꾸미기　→"}
    </button>
  ) : explore < 0 ? (
    <button type="button" className={s.enter} onClick={() => visit(0)}>
      앞쪽부터 둘러보기　→
    </button>
  ) : (
    <button
      type="button"
      className={s.enter}
      disabled={busy || unavailable(explore)}
      onClick={() => void proceed()}
    >
      {busy
        ? "입장 중…"
        : occupant(explore)
          ? occupant(explore)?.nickname + " 담당 · 다른 구역을 골라요"
          : tourNames[explore] + " 꾸미기　→"}
    </button>
  );
  // The saved practice plan is local to this device and can differ from server HTML.
  if ((openOrbit || practiceScenes) && !hydrated)
    return <main className={s.wrap}>학교를 불러오고 있어요…</main>;
  const edit = {
    plan: d,
    kind,
    active,
    width,
    erase,
    busy,
    rotateOnly,
    free: setRotateOnly,
    onEdit: (plan: Plan, index: number) => {
      if (
        busy ||
        (plan.place !== d.place &&
          (shared || !inOrbit || unavailable(plan.place)))
      )
        return;
      if (plan.place !== d.place) visit(plan.place);
      update(plan);
      select(index);
    },
    onSize: (size: number) => adjust({ size }),
    onSelect: select,
    onError: note,
    onErased: () => eraser(false),
  };
  return (
    <main
      className={s.wrap}
      data-boseong={!!boseong}
      data-step={step}
      data-orbit={inOrbit}
      data-shared={shared}
    >
      <div className={s.top}>
        <Link href="/">
          <b>MOAKIT SCHOOL+　/　플로리스트</b>
        </Link>
        <span>
          {tour && !shared ? "봉선중학교 · 개인 연습" : project.schoolName}
          {practiceScenes && " · 개인 연습"} ·{" "}
          {team !== undefined && <b>{team + 1}모둠 · </b>}
          {nickname}
        </span>
        {(tour || scene) && step >= 2 && <PhotoReview plan={d} scene={scene} />}
        {(tour || boseong) && !editing && (
          <button
            type="button"
            className={s.orbitEntry}
            disabled={
              busy ||
              needsTeam ||
              (step === 0 &&
                taken === undefined &&
                explore >= 0 &&
                unavailable(explore))
            }
            onClick={startOrbit}
          >
            {step === 0 && shared && explore < 0 && taken === undefined
              ? "360° 꾸밀 구역 선택"
              : "360°로 꾸미기"}
          </button>
        )}
        {(tourEditor || surveyEditor) && (
          <div className={s.switchView} role="group" aria-label="꾸미기 화면">
            <button
              type="button"
              aria-pressed={inOrbit}
              disabled={busy}
              onClick={() => changeView("orbit")}
            >
              360° 꾸미기
            </button>
            <button
              type="button"
              aria-pressed={!inOrbit}
              disabled={busy}
              onClick={() => {
                startWide(false);
                changeView("photo");
              }}
            >
              사진 꾸미기
            </button>
          </div>
        )}
      </div>
      <div className={s.steps}>
        {[
          "공간 선택",
          "정원 꾸미기",
          practiceScenes ? "AI 색 분석" : "AI 색 분석·시안",
          "테라리움",
        ].map((v, i) => (
          <span key={v} data-on={step === i}>
            <small>0{i + 1}　</small>
            {v}
          </span>
        ))}
      </div>
      <div className={s.heading}>
        <h1>
          {(tour || sceneTour) && step === 0
            ? "우리 학교 어디에 자연을 더할까요?"
            : tourEditor || surveyEditor
              ? letters[d.place] + "　" + zones[d.place].name + " 꾸미기"
              : step === 2 && !result
                ? "AI로 내 정원의 색을 찾아요"
                : titles[step]}
        </h1>
        {((tourEditor && !inOrbit) ||
          (editing && sceneTour && (!boseong || !inOrbit))) &&
          !shared && (
            <select
              aria-label={sceneTour ? "꾸밀 구역 선택" : "꾸밀 공간 변경"}
              value={sceneTour ? d.place : ""}
              disabled={busy}
              onChange={(e) => switchPlace(Number(e.target.value))}
            >
              {!sceneTour && (
                <option value="" disabled>
                  다른 공간 선택
                </option>
              )}
              {(tour ? tourNames : zones.map((z) => z.name)).map((name, i) => (
                <option key={i} value={i} disabled={i === d.place}>
                  {letters[i]} · {name}
                </option>
              ))}
            </select>
          )}
      </div>
      {chooseTeam}
      {sceneTour && layout && step === 0 ? (
        <GardenTour
          layout={layout}
          zones={zones}
          at={sceneZone}
          cameraRef={cameraRef}
          initialAngle={initialAngle}
          plan={galleryPlan}
          busy={busy}
          taken={taken}
          members={!needsTeam && shared ? teamMembers : undefined}
          onPick={(i) => {
            visit(i);
            note("");
          }}
        >
          {needsTeam ? (
            <p>위에서 내 모둠을 고르면 이곳을 꾸밀 수 있어요.</p>
          ) : taken !== undefined && taken !== sceneZone ? (
            <button
              type="button"
              className={s.enter}
              disabled={busy}
              onClick={() => visit(taken)}
            >
              내 구역 {letters[taken]} 보기
            </button>
          ) : (
            <>
              {aim}
              <button
                type="button"
                className={s.enter}
                disabled={unavailable(sceneZone)}
                onClick={() => void proceed(sceneZone)}
              >
                {busy
                  ? "입장 중…"
                  : taken === sceneZone
                    ? "내 구역 이어서 꾸미기　→"
                    : occupant(sceneZone)
                      ? occupant(sceneZone)?.nickname +
                        " 담당 · 다른 구역을 골라요"
                      : "이 구역 꾸미기　→"}
              </button>
              <p className={s.micro}>
                {shared
                  ? "꾸미기를 시작하면 모둠과 구역이 정해져요."
                  : "개인 연습에서는 여섯 곳을 모두 꾸밀 수 있어요."}
              </p>
            </>
          )}
          {room.error && <p role="alert">{room.error}</p>}
          {error && <p role="alert">{error}</p>}
        </GardenTour>
      ) : layout && step === 0 && location ? (
        <section className={s.grid + " " + s.siteGrid}>
          <div>
            <SchoolMap
              layout={layout}
              active={shownSite}
              disabled={busy}
              onSelect={(site) => {
                if (busy) return;
                browse(site);
                note("");
                if (
                  taken === undefined &&
                  layout.assignments[selection] !== site
                )
                  visit(-1);
              }}
            />
            {layout.summary && <p className={s.micro}>{layout.summary}</p>}
          </div>
          <aside>
            <strong>{location.name}</strong>
            <SitePhotos
              key={shownSite}
              layout={layout}
              site={shownSite}
              zones={zones}
              selected={selection}
              onChoose={choose}
              disabled={unavailable}
            />
            <div
              className={s.choices}
              role="group"
              aria-label="이 장소의 정원 구역"
            >
              {zones.map(
                (z, i) =>
                  layout.assignments[i] === shownSite && (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={!needsTeam && selection === i}
                      disabled={unavailable(i)}
                      onClick={() => choose(i)}
                    >
                      {letters[i]} · {z.name}
                      {shared && !needsTeam && (
                        <small>
                          {taken === i
                            ? "내 구역"
                            : occupant(i)
                              ? occupant(i)?.nickname + " 담당"
                              : taken !== undefined
                                ? "빈 구역"
                                : "선택 가능"}
                        </small>
                      )}
                    </button>
                  ),
              )}
            </div>
            {needsTeam ? (
              <p>먼저 내 모둠을 골라요.</p>
            ) : taken !== undefined &&
              layout.assignments[taken] !== shownSite ? (
              <button
                type="button"
                className={s.enter}
                disabled={busy}
                onClick={() => browse(layout.assignments[taken])}
              >
                내 구역 {letters[taken]} 보기
              </button>
            ) : !layout.assignments.includes(shownSite) ? (
              <p>관찰하는 장소예요. 화단이 있는 다른 곳을 골라 보세요.</p>
            ) : (
              <>
                {aim}
                <button
                  type="button"
                  className={s.enter}
                  disabled={
                    unavailable(selection) ||
                    layout.assignments[selection] !== shownSite
                  }
                  onClick={() => void proceed()}
                >
                  {busy ? "입장 중…" : "이 구역 꾸미기"}
                </button>
                <p className={s.micro}>
                  꾸미기를 시작하면 모둠과 구역이 정해져요.
                </p>
              </>
            )}
            {room.error && <p role="alert">{room.error}</p>}
            {error && <p role="alert">{error}</p>}
          </aside>
        </section>
      ) : tour && step === 0 ? (
        <section>
          <CampusWalk
            place={explore}
            initialAngle={initialAngle}
            cameraRef={cameraRef}
            onPick={(i) => {
              if (!busy) {
                visit(i);
                note("");
              }
            }}
            members={shared && team !== undefined ? teamMembers : undefined}
          >
            {taken !== undefined && taken !== explore ? (
              <p className={s.guide}>
                내 구역은 {letters[taken]} {zones[taken].name}이에요.
              </p>
            ) : explore >= 0 ? (
              aim
            ) : (
              <p className={s.guide}>
                A~F 중 한 곳을 고르세요. 학교를 돌려 가며 꾸미면 AI가 정원의
                색을 분석해 줘요.
              </p>
            )}
            {room.error && <p role="alert">{room.error}</p>}
            {error && <p role="alert">{error}</p>}
            {enter}
            {taken === undefined && (
              <p className={s.micro}>
                {shared
                  ? "꾸미기를 시작하면 모둠과 담당 구역이 정해져요."
                  : "개인 연습에서는 여섯 곳을 자유롭게 둘러볼 수 있어요."}
              </p>
            )}
          </CampusWalk>
          <p className={s.sourceInfo}>
            학교 전경을 참고해 AI가 그린 여섯 공간은 실제 모습과 다를 수 있어요.
          </p>
        </section>
      ) : (
        <section className={s.grid}>
          <div>
            {(inOrbit && scene && !boseong) ||
            ((tourEditor || (surveyEditor && boseong)) && !inOrbit) ? (
              <PhotoSphere
                key={scene ? d.place + "-" + scene.image : d.place}
                place={d.place}
                scene={scene}
                initialAngle={initialAngle}
                cameraRef={cameraRef}
                edit={{ ...edit, tools: orbit }}
              />
            ) : inOrbit && survey && !boseong ? (
              <SurveyOrbit
                ref={orbit}
                {...edit}
                campus={survey}
                zones={zones}
                others={otherPlans}
                shared={shared}
                overview={wide}
                onZone={switchPlace}
              />
            ) : inOrbit ? (
              <OrbitEditor
                fieldStart={
                  (practiceScenes || (tour && !shared)) &&
                  openOrbit &&
                  query.get("spot") === "field"
                }
                ref={orbit}
                boseong={boseong}
                {...edit}
                others={otherPlans}
                shared={shared}
                overview={wide}
                onZone={switchPlace}
              />
            ) : (
              <div
                style={{
                  aspectRatio: tour
                    ? 1672 / 941
                    : zoom
                      ? (ratio * vw) / vh
                      : ratio,
                }}
                className={s.frame}
                data-edit={editing}
                data-tour={tour}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt={
                    tour
                      ? tourNames[d.place] + " AI 예상 공간"
                      : sceneTour
                        ? zones[d.place].name + " AI 예상 공간"
                        : "학교 전경"
                  }
                  draggable={false}
                  src={photo}
                  onLoad={(e) =>
                    resize(
                      e.currentTarget.naturalWidth /
                        e.currentTarget.naturalHeight,
                    )
                  }
                  onError={() => setMissing(true)}
                  style={
                    zoom
                      ? {
                          width: pct(1 / vw),
                          height: pct(1 / vh),
                          left: pct(-vx / vw),
                          top: pct(-vy / vh),
                        }
                      : {}
                  }
                />
                {result && !compare && step >= 2 && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className={s.ai}
                    src={result}
                    alt="AI가 그린 정원 예상도"
                  />
                )}
                {(tour || sceneTour) && (
                  <div className={s.sceneTag}>
                    {tour ? tourNames[d.place] : zones[d.place].name}　·　
                    {result && !compare && step >= 2
                      ? "AI 정원 시안"
                      : sceneTour && editing
                        ? "AI 예상 공간"
                        : "내 배치"}
                  </div>
                )}
                {editing && !tour && (
                  <svg
                    style={{
                      position: "absolute",
                      inset: 0,
                      width: "100%",
                      height: "100%",
                      pointerEvents: "none",
                    }}
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                  >
                    <path
                      fillRule="evenodd"
                      fill={sceneTour ? "#071e1d1f" : "#071e1db0"}
                      stroke="#fff"
                      strokeWidth="2"
                      strokeDasharray="6 4"
                      vectorEffect="non-scaling-stroke"
                      d={
                        "M-1 -1H101V101H-1Z M" +
                        zones[d.place].outline
                          ?.map((p) => {
                            const x = d.x + p.x * d.w,
                              y = d.y + p.y * d.h;
                            return [
                              zoom ? (x - vx) / vw : x,
                              zoom ? (y - vy) / vh : y,
                            ]
                              .map((n) => n * 100)
                              .join(" ");
                          })
                          .join(" L") +
                        "Z"
                      }
                    />
                  </svg>
                )}
                <div
                  className={tour ? s.bed : s.area}
                  data-zone={false}
                  style={
                    zoom
                      ? {
                          left: pct((d.x - vx) / vw),
                          top: pct((d.y - vy) / vh),
                          width: pct(d.w / vw),
                          height: pct(d.h / vh),
                        }
                      : {
                          left: pct(d.x),
                          top: pct(d.y),
                          width: pct(d.w),
                          height: pct(d.h),
                        }
                  }
                  onPointerDown={(e) => place(e, true)}
                  onPointerMove={(e) => place(e, false)}
                  onLostPointerCapture={(e) => {
                    if (drag.current?.id === e.pointerId) drag.current = null;
                  }}
                >
                  {(!result || compare || step < 2) &&
                    (tour ? (
                      <PlantedItems grounded items={d.items} active={-1} />
                    ) : scene ? (
                      <BedItems
                        items={d.items}
                        zone={scene.zone}
                        active={editing ? active : -1}
                      />
                    ) : (
                      d.items.map((item, i) => (
                        <span
                          key={i}
                          data-idx={i}
                          data-selected={editing && i === active}
                          style={{
                            zIndex: isGravel(item.kind) ? 0 : 1,
                            transform:
                              "translate(-50%, -50%) rotate(" +
                              (item.rotation ?? 0) +
                              "deg)",
                            left: pct(item.x),
                            top: pct(item.y),
                            width: pct(item.size),
                            height: pct(item.size),
                            backgroundImage: "url(" + asset(item.kind) + ")",
                          }}
                        />
                      ))
                    ))}
                </div>
                {editing && !tour && chosen && !isGravel(chosen.kind) && (
                  <PlantSizeControls
                    rooted={sceneTour}
                    x={
                      (d.x + chosen.x * d.w - (zoom ? vx : 0)) / (zoom ? vw : 1)
                    }
                    y={
                      (d.y + chosen.y * d.h - (zoom ? vy : 0)) / (zoom ? vh : 1)
                    }
                    item={chosen}
                    onSize={edit.onSize}
                  />
                )}
                {step === 0 &&
                  zones.map((z, i) => (
                    <button
                      key={i}
                      type="button"
                      className={s.zone}
                      style={{ ...rect(z), clipPath: clipZone(z) }}
                      aria-label={letters[i] + " " + z.name}
                      aria-pressed={!needsTeam && selection === i}
                      disabled={unavailable(i)}
                      onClick={() => choose(i)}
                    >
                      {letters[i]}
                    </button>
                  ))}
              </div>
            )}
            {shared &&
              step === 1 &&
              team !== undefined &&
              (tour || boseong || survey) && (
                <div className={s.shareBed}>
                  <button
                    type="button"
                    disabled={
                      busy ||
                      !d.items.length ||
                      taken !== d.place ||
                      savedBed === d
                    }
                    onClick={() => void shareBed()}
                  >
                    {savedBed === d
                      ? "모둠에 저장했어요"
                      : "내 화단 모둠에 저장"}
                  </button>
                  <span role="status">
                    {room.error ||
                      "내 화단과 같은 모둠 친구들이 저장한 화단을 영상에 담아요."}
                  </span>
                </div>
              )}
            {step >= 1 &&
              (tour || boseong || survey) &&
              (!shared || team !== undefined) && (
                <GardenFilm
                  school={tour ? "봉선중학교" : project.schoolName}
                  team={shared ? team : undefined}
                  plans={filmPlans}
                  zones={zones}
                  rig={boseong}
                  campus={tour || boseong ? undefined : survey}
                />
              )}
            {interactive && error && <p role="alert">{error}</p>}
            {editing && chosen && !isGravel(chosen.kind) && (
              <div
                className={s.adjust}
                role="group"
                aria-label="선택한 재료 조절"
              >
                {recoverable}
                <label className={s.sizeNumber}>
                  크기
                  <input
                    key={active + ":" + chosen.size}
                    aria-label={palette[chosen.kind][0] + " 크기"}
                    type="number"
                    inputMode="numeric"
                    min="10"
                    max={sizeLimit(chosen.kind, sceneTour)}
                    step="1"
                    defaultValue={Math.round(chosen.size * 100)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape")
                        e.currentTarget.value = String(
                          Math.round(chosen.size * 100),
                        );
                      if (e.key === "Enter" || e.key === "Escape")
                        e.currentTarget.blur();
                    }}
                    onBlur={(e) => {
                      const field = e.currentTarget;
                      const value = field.valueAsNumber;
                      const current = Math.round(chosen.size * 100);
                      field.value = String(current);
                      if (!Number.isFinite(value)) return;
                      const next = Math.min(
                        sizeLimit(chosen.kind, sceneTour),
                        Math.max(10, Math.round(value)),
                      );
                      if (next !== current) edit.onSize(next / 100);
                    }}
                  />
                </label>
                <label>
                  회전 <output>{chosen.rotation ?? 0}°</output>
                  <input
                    aria-label={palette[chosen.kind][0] + " 회전"}
                    type="range"
                    min="0"
                    max="360"
                    step="1"
                    value={chosen.rotation ?? 0}
                    aria-valuetext={(chosen.rotation ?? 0) + "도"}
                    onChange={(e) =>
                      adjust({ rotation: Number(e.target.value) })
                    }
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    adjust({
                      rotation: 0,
                      size: tour ? defaultSize(chosen.kind) : chosen.size,
                    })
                  }
                >
                  {tour ? "원래대로" : "회전 초기화"}
                </button>
              </div>
            )}
            {layout &&
              editing &&
              layout.sites[activeSite] &&
              (!sceneTour || layout.sites[activeSite].photos.length > 1) && (
                <details className={s.references}>
                  <summary>
                    {layout.sites[activeSite].name} 사진{" "}
                    {layout.sites[activeSite].photos.length}장 다시 보기
                  </summary>
                  <SitePhotos
                    key={activeSite}
                    layout={layout}
                    site={activeSite}
                    zones={zones}
                    selected={d.place}
                  />
                </details>
              )}
            {step === 2 && <GardenColors plan={d} tour={tour} />}
            {!editing && step !== 2 && (step !== 0 || selection >= 0) && (
              <p>
                {tour ? "봉선중학교" : project.schoolName}
                　/　{zones[step === 0 ? selection : d.place].name}　·　
                {moods[d.mood]}
              </p>
            )}
            {missing && !tourEditor && (
              <p role="alert">
                사진을 불러오지 못했어요. 선생님께 사진 등록을 요청하세요.
              </p>
            )}
            {step === 0 && (
              <p>
                {!zones.some((z) => z.outline)
                  ? "구역이 지정되지 않은 이전 수업이에요. 선생님께 새 수업 코드를 요청하세요."
                  : shared
                    ? "꾸미기를 시작하면 모둠과 담당 구역이 정해져요."
                    : "연습 모드 · A~F 중 한 곳을 골라요. AI 생성은 학교 사진을 등록한 공유 수업에서만 가능해요."}
              </p>
            )}
            {interactive && !chosen && recoverable}
            {editing && !tour && !boseong && !inOrbit && (
              <div className={s.placeHint}>
                {!chosen && recoverable}
                <p>
                  {painting
                    ? erase
                      ? "지울 자갈길을 누르면 한 번에 그린 길이 지워져요."
                      : "손가락으로 바닥을 쓸어 자갈길을 그려 보세요."
                    : "점선 안쪽을 눌러 재료를 놓고 끌어서 옮기세요."}
                </p>
              </div>
            )}
          </div>
          <aside>
            {step === 0 && (
              <>
                <strong>한 장의 학교 사진, 여섯 정원</strong>
                {room.error && <p role="alert">{room.error}</p>}
                <div className={s.choices}>
                  {zones.map((z, i) => (
                    <button
                      type="button"
                      key={i}
                      aria-pressed={!needsTeam && selection === i}
                      disabled={unavailable(i)}
                      onClick={() => choose(i)}
                    >
                      {letters[i]} · {z.name}{" "}
                      {shared && !needsTeam && (
                        <small>
                          {taken === i
                            ? "내 구역"
                            : occupant(i)
                              ? "담당 " + occupant(i)?.nickname
                              : taken !== undefined
                                ? "빈 구역"
                                : "선택 가능"}
                        </small>
                      )}
                    </button>
                  ))}
                </div>
                {aim}
              </>
            )}
            {editing && (
              <>
                <div className={s.paletteTitle}>
                  <strong>정원 재료</strong>
                  <span>배치 {elementCount(d.items)}개</span>
                </div>
                <div
                  className={s.categories}
                  role="group"
                  aria-label="재료 종류"
                >
                  {sections.map(({ name, kinds }, i) => (
                    <button
                      type="button"
                      key={name}
                      aria-pressed={category === i}
                      onClick={() => {
                        categoryTo(i);
                        tool(kinds[0]);
                      }}
                    >
                      {name}
                    </button>
                  ))}
                </div>
                <div className={s.choices}>
                  {sections[category].kinds.map((i) => (
                    <button
                      key={i}
                      type="button"
                      className={interactive ? s.dragChoice : undefined}
                      onPointerDown={(e) => pickFromPalette(e, i)}
                      onPointerMove={dragFromPalette}
                      onPointerUp={(e) => finishFromPalette(e, i)}
                      onLostPointerCapture={(e) => finishFromPalette(e, i)}
                      onPointerCancel={(e) => finishFromPalette(e, i)}
                      aria-pressed={kind === i}
                      onClick={(e) => {
                        if (e.detail > 0 && skipClick.current) {
                          skipClick.current = false;
                          return;
                        }
                        tool(i);
                      }}
                    >
                      <i
                        style={{
                          backgroundImage:
                            "url(" + (tour ? groundAsset(i) : asset(i)) + ")",
                        }}
                      />
                      {palette[i][0]}
                    </button>
                  ))}
                </div>
                {interactive && (
                  <div
                    hidden
                    ref={ghost}
                    aria-hidden="true"
                    className={s.ghost}
                  />
                )}
                {painting && (
                  <div className={s.brush}>
                    <label>
                      자갈길 너비
                      <input
                        type="range"
                        min="10"
                        max="32"
                        value={Math.round(width * 100)}
                        onChange={(e) => {
                          setWidth(Number(e.target.value) / 100);
                          eraser(false);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      aria-pressed={erase}
                      disabled={!d.items.some((t) => isGravel(t.kind))}
                      onClick={() => {
                        setRotateOnly(false);
                        eraser(!erase);
                      }}
                    >
                      {erase ? "다시 그리기" : "자갈길 지우기"}
                    </button>
                  </div>
                )}
                <div className={s.editActions}>
                  {!painting && (
                    <button
                      disabled={!chosen}
                      onClick={() => {
                        update({
                          items: d.items.filter((_, i) => i !== active),
                        });
                        select(-1);
                      }}
                    >
                      선택 삭제
                    </button>
                  )}
                  <button
                    disabled={!d.items.length}
                    onClick={() => {
                      update({
                        items: removeItem(d.items, d.items.length - 1),
                      });
                      eraser(false);
                      select(-1);
                    }}
                  >
                    마지막 배치 취소
                  </button>
                </div>
                <div className={s.aiHint}>
                  <strong>다음 단계 · AI 색 분석</strong>
                  <p>
                    내가 놓은 재료에서 대표 색을 찾아요.{" "}
                    {canAI
                      ? "AI로 정원의 빛과 그림자를 자연스럽게 맞춰 봐요."
                      : "수업 코드로 AI 시안도 만들 수 있어요."}
                  </p>
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <strong>
                  {result
                    ? compare
                      ? "내 배치"
                      : "AI가 그린 정원"
                    : practiceScenes
                      ? "내 정원의 색과 재료"
                      : "AI로 완성 모습 그리기"}
                </strong>
                <p className={s.materials}>
                  {Array.from(
                    new Set(d.items.map((i) => palette[i.kind][0])),
                  ).join(" · ")}
                </p>
                {canAI || tour ? (
                  <form
                    className={s.generate}
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!busy && count < 2) void renderAI();
                    }}
                  >
                    {!canAI && (
                      <label>
                        봉선중학교 수업 코드
                        <input
                          type="text"
                          placeholder="수업 코드 입력"
                          autoCapitalize="characters"
                          maxLength={10}
                          value={aiCode}
                          disabled={busy}
                          onChange={(e) => {
                            typeCode(normalizeClassCode(e.target.value));
                            note("");
                          }}
                        />
                      </label>
                    )}
                    <p>
                      {!canAI
                        ? "개인 연습에서도 코드가 있으면 지금 배치로 시안을 만들 수 있어요. 수업의 AI 횟수가 차감돼요."
                        : "내가 놓은 재료의 위치와 모양을 유지하고 AI가 빛과 그림자를 맞춰요."}
                    </p>
                    <button
                      className={s.generateBtn}
                      type="submit"
                      disabled={busy || count >= 2}
                    >
                      {busy
                        ? "AI가 정원을 그리고 있어요…"
                        : count >= 2
                          ? "생성 횟수를 모두 썼어요"
                          : "AI 시안 만들기 · " + (2 - count) + "회 남음"}
                    </button>
                    <p className={s.micro}>
                      {tour
                        ? "공간과 재료 배치가 이미지 생성 서비스로 전송돼요."
                        : "선택한 구역과 주변 사진, 배치가 이미지 생성 서비스로 전송돼요. 사람이 없는 사진을 사용하세요."}
                    </p>
                  </form>
                ) : (
                  <p>
                    {practiceScenes
                      ? "개인 연습에서는 색을 분석하고 유리병을 설계해요. AI 정원 시안은 선생님이 연 수업에서 만들 수 있어요."
                      : "사진을 등록한 수업에서 이미지 생성도 할 수 있어요."}
                  </p>
                )}
                {result && (
                  <div
                    className={s.compare}
                    role="group"
                    aria-label="배치와 AI 시안 비교"
                  >
                    <button
                      type="button"
                      aria-pressed={compare}
                      onClick={() => toggle(true)}
                    >
                      내 배치
                    </button>
                    <button
                      type="button"
                      aria-pressed={!compare}
                      onClick={() => toggle(false)}
                    >
                      AI 시안
                    </button>
                  </div>
                )}
                <p className={s.prompt}>
                  {result
                    ? "내 배치와 비교해 볼까요? 나무 위치와 길의 너비를 살펴보세요."
                    : "대표 색을 3색에서 5색으로 바꿔 보세요. 어떤 색을 유리병에 담고 싶나요?"}
                </p>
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
            {!interactive && error && <p role="alert">{error}</p>}
            {shared && step >= 2 && team !== undefined && (
              <a className={s.compareTeams} href="#team-gardens">
                {team + 1}모둠 정원과 다른 모둠 비교하기　↓
              </a>
            )}
            <div className={s.actions}>
              {step > 0 && (
                <button
                  disabled={busy}
                  onClick={() => {
                    toggle(false);
                    go(step - 1);
                    window.scrollTo({ top: 0, behavior: "instant" });
                  }}
                >
                  이전
                </button>
              )}
              <button
                className={s.primary}
                disabled={
                  busy ||
                  (missing && !tourEditor) ||
                  (editing && !d.items.length) ||
                  (step === 0 && unavailable(selection))
                }
                onClick={() => void proceed()}
              >
                {
                  [
                    "이 구역 꾸미기",
                    canAI ? "AI 분석·시안으로" : "AI로 색 분석하기",
                    "유리병에 담기",
                    "색모래 쌓기",
                  ][step]
                }
              </button>
            </div>
            {tourEditor && (shared || !inOrbit) && otherBeds.length > 0 && (
              <div className={s.overview}>
                <GardenOrbit
                  label={
                    shared ? "우리 모둠 정원 둘러보기" : "학교 전체 정원 보기"
                  }
                  options={() => [{ name: "내 설계", plan: d }, ...otherBeds]}
                />
              </div>
            )}
          </aside>
        </section>
      )}
      {step >= 2 && shared && team !== undefined && (
        <div className={s.gallery} id="team-gardens">
          {room.error && <p role="alert">{room.error}</p>}
          <TeamGardens
            seats={room.seats}
            layout={layout}
            team={team}
            place={d.place}
            names={tour ? undefined : zones.map((z) => z.name)}
            photo={tour ? undefined : photo}
          />
        </div>
      )}
    </main>
  );
}
