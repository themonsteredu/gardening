import { normalizeClassCode, classCodePattern } from "./class-code";
import { z } from "zod";

export const joinClassSchema = z.object({
  classCode: z.string().transform(normalizeClassCode)
    .pipe(z.string().regex(classCodePattern, "선생님이 알려 준 숫자 4자리를 입력해 주세요.")),
  nickname: z
    .string()
    .trim()
    .min(1, "닉네임을 입력하세요.")
    .max(12, "닉네임은 12자 이하로 입력하세요."),
});

export type JoinClassInput = z.infer<typeof joinClassSchema>;
