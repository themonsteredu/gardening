import { describe, expect, it } from "vitest";
import { generateClassCode, isClassCodeValid, normalizeClassCode } from "@/lib/class-code";
import { joinClassSchema } from "./validation";

describe("class code", () => {
  it("새 공유 수업은 연습 코드와 겹치지 않는 네 자리 숫자를 발급한다", () => {
    expect(generateClassCode(() => 0)).toBe("1000");
    expect(generateClassCode(() => 1 - Number.EPSILON)).toBe("9999");
    expect(generateClassCode()).toMatch(/^[1-9][0-9]{3}$/);
  });

  it("새 코드, 이전 수업 링크와 연습 코드를 모두 읽는다", () => {
    expect(normalizeClassCode(" ０１-２３ ")).toBe("0123");
    expect(normalizeClassCode(" garden-24 ")).toBe("0000");
    expect(normalizeClassCode("bongsun3D")).toBe("0001");
    expect(normalizeClassCode(" garden-25 ")).toBe("GARDEN25");
    for (const classCode of ["0000", "0001", "0123", "9071", "GARDEN24", "AbCD2345", "123456789"]) {
      expect(isClassCodeValid(classCode)).toBe(true);
      expect(joinClassSchema.safeParse({ classCode, nickname: "봄" }).success).toBe(true);
    }
  });

  it("잘못된 입력을 자르거나 저장소 키를 입장 코드로 쓰지 않는다", () => {
    for (const classCode of ["", "123", "ABC1", "5012X", "12345", "0G1234", "01234567890", "한글1234"]) {
      expect(isClassCodeValid(classCode)).toBe(false);
      expect(joinClassSchema.safeParse({ classCode, nickname: "봄" }).success).toBe(false);
    }
  });
});
