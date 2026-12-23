import { expect, it } from "vitest";
import { DEMO_PROJECT } from "@/data/demo-project";
import { defaults } from "./florist";
import { getStudentSessionStorageKey } from "./project-store";
import { findStudentSession } from "./student-rejoin";

const project = { ...DEMO_PROJECT, id: "class-1", classCode: "1234", zones: defaults, sharedClass: true };

function tablet() {
  const data = new Map<string, string>();
  const storage = {
    get length() { return data.size; },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
  };
  function join(id: string, nickname = "새싹", room = project) {
    const session = {
      id, nickname, classroomId: room.id, stage: "joined",
      joinedAt: "2026-12-23T00:00:00Z", updatedAt: new Date(data.size * 1000).toISOString(),
    };
    data.set(getStudentSessionStorageKey(id), JSON.stringify({ session, project: room }));
    data.set("gardening.student.work-edit-key." + id, "a".repeat(64));
    return session;
  }
  return { storage, data, join };
}

it("finds an existing student's session without changing the edit key or other students' records", () => {
  const { storage, data, join } = tablet();
  const first = join("original", "새싹".normalize("NFD"));
  join("friend", "새싹2");
  join("other-room", "새싹", { ...project, id: "class-2" });
  join("other-code", "새싹", { ...project, classCode: "2314" });
  join("practice", "새싹", { ...project, sharedClass: false });
  const before = [...data];
  expect(findStudentSession(storage, project, " 새싹 ")).toEqual(first);
  expect(findStudentSession(storage, project, "새싹2")?.id).toBe("friend");
  expect(findStudentSession(storage, project, "새 싹")).toBeUndefined();
  expect(findStudentSession(storage, DEMO_PROJECT, "새싹")).toBeUndefined();
  expect([...data]).toEqual(before);
});

it("prefers a legacy draft over later empty logins and skips invalid or unowned sessions", () => {
  const { storage, data, join } = tablet();
  const room = { ...project, classCode: "ABCD89", campusTour: "bongsun-v1" as const };
  const first = join("original", "봄", { ...room, classCode: "ab-cd89" });
  join("later", "봄", room);
  data.set("schoolWalk:v1:class-1:original", JSON.stringify({ items: [{ kind: 2 }] }));
  data.set("schoolWalk:v1:class-1:later", JSON.stringify({ items: [] }));
  data.set(getStudentSessionStorageKey("broken"), "invalid-json");
  expect(findStudentSession(storage, room, "봄")).toEqual(first);
  data.delete("gardening.student.work-edit-key.original");
  expect(findStudentSession(storage, room, "봄")?.id).toBe("later");
  data.set("gardening.student.work-edit-key.later", "not-a-key");
  expect(findStudentSession(storage, room, "봄")).toBeUndefined();
});

it("checks individual zone drafts even when the last selected zone is empty", () => {
  const { storage, data, join } = tablet();
  const first = join("original");
  join("later");
  data.set("schoolPlus:class-1:original", JSON.stringify({ items: [] }));
  data.set("schoolPlus:class-1:original:bed:0", "invalid-json");
  data.set("schoolPlus:class-1:original:bed:5", JSON.stringify({ items: [{ kind: 4 }] }));
  expect(findStudentSession(storage, project, "새싹")).toEqual(first);
});
