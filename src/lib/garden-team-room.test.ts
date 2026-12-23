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
  for (const mismatch of [{ team: 0 }, { nickname: "다른 학생" }, student(2)]) {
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

it("reserves multiple zones on one team and keeps each submission on a repeated claim", async () => {
  const studentA = { ...student(1), team: 2 };
  const studentB = { ...student(2), team: 3 };
  expect((await room({ ...studentB, zone: 0 })).ok).toBe(true);
  const claim = { ...studentA, zones: [0, 3, 5] };
  const response = await room(claim);
  expect(response.status).toBe(200);
  const result = await response.json();
  expect(result).toEqual({ saved: true, seats: expect.arrayContaining([
    ...claim.zones.map(zone => ({ zone, seat: 2, nickname: studentA.nickname, mine: true })),
    { zone: 0, seat: 3, nickname: studentB.nickname, mine: false },
  ]) });
  expect(result.seats).toHaveLength(4);
  const plan = {
    place: 5, mood: 0, x: 0, y: 0, w: 1, h: 1,
    items: [{ kind: 16, x: 0.85, y: 0.81, size: 0.12 }],
  };
  expect((await room({ ...studentA, zone: 5, plan })).ok).toBe(true);
  expect((await room({ ...studentA, zone: 3, plan })).status).toBe(400);
  expect((await room({ ...studentA, zone: 1, plan: { ...plan, place: 1 } })).status).toBe(400);
  expect((await room({ ...student(2), team: 2, zone: 5, plan })).status).toBe(409);
  expect((await room({ ...studentA, zone: 1 })).ok).toBe(true);
  expect((await room({ ...student(1), zone: 2 })).ok).toBe(true);
  const repeated = await (await room({ ...claim, zones: [0,1,2,3,4,5] })).json();
  expect(repeated.seats).toHaveLength(7);
  expect(repeated.seats).toContainEqual({ seat: 2, zone: 5, nickname: studentA.nickname, mine: true, plan });
  expect(repeated.seats).toContainEqual({ seat: 2, zone: 2, nickname: studentA.nickname, mine: true });
  expect(JSON.stringify(repeated)).not.toMatch(/owner|editHash|editKey/);
});

it("checks all reservations before claiming any, preserves nicknames, and rejects a team switch", async () => {
  const claim = { ...student(1), team: 0, zones: [1,3] };
  expect((await room({ ...student(2), team: 0, zone: 3 })).ok).toBe(true);
  expect((await room(claim)).status).toBe(409);
  expect((await (await room()).json()).seats).toHaveLength(1);
  expect((await room({ ...claim, team: 2 })).ok).toBe(true);
  expect((await room({ ...claim, team: 1, zones: [4] })).status).toBe(409);
  expect((await room({ ...claim, team: 2, zones: [4], nickname: "변경" })).status).toBe(409);
  expect((await (await room()).json()).seats).toHaveLength(3);
});

it("rejects simultaneous claims by the same owner for different teams", async () => {
  const requests = [0, 1].map(team => room({ ...student(3), team, zones: [team] }));
  expect((await Promise.all(requests)).map(response => response.status).sort()).toEqual([200, 409]);
  expect((await (await room()).json()).seats).toHaveLength(1);
});

it("lets the losing team member recover earlier successful reservations after a race", async () => {
  const requests = [0, 1].map(id => room({ ...student(id), team: 3, zones: [id, 2] }));
  const responses = await Promise.all(requests);
  expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
  const lost = responses.findIndex(r => !r.ok);
  expect((await responses[lost].json()).error).toContain("4모둠 C 구역");
  const { seats } = await (await room(student(lost))).json();
  expect(seats).toContainEqual({ zone: 2, seat: 3, nickname: student(1 - lost).nickname, mine: false });
  // Depending on timing, the loser may have seen the occupied slot before writing.
  if (seats.length === 3)
    expect(seats).toContainEqual({ zone: lost, seat: 3, nickname: student(lost).nickname, mine: true });
  expect((await room({ ...student(lost), team: 3, zones: [lost, 4] })).ok).toBe(true);
  expect((await (await room()).json()).seats).toHaveLength(4);
});

it("rejects invalid, duplicate and ambiguous batch claims without writes", async () => {
  for (const invalid of [
    { zones: [] }, { zones: [0, 0] }, { zones: [0, -1] }, { zones: [1, 6] },
    { zones: [0, 1.5] }, { zones: [0, "1"] }, { zones: [1], zone: 1 },
    { zones: [0], team: undefined }, { zones: [1], editKey: undefined },
    { zones: [0], nickname: "   " },
    { zones: [1], plan: { place: 1, mood: 0, x: 0, y: 0, w: 1, h: 1, items: [] } },
  ])
    expect((await room({ ...student(1), team: 0, ...invalid })).status).toBe(400);
  expect((await (await room()).json()).seats).toEqual([]);
});
