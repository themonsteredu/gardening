import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import { defaults } from "./florist";
import {
  gardenRoom,
  createSchoolClass,
  listSchoolWorks,
} from "./school-class-server";

const req = (body: object) =>
  new Request("http://localhost/api/florist/room", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
it("reserves 5 unique seats per garden under contention and keeps all 30 individual designs separate", async () => {
  for (const name of [
    "VERCEL",
    "GARDENING_SUPABASE_URL",
    "GARDENING_SUPABASE_PUBLISHABLE_KEY",
    "GARDENING_STORAGE_TOKEN",
  ])
    vi.stubEnv(name, undefined);
  const campus = {
    id: "campus",
    kind: "bongsun",
    schoolName: "봉선중학교",
    region: "광주",
    floors: 3,
    bays: 10,
    wallColor: "#ffffff",
    roofColor: "#abc123",
  };
  const { project } = await (
    await createSchoolClass(
      req({
        campus,
        className: "테스트",
        idempotencyKey: randomUUID(),
        zones: defaults,
      }),
    )
  ).json();
  const code = project.classCode;
  const seats = (id: number) => ({
    code,
    editKey: id.toString(16).padStart(64, "0"),
    nickname: "학생" + id,
  });
  try {
    const winners: number[] = [];
    await Promise.all(
      Array.from({ length: 30 }, async (_, id) => {
        try {
          await gardenRoom(req({ ...seats(id), zone: 0 }));
          winners.push(id);
        } catch (e) {
          expect(e).toMatchObject({ status: 409 });
        }
      }),
    );
    expect(winners).toHaveLength(5);
    const ids = [
      ...winners,
      ...Array.from({ length: 30 }, (_, i) => i).filter(
        (i) => !winners.includes(i),
      ),
    ];
    await Promise.all(
      ids.map(async (id, n) => {
        const zone = Math.floor(n / 5);
        const data = { ...seats(id), zone };
        await gardenRoom(req(data));
        await gardenRoom(
          req({
            ...data,
            plan: {
              ...defaults[zone],
              place: zone,
              mood: 0,
              items: [{ x: id / 30, y: 0.3, size: 0.2, kind: 0 }],
            },
          }),
        );
      }),
    );
    const { seats: rows } = await (await gardenRoom(req(seats(ids[0])))).json();
    expect(rows).toHaveLength(30);
    expect(rows.filter((r: { mine: boolean }) => r.mine)).toHaveLength(1);
    for (const row of rows)
      expect(row.plan.items[0].x).toBe(Number(row.nickname.slice(2)) / 30);
    expect(await (await listSchoolWorks(code)).json()).toEqual({ entries: [] });
  } finally {
    await rm("work/school-classes/" + code, { recursive: true, force: true });
    vi.unstubAllEnvs();
  }
});
