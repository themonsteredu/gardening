import type { SchoolProject, StudentSession } from "@/domain/models";
import { normalizeClassCode } from "./class-code";
import { STUDENT_SESSION_STORAGE_PREFIX } from "./project-store";
import { savedStudentWorkEditKey } from "./student-work-key";

type SessionStorage = Pick<Storage, "length" | "key" | "getItem">;

function draftRank(storage: SessionStorage, project: SchoolProject, id: string) {
  const base = (project.campusTour === "bongsun-v1" ? "schoolWalk:v1:" : "schoolPlus:") + project.id + ":" + id;
  let rank = 0;
  for (const key of [base, ...(project.zones ?? []).map((_, i) => base + ":bed:" + i)]) {
    const value = storage.getItem(key);
    if (!value) continue;
    try {
      const draft = JSON.parse(value);
      if (!Array.isArray(draft?.items)) continue;
      if (draft.items.length) return 2;
      rank = 1;
    } catch { /* An older broken draft must not hide another bed. */ }
  }
  return rank;
}

// Older versions created a fresh session on every join. Prefer a real
// garden over a later empty login, without combining two students' work.
export function findStudentSession(storage: SessionStorage, project: SchoolProject, nickname: string) {
  if (!project.sharedClass) return;
  const name = nickname.trim().normalize("NFC");
  const code = normalizeClassCode(project.classCode);
  let best: StudentSession | undefined;
  let bestRank = -1;
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(STUDENT_SESSION_STORAGE_PREFIX)) continue;
    const id = key.slice(STUDENT_SESSION_STORAGE_PREFIX.length);
    if (!/^[\w-]+$/.test(id) || id === "bongsun-tour") continue;
    const raw = storage.getItem(key);
    if (!raw) continue;
    try {
      const { session, project: saved } = JSON.parse(raw) as { session: StudentSession; project: SchoolProject };
      if (!saved?.sharedClass || saved.id !== project.id || session?.classroomId !== project.id ||
          session.id !== id || session.nickname.trim().normalize("NFC") !== name ||
          normalizeClassCode(saved.classCode) !== code || !savedStudentWorkEditKey(storage, id)) continue;
      const rank = draftRank(storage, project, id);
      if (!best || rank > bestRank || (rank === bestRank && session.updatedAt > best.updatedAt)) {
        best = session;
        bestRank = rank;
      }
    } catch { /* Skip individual malformed sessions on shared tablets. */ }
  }
  return best;
}
