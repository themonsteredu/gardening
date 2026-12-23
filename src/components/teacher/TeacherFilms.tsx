"use client";

import { useMemo, useState } from "react";
import type { SchoolProject } from "@/domain/models";
import type { Seat } from "@/lib/florist";
import { filmReview, reviewTeams } from "@/lib/team-review";
import { classFilmScene } from "@/lib/class-film-scene";
import { GardenFilm } from "../student/GardenFilm";
import s from "./TeacherFilms.module.css";

type Props = {
  project: SchoolProject;
  teacherKey?: string;
  seats: Seat[];
  error: string;
  reload: () => void;
  team: number;
  select: (team: number) => void;
};

export function TeacherFilms({ project, teacherKey, seats, error, reload, team, select }: Props) {
  const review = useMemo(() => reviewTeams(seats), [seats]);
  const scene = useMemo(() => classFilmScene(project), [project]);
  const [verified, confirm] = useState<string>();
  const group = review.groups[team];
  const participating = review.groups.filter(g => g.members.length > 0);
  const film = useMemo(() => filmReview(group), [group]);
  const canCheck = !!teacherKey && !error && film.seats.length > 0;
  const confirmed = canCheck && verified === film.revision;
  const changed = verified !== undefined && verified !== film.revision;
  const included = group.plans.map(plan => "ABCDEF"[plan.place]).join("·");
  const pending = group.members.filter(m => !film.seats.includes(m))
    .map(m => "ABCDEF"[m.zone]).join("·");

  async function prepare(signal: AbortSignal) {
    if (!confirmed) throw Error("이 모둠에서 영상에 담을 구역을 확인해 주세요.");
    const response = await fetch("/api/school-classes/" + encodeURIComponent(project.classCode) + "/film", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ teacherKey, projectId: project.id, team, confirmed }),
      cache: "no-store",
      signal,
    });
    const data = await response.json();
    if (signal.aborted) throw signal.reason;
    if (!response.ok) {
      confirm(undefined);
      reload();
      throw Error(data.error || "제출 현황을 새로고침해 주세요.");
    }
    const fresh = reviewTeams(data.seats).groups[team];
    if (!fresh.plans.length || filmReview(fresh).revision !== film.revision) {
      confirm(undefined);
      reload();
      throw Error("제출된 배치가 바뀌었어요. 새 배치를 확인하고 영상을 만들어 주세요.");
    }
    return fresh.plans;
  }

  return (
    <section className={s.panel} aria-label="교사용 모둠 영상">
      <div className={s.head}>
        <div>
          <h2>모둠별 배치 확인</h2>
          <p aria-live="polite">
            {review.total
              ? participating.length + "개 모둠 참여 · " + review.total + "개 구역 중 " + review.submitted + "개 제출"
              : "학생이 구역을 선택하면 여기에 표시돼요."}
          </p>
        </div>
        <button type="button" onClick={reload}>현황 새로고침</button>
      </div>
      <div className={s.teams} role="group" aria-label="영상으로 만들 모둠 선택">
        {review.groups.map(({ team: index, members, plans, ready }) => (
          <button
            key={index}
            type="button"
            aria-pressed={index === team}
            disabled={!members.length}
            onClick={() => {
              if (team !== index) confirm(undefined);
              select(index);
            }}
            className={s.team}
          >
            <span className={s.title}>
              <strong>{index + 1}모둠</strong>
              <span>{members.length ? plans.length + " / " + members.length + "곳" : "미참여"}</span>
            </span>
            {members.map(({ zone, nickname }) => {
              const done = plans.some(p => p.place === zone);
              return (
                <span key={zone} className={s.member} data-done={done}>
                  <b>{"ABCDEF"[zone]}</b>
                  <span>{nickname}</span>
                  <small>{done ? "제출" : "배치 중"}</small>
                </span>
              );
            })}
            {members.length > 0 && (
              <span className={s.state} data-ready={ready}>
                {ready ? "✓ 배치 완료" : (members.length - plans.length) + "개 구역 미제출"}
              </span>
            )}
          </button>
        ))}
      </div>
      {error && <p role="alert" className={s.note}>{error}</p>}
      {scene && teacherKey ? (
        <>
          {film.seats.length > 0 ? (
            <>
              <label className={s.check}>
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={!canCheck}
                  onChange={e => confirm(e.target.checked ? film.revision : undefined)}
                />
                {team + 1}모둠에서 제출한 {included} 구역을 확인했어요
              </label>
              {pending && <p className={s.hint}>미제출한 {pending} 구역은 빼고 지금 영상을 만들 수 있어요.</p>}
              {changed && <p role="status" className={s.note}>이 모둠의 제출 내용이 바뀌었어요. 다시 확인해 주세요.</p>}
            </>
          ) : (
            <p className={s.hint}>{team + 1}모둠에서 한 구역 이상 제출하면 영상을 만들 수 있어요.</p>
          )}
          {group.members.length > 0 && (
            <GardenFilm
              {...scene}
              team={team}
              label={(team + 1) + "모둠 영상 만들기"}
              plans={group.plans}
              disabled={!confirmed}
              prepare={prepare}
            />
          )}
        </>
      ) : (
        <p className={s.hint}>
          {!teacherKey ? "수업을 연 선생님의 브라우저에서 모둠 영상을 만들 수 있어요." : "이 수업은 영상에 사용할 학교 전경이 없어요."}
        </p>
      )}
    </section>
  );
}
