import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BONGSUN_CAMPUS } from "./campus-model";
import { createSchoolClass, readSchoolClass, listSchoolWorks } from "./school-class-server";
import { classFilmScene } from "./class-film-scene";
import { DEMO_PROJECT } from "@/data/demo-project";
import { makeBoseongDraft } from "./scene-packs";

beforeEach(() => {
  vi.stubEnv("GARDENING_STORAGE_TOKEN", "a".repeat(64));
  vi.stubEnv("GARDENING_SUPABASE_URL", "https://storage.invalid");
  vi.stubEnv("GARDENING_SUPABASE_PUBLISHABLE_KEY", "test");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const create = () => createSchoolClass(new Request("http://localhost/api/school-classes", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    idempotencyKey: "37fce004-0c9a-48d2-a9dc-4cfac39a70cf",
    className: "연습반",
    campus: BONGSUN_CAMPUS,
  }),
}));

it("retries collisions, keeps numeric codes stable and matches the existing RPC contract", async () => {
  const reserved = new Map<string, typeof DEMO_PROJECT>();
  let taken = "";
  const rpc = vi.fn(async (_url: URL, init: RequestInit) => {
    const {p_operation: op, p_code: key, p_payload: data} = JSON.parse(String(init.body));
    expect(key).toMatch(/^[A-Z0-9]{6,10}$/);
    if (op === "list") {
      expect(reserved.has(key)).toBe(true);
      return Response.json({status: 200, entries: []});
    }
    if (op === "create") {
      expect(data.project.classCode).toBe(key);
      if (!taken) taken = key;
      if (taken === key) return Response.json({status: 409});
      if (!reserved.has(key)) {
        reserved.set(key, data.project);
        return Response.json({status: 201, project: data.project});
      }
    }
    return Response.json({status: 200, project: reserved.get(key)});
  });
  vi.stubGlobal("fetch", rpc);
  const created = await create();
  expect(created.status).toBe(201);
  const {project, teacherKey} = await created.json();
  expect(project.classCode).toMatch(/^[1-9]\d{3}$/);
  const stored = [...reserved.keys()][0];
  expect(stored).not.toBe(taken);
  const retry = await create();
  expect(retry.status).toBe(200);
  expect(await retry.json()).toEqual({project, teacherKey});
  expect(await (await readSchoolClass(project.classCode)).json()).toEqual({project});
  expect(await (await listSchoolWorks(project.classCode)).json()).toEqual({entries: []});
  await expect(readSchoolClass(stored)).rejects.toMatchObject({status: 404});
  expect(reserved.size).toBe(1);
  expect(classFilmScene(project)).toEqual({school: "봉선중학교", zones: project.zones});
});

it("keeps older shared rooms on their original keys", async () => {
  const project = {...DEMO_PROJECT, classCode:"BEFORE234", sharedClass:true};
  vi.stubGlobal("fetch", async (_url: URL, init: RequestInit) => {
    expect(JSON.parse(String(init.body)).p_code).toBe(project.classCode);
    return Response.json({status:200, project});
  });
  expect(await (await readSchoolClass("before234")).json()).toEqual({project});
});

it("allows a classroom behind one address to poll the same code and bounds repeated guesses", async () => {
  vi.stubGlobal("fetch", async () => Response.json({status:200,entries:[]}));
  const request = new Request("http://localhost", { headers: { "x-forwarded-for": "192.0.2.7" } });
  for (let i=0; i<60; i++) expect((await listSchoolWorks("1000",request)).ok).toBe(true);
  for (let i=1; i<15; i++) await listSchoolWorks(String(1000+i),request);
  await expect(listSchoolWorks("4567",request)).rejects.toMatchObject({status:429});
  expect((await listSchoolWorks("1000",request)).ok).toBe(true);
});

it("uses the correct school geometry for teacher films and keeps uploaded photo classes separate", () => {
  const {campus,zones} = makeBoseongDraft()!;
  const room = { ...DEMO_PROJECT, schoolName: campus.schoolName, campusModel: campus, zones };
  const order = [3,1,2,0,5,4];
  const reordered = { ...campus, layout: { ...campus.layout!, assignments: order } };
  expect(classFilmScene({...room,campusModel:reordered})?.rig?.sites).toEqual(order);
  const uploaded = { ...campus, layout: undefined, frontPhoto:"data:image/jpeg;base64,sample" };
  expect(classFilmScene({...room,campusModel:uploaded})?.campus).toBe(uploaded);
  expect(classFilmScene(DEMO_PROJECT)).toBeUndefined();
});
