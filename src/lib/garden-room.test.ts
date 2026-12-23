import { BONGSUN_CAMPUS } from "./campus-model";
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
              items: [{ x: 0.2 + id / 50, y: 0.3, size: 0.2, kind: 0 }],
            },
          }),
        );
      }),
    );
    const { seats: rows } = await (await gardenRoom(req(seats(ids[0])))).json();
    expect(rows).toHaveLength(30);
    expect(rows.filter((r: { mine: boolean }) => r.mine)).toHaveLength(1);
    for (const row of rows)
      expect(row.plan.items[0].x).toBe(
        0.2 + Number(row.nickname.slice(2)) / 50,
      );
    expect(await (await listSchoolWorks(code)).json()).toEqual({ entries: [] });
  } finally {
    await rm("work/school-classes/" + code, { recursive: true, force: true });
    vi.unstubAllEnvs();
  }
});

it("keeps anchors inside slanted beds in either drawing direction", async () => {
  const { outlineZone, fits } = await import("./florist");
  const points = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
  ];
  for (const ps of [points, [...points].reverse()]) {
    const bed = outlineZone("화단", ps)!;
    expect(fits(bed, { x: 0.4, y: 0.4, size: 0.1 })).toBe(true);
    expect(fits(bed, { x: 0.4, y: 0.6, size: 0.6 })).toBe(true);
    expect(fits(bed, { x: 0.4, y: 0.601, size: 0.1 })).toBe(false);
  }
  expect(
    outlineZone("교차", [points[0], { x: 1, y: 1 }, points[1], points[2]]),
  ).toBeUndefined();
});

it("saves more than 24 materials on the pavement and rejects wall placements in a shared tour", async () => {
  for (const name of [
    "VERCEL",
    "GARDENING_SUPABASE_URL",
    "GARDENING_SUPABASE_PUBLISHABLE_KEY",
    "GARDENING_STORAGE_TOKEN",
  ])
    vi.stubEnv(name, undefined);
  let code: string | undefined;
  try {
    const { project } = await (
      await createSchoolClass(
        req({
          campus: BONGSUN_CAMPUS,
          className: "뒤뜰 수업",
          idempotencyKey: randomUUID(),
        }),
      )
    ).json();
    code = project.classCode;
    expect(project.campusTour).toBe("bongsun-v1");
    const student = {
      code,
      editKey: "a".repeat(64),
      nickname: "학생",
      zone: 5,
    };
    await gardenRoom(req(student));
    const items = Array.from({ length: 50 }, (_, i) => ({
      kind: 16,
      x: 0.83 + i * 0.002,
      y: 0.81,
      size: 0.12,
    }));
    const plan = {
      place: 5,
      mood: 0,
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      items: [
        ...items,
        { ...items[0], kind: 18, stroke: 1 },
        ...[0, 37.5, 360].map((rotation) => ({
          ...items[1],
          kind: 8,
          rotation,
        })),
      ],
    };
    await gardenRoom(req({ ...student, plan }));
    await expect(
      gardenRoom(
        req({
          ...student,
          plan: { ...plan, items: [{ ...items[0], y: 0.12 }] },
        }),
      ),
    ).rejects.toMatchObject({ status: 400 });
    const result = await (
      await gardenRoom(req({ code, editKey: student.editKey }))
    ).json();
    expect(result.seats[0].plan).toEqual(plan);
  } finally {
    if (code)
      await rm("work/school-classes/" + code, { recursive: true, force: true });
    vi.unstubAllEnvs();
  }
});
