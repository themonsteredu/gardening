"use client";

import { useRef, useState } from "react";
import type { SchoolLayout } from "@/lib/school-layout";
import { isGardenScene } from "@/lib/scene-packs";
import { SchoolMap } from "@/components/SchoolMap";
import {
  isGroundPlan,
  itemScale,
  sceneUrl,
  tourNames,
  tourZones,
} from "@/lib/campus-tour";
import { moods, palette, quota, type Plan, type Seat } from "@/lib/florist";
import { PlantedItems } from "./CampusWalk";
import { BedItems, PhotoReview, PhotoSphere } from "./PhotoSphere";
import { GardenOrbit } from "./GardenOrbit";
import s from "./TeamGardens.module.css";

const letters = "ABCDEF";
const allGroups = Array.from({ length: quota }, (_, i) => i);
const groupName = (i: number) => `${i + 1}모둠`;
const pct = (n: number) => n * 100 + "%";
const hasGarden = (member?: Seat) => Boolean(member?.plan?.items.length);

function Layer({ plan, custom, rooted }: { plan: Plan; custom: boolean; rooted?: boolean }) {
  const grounded = !custom && isGroundPlan(plan);
  const z = custom || grounded ? plan : tourZones[plan.place];
  // The photo editor uses the item's exact size. Undo the perspective factor
  // that PlantedItems applies to local coordinates in the older tour scenes.
  const items = custom
    ? plan.items.map((item) => ({
        ...item,
        size: item.size / itemScale({ ...item, size: 1 }),
      }))
    : plan.items;
  return (
    <div
      className={s.layer}
      data-custom={custom}
      style={{
        left: pct(z.x),
        top: pct(z.y),
        width: pct(z.w),
        height: pct(z.h),
      }}
    >
      {rooted ? <BedItems items={plan.items} zone={plan} active={-1} /> : <PlantedItems items={items} grounded={grounded} />}
    </div>
  );
}

// Both sides of a comparison use the same crop, including the empty side.
function frame(plan?: Plan) {
  if (!plan) return;
  const zoom = Math.min(0.88 / Math.max(plan.w, plan.h), 8);
  if (zoom <= 1) return;
  const offset = (center: number) =>
    pct(Math.max(1 - zoom, Math.min(0, 0.5 - center * zoom)));
  return {
    transform: `translate(${offset(plan.x + plan.w / 2)}, ${offset(plan.y + plan.h / 2)}) scale(${zoom})`,
  };
}

function question(left: Plan, right: Plan) {
  if (left.mood !== right.mood)
    return "두 모둠이 생각한 정원의 쓰임은 어떻게 다른가요? 그 차이가 어디에서 보이나요?";
  const kinds = new Set(right.items.map((item) => item.kind));
  const shared = left.items.find((item) => kinds.has(item.kind));
  if (shared)
    return `두 정원에서 ‘${palette[shared.kind][0]}’ 위치를 찾아보세요. 놓인 자리에 따라 풍경이 어떻게 달라지나요?`;
  return [
    "각 정원에서 친구와 앉고 싶은 자리를 골라 보세요. 왜 그곳이 좋을까요?",
    "어디에 서면 꽃을 가까이 볼 수 있을까요? 두 정원에서 한 곳씩 찾아보세요.",
    "친구와 나란히 걷는다고 생각해 보세요. 각 정원에서 어느 길로 가고 싶나요?",
  ][left.mood];
}

export function TeamGardens({
  seats,
  team,
  place,
  names,
  photo,
  layout,
  teacherChoice,
  demo = false,
}: {
  seats: Seat[];
  team?: number;
  place?: number;
  names?: readonly string[];
  photo?: string;
  layout?: SchoolLayout;
  teacherChoice?: { team: number; select: (team: number) => void };
  demo?: boolean;
}) {
  const [chosen, choose] = useState<number>();
  const [other, compare] = useState<number>();
  const [picked, pick] = useState<number>();
  const overview = useRef<HTMLDialogElement>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const custom = Boolean(layout || (names && photo));
  const locations = tourNames.map((name, i) =>
    custom ? names?.[i] || letters[i] : name,
  );
  const members = allGroups.map((g) =>
    locations.map((_, i) => seats.find((v) => v.seat === g && v.zone === i)),
  );
  const groups = demo
    ? allGroups.filter((g) => members[g].some(Boolean))
    : allGroups;
  const first =
    teacherChoice?.team ?? chosen ?? team ?? groups.find((g) => members[g].some(Boolean)) ?? 0;
  const row = members[first];
  const plans = row.flatMap((v) =>
    v?.plan?.items.length ? [{ name: v.nickname, plan: v.plan }] : [],
  );
  const active =
    picked ??
    (place !== undefined && locations[place] ? place : undefined) ??
    row.find(
      (v) =>
        hasGarden(v) &&
        seats.some(
          (w) => w.zone === v?.zone && w.seat !== first && hasGarden(w),
        ),
    )?.zone ??
    plans[0]?.plan.place ??
    row.find(Boolean)?.zone ??
    0;
  const activeSite = layout?.assignments[active] ?? 0;
  const site = layout?.sites[activeSite];
  const customPhoto = layout
    ? layout.views[site?.photos[0] ?? -1]?.image
    : photo;
  const [browse, visit] = useState<number>();
  const shown = browse ?? activeSite;
  const overviewSite = layout?.sites[shown];
  const overviewPhoto = layout
    ? layout.views[overviewSite?.photos[0] ?? -1]?.image
    : photo;
  const overviewPlans = layout
    ? plans.filter(({ plan }) => layout.assignments[plan.place] === shown)
    : plans;
  const overviewPlan = overviewPlans[0]?.plan;
  const others = groups.filter((g) => g !== first);
  const second =
    other !== undefined && other !== first
      ? other
      : (others.find((g) => hasGarden(members[g][active])) ??
        others.find((g) => members[g][active]) ??
        others[0]);
  const left = row[active]?.plan;
  const right = members[second][active]?.plan;
  const crop = custom ? frame(left ?? right) : undefined;

  return (
    <section className={s.panel} aria-label="모둠 정원">
      <div className={s.bar}>
        <label>
          기준 모둠
          <select
            aria-label="기준 모둠"
            value={first}
            onChange={(e) => {
              const g = Number(e.target.value);
              if (g === second) compare(first);
              if (teacherChoice) teacherChoice.select(g);
              else choose(g);
              pick(active);
            }}
          >
            {groups.map((g) => (
              <option key={g} value={g}>
                {groupName(g)}
                {g === team ? " (우리)" : ""}
              </option>
            ))}
          </select>
        </label>
        <span className={s.count} aria-live="polite">
          {demo
            ? `예시 모둠 ${groups.length}개 · 공간 ${locations.length}곳`
            : row.some(Boolean)
              ? `담당 구역 ${row.filter(Boolean).length}곳 중 ${plans.length}곳 제출`
              : "아직 맡은 구역이 없어요"}
        </span>
        {custom ? (
          <button
            className={s.open}
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              visit(undefined);
              setOverviewOpen(true);
              overview.current?.showModal();
            }}
          >
            {groupName(first)} 학교 전체 보기
          </button>
        ) : (
          <GardenOrbit
            label={groupName(first) + " 학교 360° 보기"}
            options={() => plans}
          />
        )}
      </div>
      <div className={s.zones} role="group" aria-label="비교할 공간 선택">
        {locations.map((name, i) => {
          const member = row[i];
          return (
            <button
              type="button"
              key={i}
              aria-pressed={i === active}
              onClick={() => pick(i)}
            >
              <span>
                <b>{letters[i]}</b>
                {name}
              </span>
              <small data-planted={hasGarden(member)}>
                {member
                  ? member.nickname +
                    (demo ? "" : hasGarden(member) ? " · 제출" : " · 꾸미는 중")
                  : "담당자 없음"}
              </small>
            </button>
          );
        })}
      </div>
      <div className={s.bar}>
        <strong>
          같은 공간, 다른 정원{" "}
          <span>
            {site && site.name !== locations[active] && site.name + " · "}
            {letters[active]} {locations[active]}
          </span>
        </strong>
        <label>
          비교할 모둠
          <select
            aria-label="비교할 모둠"
            value={second}
            onChange={(e) => {
              compare(Number(e.target.value));
              pick(active);
            }}
          >
            {others.map((g) => (
              <option key={g} value={g}>
                {groupName(g)} ·{" "}
                {demo
                  ? members[g][active]?.nickname
                  : hasGarden(members[g][active])
                    ? "제출"
                    : members[g][active]
                      ? "꾸미는 중"
                      : "빈자리"}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className={s.pair}>
        {[first, second].map((g) => {
          const member = members[g][active];
          const planted = hasGarden(member);
          const status = member
            ? "정원을 꾸미고 있어요"
            : "아직 담당자가 없어요";
          return (
            <figure key={g}>
              <div className={s.photo} data-empty={!planted}>
                <div style={crop}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    alt={
                      groupName(g) +
                      " " +
                      locations[active] +
                      (custom && !isGardenScene(customPhoto)
                        ? " 학교 사진"
                        : " AI 예상 공간")
                    }
                    src={custom ? customPhoto : sceneUrl(active)}
                    draggable={false}
                  />
                  {member?.plan && <Layer plan={member.plan} custom={custom} rooted={isGardenScene(customPhoto)} />}
                </div>
                {!planted && <span>{status}</span>}
              </div>
              <figcaption>
                <div>
                  <b>
                    {groupName(g)}
                    {member && " · " + member.nickname}
                  </b>
                  {planted && member?.plan && (
                    <span>{moods[member.plan.mood]}</span>
                  )}
                </div>
                {member?.plan && (!custom ? (
                  <PhotoReview plan={member.plan} />
                ) : customPhoto && isGardenScene(customPhoto) ? (
                  <PhotoReview
                    plan={member.plan}
                    scene={{
                      image: customPhoto,
                      zone: { ...member.plan, name: locations[active] },
                    }}
                  />
                ) : null)}
              </figcaption>
            </figure>
          );
        })}
      </div>
      <p className={s.question}>
        {left?.items.length && right?.items.length
          ? question(left, right)
          : "공간을 누르면 두 모둠의 같은 장소를 나란히 볼 수 있어요. 먼저 어떤 풍경을 만들고 싶은지 이야기해 보세요."}
      </p>
      {custom && (
        <dialog
          ref={overview}
          onClose={() => setOverviewOpen(false)}
          className={s.overview}
          data-layout={!!layout}
          aria-label={groupName(first) + " 학교 전체 보기"}
        >
          <div className={s.bar}>
            <strong>
              {groupName(first)} 학교 정원 · {plans.length} / {locations.length}
              곳
            </strong>
            <button type="button" onClick={() => overview.current?.close()}>
              닫기
            </button>
          </div>
          <div className={layout ? s.mapped : undefined}>
            {layout && (
              <SchoolMap layout={layout} active={shown} onSelect={visit} />
            )}
            <div>
              {overviewSite && <strong>{overviewSite.name}</strong>}
              {overviewOpen && overviewPhoto && isGardenScene(overviewPhoto) &&
              overviewPlans.length <= 1 ? (
                <PhotoSphere
                  key={overviewPhoto}
                  place={overviewPlan?.place ?? layout?.assignments.indexOf(shown) ?? active}
                  plan={overviewPlan}
                  scene={{
                    image: overviewPhoto,
                    zone: {
                      ...(overviewPlan ?? { x: 0, y: 0, w: 1, h: 1 }),
                      name: overviewSite?.name ?? locations[active],
                    },
                  }}
                />
              ) : (
                <div className={s.photo}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={overviewPhoto}
                    alt={
                      overviewSite
                        ? overviewSite.name + " 모둠 정원"
                        : "모둠의 정원을 합친 학교 전경"
                    }
                  />
                  {overviewPlans.map(({ plan }) => (
                    <Layer key={plan.place} custom plan={plan} rooted={isGardenScene(overviewPhoto)} />
                  ))}
                </div>
              )}
              {layout && (
                <div className={s.siteRoster}>
                  {layout.assignments.map(
                    (id, i) =>
                      id === shown && (
                        <button
                          type="button"
                          key={i}
                          onClick={() => {
                            pick(i);
                            overview.current?.close();
                          }}
                        >
                          <span>
                            {letters[i]} · {locations[i]}
                            <small>
                              {row[i]
                                ? row[i]?.nickname +
                                  (hasGarden(row[i])
                                    ? " · 제출"
                                    : " · 꾸미는 중")
                                : "담당자 없음"}
                            </small>
                          </span>
                          비교 →
                        </button>
                      ),
                  )}
                </div>
              )}
            </div>
          </div>
        </dialog>
      )}
    </section>
  );
}
