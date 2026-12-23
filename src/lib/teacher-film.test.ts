import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as reserveOrSubmit } from "@/app/api/florist/room/route";
import { POST as create } from "@/app/api/school-classes/route";
import { GET as join } from "@/app/api/school-classes/[code]/route";
import { POST as prepare } from "@/app/api/school-classes/[code]/film/route";
import { BONGSUN_CAMPUS } from "./campus-model";
import { defaults, type Plan } from "./florist";
import * as store from "./school-class-dev-store";
import { reviewTeams } from "./team-review";

const request = (endpoint: string, data: object) =>
  new Request("http://localhost/api/" + endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

let directory: string;
let code: string;
let teacherKey: string;
let projectId: string;
const context = () => ({ params: Promise.resolve({ code }) });

beforeEach(async () => {
  for (const key of [
    "VERCEL",
    "GARDENING_SUPABASE_URL",
    "GARDENING_SUPABASE_PUBLISHABLE_KEY",
    "GARDENING_STORAGE_TOKEN",
  ]) vi.stubEnv(key, undefined);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Unexpected network request")));
  // Keep the real local store, including its atomic owner and edit checks,
  // but never touch another running class or a developer's saved work.
  directory = await mkdtemp(path.join(tmpdir(), "garden-film-"));
  const local = store.runLocalSchoolCommand;
  vi.spyOn(store, "runLocalSchoolCommand").mockImplementation(
    (operation, key, payload) => local(operation, key, payload, directory),
  );
  const response = await create(request("school-classes", {
    campus: BONGSUN_CAMPUS,
    className: "영상 테스트",
    zones: defaults,
  }));
  expect(response.status).toBe(201);
  const created = await response.json();
  code = created.project.classCode;
  projectId = created.project.id;
  teacherKey = created.teacherKey;
});

afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

const film = (overrides: object = {}) =>
  prepare(request("school-classes/" + code + "/film", {
    teacherKey, projectId, team: 0, confirmed: true, ...overrides,
  }), context());

const first = { team: 0, zone: 1, nickname: "새싹", editKey: "a".repeat(64) };
const other = { team: 4, zone: 1, nickname: "나무", editKey: "b".repeat(64) };
const { x, y, w, h } = defaults[1];
const plan: Plan = {
  x, y, w, h, place: 1, mood: 0,
  items: [{ x: 0.5, y: 0.5, kind: 2, size: 0.2 }],
};

async function save(member: typeof first, submission?: Plan) {
  const response = await reserveOrSubmit(request("florist/room", {
    code, ...member, plan: submission,
  }));
  expect(response.status).toBe(200);
}

it("uses the newly issued four digits for joining without exposing the teacher key", async () => {
  expect(code).toMatch(/^[1-9][0-9]{3}$/);
  const response = await join(
    new Request("http://localhost/api/school-classes/" + code),
    context(),
  );
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.project).toMatchObject({ id: projectId, classCode: code });
  expect(JSON.stringify(body)).not.toContain(teacherKey);
});

it("requires the issuing teacher, correct project and explicit confirmation", async () => {
  await save(first);
  await save(first, plan);
  for (const invalid of [
    { teacherKey: undefined },
    { confirmed: undefined },
    { confirmed: false },
    { confirmed: "true" },
    { team: 5 },
  ]) expect((await film(invalid)).status).toBe(400);
  const denied = await film({ teacherKey: first.editKey });
  expect(denied.status).toBe(403);
  expect(await denied.json()).toEqual({ error: expect.any(String) });
  expect((await film({ projectId: "wrong-class" })).status).toBe(404);
  expect((await film()).status).toBe(200);
});

it("accepts one submitted zone regardless of unfinished zones in this team or other teams", async () => {
  expect((await film()).status).toBe(409);
  await save(first);
  expect((await film()).status).toBe(409);
  await save(first, plan);
  expect((await film()).status).toBe(200);
  expect((await film({ team: 4 })).status).toBe(409);
  await save(other);
  await save({ ...first, zone: 0 });
  expect((await film({ team: 4 })).status).toBe(409);
  const submitted = { seat: 0, zone: 1, nickname: first.nickname, plan };
  expect(await (await film()).json()).toEqual({ seats: [submitted] });
  await save(other, plan);
  expect(await (await film()).json()).toEqual({ seats: [submitted] });
  expect((await film({ team: 4 })).status).toBe(200);
});

it("returns the latest review after a resubmission, without owner or edit metadata", async () => {
  await save(first);
  await save(first, plan);
  const initial = await film();
  expect(initial.headers.get("Cache-Control")).toContain("no-store");
  const before = await initial.json();
  const member = { seat: 0, zone: 1, nickname: first.nickname };
  expect(before).toEqual({ seats: [{ ...member, plan }] });
  const revised = { ...plan, items: [{ ...plan.items[0], x: 0.7 }] };
  await save(first, revised);
  const after = await (await film()).json();
  expect(after).toEqual({ seats: [{ ...member, plan: revised }] });
  expect(reviewTeams(after.seats).revision).not.toEqual(reviewTeams(before.seats).revision);
});
