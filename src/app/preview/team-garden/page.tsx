"use client";
import Image from "next/image";
import { useState, useRef } from "react";
import Link from "next/link";
import type { Plan } from "@/lib/florist";
import "./tryout.css";
import { GardenFilm } from "@/components/student/GardenFilm";
import { UserPhotos } from "./UserPhotos";
import { OrbitEditor, type OrbitTools } from "@/components/student/OrbitEditor";
import { makeBoseongDraft } from "@/lib/scene-packs";
import { boseongOrbit } from "@/lib/boseong-orbit";
import { groundAsset, groundFrame, tourZones } from "@/lib/campus-tour";
import { palette } from "@/lib/florist";
const draft = makeBoseongDraft()!;
const rig = boseongOrbit(draft.zones, draft.campus.layout!.assignments);
const schools = ["보성초등학교", "봉선중학교", "우리 학교 사진"];
function empty(place: number, isBos: boolean): Plan {
  const { x, y, w, h } = isBos ? draft.zones[place] : groundFrame;
  return { x, y, w, h, place, mood: 0, items: [] };
}
function garden(bos: boolean, example: boolean) {
  const plans = Array.from({ length: 6 }, (_, i) => empty(i, bos));
  if (!example) return plans;
  const beds: [number, [number, number, number, number][]][] = bos
    ? [
        [
          0,
          [
            [1, 0.32, 0.37, 0.75],
            [8, 0.66, 0.31, 0.59],
            [10, 0.13, 0.48, 0.4],
          ],
        ],
        [
          3,
          [
            [8, 0.25, 0.44, 0.46],
            [1, 0.52, 0.48, 0.57],
            [0, 0.79, 0.56, 0.4],
          ],
        ],
      ]
    : [
        [
          0,
          [
            [8, 0.27, 0.66, 0.41],
            [1, 0.63, 0.51, 0.44],
            [10, 0.8, 0.47, 0.32],
          ],
        ],
        [
          1,
          [
            [10, 0.33, 0.62, 0.38],
            [0, 0.7, 0.58, 0.38],
            [8, 0.55, 0.51, 0.343],
          ],
        ],
      ];
  for (const [place, trees] of beds) {
    const add = (kind: number, x: number, y: number, size: number) =>
      plans[place].items.push({ kind, x, y, size });
    for (const t of trees) add(...t);
    for (let k = 0; k < 10; k++) {
      const u = 0.14 + 0.076 * k;
      add(
        2,
        u,
        (bos ? 0.63 : 0.78 - u * 0.18) + 0.04 * Math.sin(k * 1.5),
        bos ? (place === 0 ? 0.217 : 0.17) : 0.14,
      );
      add(
        4,
        u,
        (bos ? 0.785 : 0.885 - u * 0.18) + 0.034 * Math.cos(k * 1.4),
        bos ? (place === 0 ? 0.145 : 0.12) : 0.13,
      );
    }
  }
  return plans;
}
function Campus({
  site,
  plans,
  team,
  save,
}: {
  site: number;
  plans: Plan[];
  team: number;
  save: (plans: Plan[]) => void;
}) {
  const editor = useRef<OrbitTools>(null);
  const [place, choose] = useState(0);
  const [active, select] = useState(-1);
  const [kind, material] = useState(0);
  const [free, rotate] = useState(false);
  const [message, tell] = useState("");
  const plan = plans[place];
  function edit(p: Plan, index: number) {
    save(plans.map((item) => (item.place === p.place ? p : item)));
    choose(p.place);
    select(index);
    tell("");
  }
  return (
    <>
      <OrbitEditor
        fieldStart
        boseong={site ? undefined : rig}
        ref={editor}
        plan={plan}
        others={plans}
        kind={kind}
        active={active}
        width={0.12}
        erase={false}
        shared={false}
        overview={true}
        busy={false}
        rotateOnly={free}
        free={rotate}
        onZone={(p) => {
          choose(p);
          select(-1);
        }}
        onEdit={edit}
        onDelete={() => edit({ ...plan, items: plan.items.filter((_, j) => j !== active) }, -1)}
        onSize={(size) =>
          edit(
            {
              ...plan,
              items: plan.items.map((a, i) =>
                active === i ? { ...a, size } : a,
              ),
            },
            active,
          )
        }
        onSelect={select}
        onError={tell}
        onErased={() => {}}
      />
      <div role="status" className="feedback">
        {message}
      </div>
      <GardenFilm
        school={schools[site]}
        team={team}
        plans={plans}
        zones={site ? tourZones : draft.zones}
        rig={site ? undefined : rig}
      />
      <section className="plants">
        <b>심어 보기</b>
        {[0, 1, 8, 10, 2, 4].map((id) => (
          <button
            key={id}
            aria-pressed={id === kind}
            onClick={() => {
              material(id);
              select(-1);
              rotate(false);
              editor.current?.focusBed?.();
            }}
          >
            <Image alt="" src={groundAsset(id)} width={30} height={30} unoptimized />
            {palette[id][0]}
          </button>
        ))}
        <button
          className="remove"
          disabled={!plan.items.length}
          onClick={() =>
            edit(
              {
                ...plan,
                items: plan.items.filter(
                  (_, i) =>
                    i !== (active >= 0 ? active : plan.items.length - 1),
                ),
              },
              -1,
            )
          }
        >
          {active < 0 ? "마지막 식물 지우기" : "선택 지우기"}
        </button>
      </section>
    </>
  );
}
export default function GardenTryout() {
  const [site, switchTo] = useState(0),
    [team, setTeam] = useState(0),
    [stage, tab] = useState(0);
  const [all, save] = useState(() =>
    [0, 1].map((j) =>
      Array.from({ length: 5 }, () => [garden(!j, true), garden(!j, false)]),
    ),
  );
  return (
    <main className="garden-tryout">
      <header>
        <div>
          <Link className="label" href="/">
            MOAKIT SCHOOL+　 /　 플로리스트
          </Link>
          <h1>
            우리 모둠의 <span>정원 산책</span>
          </h1>
        </div>
        <div className="compare" role="group" aria-label="학교 선택">
          {schools.map((label, i) => (
            <button
              key={i}
              aria-pressed={i === site}
              onClick={() => switchTo(i)}
            >
              {label}
            </button>
          ))}
        </div>
      </header>
      <div className="options">
        <select
          aria-label="모둠 선택"
          value={team}
          onChange={(e) => setTeam(+e.target.value)}
        >
          {Array.from({ length: 5 }, (_, i) => (
            <option value={i} key={i}>
              {i + 1}모둠
            </option>
          ))}
        </select>
        {site !== 2 && (
          <div className="compare" role="group" aria-label="정원 선택">
            <button aria-pressed={stage === 0} onClick={() => tab(0)}>
              예시 정원
            </button>
            <button aria-pressed={stage === 1} onClick={() => tab(1)}>
              직접 꾸미기
            </button>
          </div>
        )}
        <div className="guide">
          {site === 2
            ? "사진에 화단을 정한 다음 식물을 심고 영상을 만들어 보세요."
            : stage
              ? "구역을 고른 뒤 아래에서 식물을 골라 내 화단에 심어 보세요."
              : "체험용 정원이에요. 실제 수업에서는 선생님이 모둠 영상을 만들어요."}
        </div>
      </div>
      {site !== 2 && (
        <Campus
          key={[site, team, stage].join("-")}
          site={site}
          plans={all[site][team][stage]}
          team={team}
          save={(p) =>
            save((prev) =>
              prev.map((school, j) =>
                site !== j
                  ? school
                  : school.map((sets, k) =>
                      team !== k
                        ? sets
                        : sets.map((set, l) => (stage === l ? p : set)),
                    ),
              ),
            )
          }
        />
      )}
      <div hidden={site !== 2}>
        <UserPhotos team={team} />
      </div>
      <p className="enter-class">
        <Link href="/join">수업 코드로 입장하기　→</Link>
      </p>
      <footer hidden={site === 2}>
        이 체험판은 한 기기에서 모둠별로 사용할 수 있어요. 창을 닫으면 사진과
        배치가 사라지니 영상을 먼저 저장해 주세요. 두 학교는 수업용 3D 모형으로,
        산책로와 일부 경관은 실제 모습과 다를 수 있어요.
      </footer>
    </main>
  );
}
