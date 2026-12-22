// Shared rooms use 1000–9999. The two practice rooms never reach the server.
export const DEMO_CODE = "0000";
export const PRACTICE_CODE = "0001";

export function normalizeClassCode(value: string): string {
  const code = value.normalize("NFKC").toUpperCase().replace(/[\s-]/g, "");
  if (code === "GARDEN24") return DEMO_CODE;
  if (code === "BONGSUN3D") return PRACTICE_CODE;
  return code;
}

export function generateClassCode(random: () => number = Math.random): string {
  return String(1000 + Math.min(8999, Math.floor(random() * 9000)));
}

// Earlier rooms used 6–10 characters. Never accept the database-only prefix
// as a second way of addressing a room or charging its AI allowance.
export const classCodePattern = /^(?:[0-9]{4}|(?!0G[0-9]{4}$)[A-Z0-9]{6,10})$/;

export function isClassCodeValid(value: string): boolean {
  return classCodePattern.test(normalizeClassCode(value));
}
