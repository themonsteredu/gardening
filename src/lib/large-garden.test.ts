import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST as reserveOrSubmit } from "@/app/api/florist/room/route";
import { POST as create } from "@/app/api/school-classes/route";
import { POST as prepare } from "@/app/api/school-classes/[code]/film/route";
import { BONGSUN_CAMPUS } from "./campus-model";
import { defaults, type Plan } from "./florist";
import * as store from "./school-class-dev-store";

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
  directory = await mkdtemp(path.join(tmpdir(), "garden-large-"));
  const local = store.runLocalSchoolCommand;
  vi.spyOn(store, "runLocalSchoolCommand").mockImplementation(
    (operation, key, payload) => local(operation, key, payload, directory),
  );
  const response = await create(request("school-classes", {
    campus: BONGSUN_CAMPUS,
    className: "자갈 테스트",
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

function gravelPlan(bytes: number): Plan {
  const { x, y, w, h } = defaults[first.zone];
  const plan: Plan = {
    x, y, w, h, place: first.zone, mood: 0,
    items: [{ x: 0.5, y: 0.5, kind: 2, size: 0.2, rotation: 30 }],
  };
  let length = Buffer.byteLength(JSON.stringify(plan));
  for (let i = 0; length < bytes; i++) {
    const item = {
      kind: 18, size: 0.14, stroke: Math.floor(i / 80) + 1,
      x: 0.46 + (i % 80) / 997,
      y: 0.5 + 0.04 * Math.sin(i / 19),
    };
    plan.items.push(item);
    length += Buffer.byteLength(JSON.stringify(item)) + 1;
  }
  return plan;
}

it.each([400_000, 2_200_000])(
  "preserves a %i-byte gravel garden through room refresh and teacher-approved film",
  async (bytes) => {
    const plan = gravelPlan(bytes);
    const reserve = await reserveOrSubmit(request("florist/room", { code, ...first }));
    expect(reserve.status).toBe(200);
    const submit = await reserveOrSubmit(request("florist/room", { code, ...first, plan }));
    expect(submit.status).toBe(200);
    expect(await submit.json()).toMatchObject({ saved: true });

    const refresh = await reserveOrSubmit(request("florist/room", { code, editKey: first.editKey }));
    expect(refresh.status).toBe(200);
    const seat = { seat: first.team, zone: first.zone, nickname: first.nickname, plan };
    expect(isDeepStrictEqual(await refresh.json(), { seats: [{ ...seat, mine: true }] })).toBe(true);

    expect((await film({ confirmed: false })).status).toBe(400);
    expect((await film({ teacherKey: first.editKey })).status).toBe(403);
    const approved = await film();
    expect(approved.status).toBe(200);
    expect(isDeepStrictEqual(await approved.json(), { seats: [seat] })).toBe(true);
  },
  15_000,
);
