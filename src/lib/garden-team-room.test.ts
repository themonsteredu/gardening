import { rm } from "node:fs/promises";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/florist/room/route";
import { BONGSUN_CAMPUS } from "./campus-model";
import { createSchoolClass } from "./school-class-server";

const request = (data: object) =>
  new Request("http://localhost/api/florist/room", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

let code: string | undefined;
beforeEach(async () => {
  for (const name of [
    "VERCEL",
    "GARDENING_SUPABASE_URL",
    "GARDENING_SUPABASE_PUBLISHABLE_KEY",
    "GARDENING_STORAGE_TOKEN",
  ])
    vi.stubEnv(name, undefined);
  const response = await createSchoolClass(
    request({ campus: BONGSUN_CAMPUS, className: "정원 모둠" }),
  );
  code = (await response.json()).project.classCode;
});
afterEach(async () => {
  vi.unstubAllEnvs();
  if (code)
    await rm("work/school-classes/" + code, { recursive: true, force: true });
  code = undefined;
});

const room = (input: object = {}) => POST(request({ code, ...input }));
const student = (id: number) => ({
  nickname: "학생" + id,
  editKey: id.toString(16).padStart(64, "0"),
});

it("maps each team to its exact seat across all six zones", async () => {
  const assignments = Array.from({ length: 30 }, (_, i) => ({
    ...student(i),
    zone: i % 6,
    team: 4 - Math.floor(i / 6),
  }));
  const responses = await Promise.all(assignments.map(room));
  expect(responses.every((r) => r.ok)).toBe(true);
  const { seats } = await (await room()).json();
  expect(seats).toHaveLength(30);
  for (const { team, zone, nickname } of assignments)
    expect(seats).toContainEqual({ seat: team, zone, nickname, mine: false });
});

it("rejects concurrent claims for the same team and zone without taking another team's seat", async () => {
  const claim = { team: 0, zone: 5 };
  const responses = await Promise.all(
    [1, 2, 3].map((id) => room({ ...claim, ...student(id) })),
  );
  expect(responses.map((r) => r.status).sort()).toEqual([200, 409, 409]);
  for (const response of responses.filter((r) => !r.ok))
    expect((await response.json()).error).toContain("1모둠");
  expect((await (await room()).json()).seats).toHaveLength(1);
});

it("allows the owner to rejoin and edit, and keeps older saves without team on the same seat", async () => {
  const owner = { ...student(1), team: 4, zone: 5 };
  const plan = {
    place: 5,
    mood: 0,
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    items: [{ kind: 16, x: 0.85, y: 0.81, size: 0.12 }],
  };
  expect((await room(owner)).ok).toBe(true);
  expect((await room({ ...owner, plan })).ok).toBe(true);
  expect((await room(owner)).ok).toBe(true);
  for (const mismatch of [{ team: 0 }, { zone: 2 }, student(2)]) {
    expect((await room({ ...owner, ...mismatch })).status).toBe(409);
    expect((await room({ ...owner, ...mismatch, plan })).status).toBe(409);
  }
  const list = async () => (await (await room(student(1))).json()).seats;
  expect(await list()).toEqual([
    { seat: 4, zone: 5, nickname: owner.nickname, mine: true, plan },
  ]);
  const edited = { ...plan, mood: 1 };
  expect((await room({ ...student(1), zone: 5, plan: edited })).ok).toBe(true);
  expect(await list()).toMatchObject([{ seat: 4, plan: edited }]);
});

it("rejects invalid teams instead of auto-assigning a seat", async () => {
  for (const team of [-1, 5, 1.5, "2", null])
    expect((await room({ ...student(1), zone: 0, team })).status).toBe(400);
  expect((await (await room()).json()).seats).toEqual([]);
});
