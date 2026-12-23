export function savedStudentWorkEditKey(storage: Pick<Storage, "getItem">, sessionId: string) {
  const saved = storage.getItem(`gardening.student.work-edit-key.${sessionId}`);
  return saved && /^[0-9a-f]{64}$/.test(saved) ? saved : undefined;
}

export function getStudentWorkEditKey(sessionId: string) {
  const key = `gardening.student.work-edit-key.${sessionId}`;
  const saved = savedStudentWorkEditKey(window.localStorage, sessionId);
  if (saved) return saved;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const editKey = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  window.localStorage.setItem(key, editKey);
  return editKey;
}
