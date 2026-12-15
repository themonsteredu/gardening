import sharp from "sharp";
import path from "node:path";
import { z } from "zod";
import { readSchoolClass } from "@/lib/school-class-server";
import { asset, design, moods, palette } from "@/lib/florist";

export const maxDuration = 120;
const schema = z.object({
  code: z.string().regex(/^[A-Z0-9]{6,10}$/),
  session: z.string().uuid(),
  plan: design,
});
const usage = new Map<string, number>();
const error = (message: string, status = 400) =>
  Response.json({ error: message }, { status });
export async function POST(req: Request) {
  const key = process.env.OPENAI_API_KEY;
  if (!key)
    return error("AI 연결 전이에요. 직접 꾸민 설계로 계속할 수 있어요.", 503);
  if (Number(req.headers.get("content-length")) > 12000)
    return error("설계가 너무 커요.");
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !parsed.data.plan.items.length)
    return error("정원에 재료를 놓아 주세요.");
  const { code, session, plan: d } = parsed.data;
  const id = code + ":" + session;
  let reserved = false;
  try {
    const { project } = await (await readSchoolClass(code)).json();
    const photo = project?.campusModel?.frontPhoto;
    const zone=project?.zones?.[d.place];
    if(project?.zones&&(!zone||(["x","y","w","h"] as const).some(k=>zone[k]!==d[k])))return error("선생님이 정한 구역을 확인해 주세요.",400);
    if (project?.status !== "open" || !photo)
      return error("선생님이 등록한 수업 사진이 필요해요.", 403);
    if ((usage.get(id) ?? 0) >= 2 || (usage.get(code) ?? 0) >= 60)
      return error("오늘의 AI 시안을 모두 사용했어요.", 429);
    for (const k of [id, code]) usage.set(k, (usage.get(k) ?? 0) + 1);
    reserved = true;
    const original = await sharp(Buffer.from(photo.split(",")[1], "base64"), {
      limitInputPixels: 24000000,
    })
      .rotate()
      .resize(1500, 1200, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer({ resolveWithObject: true });
    const { width: W, height: H } = original.info;
    const left = Math.floor(d.x * W),
      top = Math.floor(d.y * H),
      width = Math.floor(d.w * W),
      height = Math.floor(d.h * H);
    const crop = await sharp(original.data)
      .extract({ left, top, width, height })
      .resize(1024, 1024, { fit: "fill" })
      .png()
      .toBuffer();
    const layers = [];
    for (const item of d.items) {
      const side = Math.round(item.size * 1024);
      const icon = await sharp(
        path.join(process.cwd(), "public", asset(item.kind)),
      )
        .resize(side, side, { fit: "contain", background: "#00000000" })
        .png()
        .toBuffer();
      layers.push({
        input: icon,
        left: Math.round(item.x * 1024 - side / 2),
        top: Math.round(item.y * 1024 - side / 2),
      });
    }
    const input = await sharp(crop).composite(layers).png().toBuffer();
    const form = new FormData();
    form.set("model", "gpt-image-2");
    form.set("quality", "low");
    form.set("size", "1024x1024");
    form.set(
      "image",
      new Blob([new Uint8Array(input)], { type: "image/png" }),
      "garden.png",
    );
    form.set(
      "prompt",
      "Photoreal school garden. Blend the pasted plants and props into the original scene, preserving their locations, buildings, paths and perspective. No people, text or extra structures. Theme " +
        moods[d.mood] +
        ". Layout in percent from top left: " +
        d.items
          .map(
            (i) =>
              palette[i.kind][2] +
              " " +
              Math.round(i.x * 100) +
              "," +
              Math.round(i.y * 100),
          )
          .join("; "),
    );
    const res = await fetch("https://api.openai.com/v1/images/edits", {
      method: "POST",
      headers: { Authorization: "Bearer " + key },
      body: form,
      signal: AbortSignal.timeout(95000),
    });
    const body = await res.json();
    if (!res.ok) {
      const failure = body.error?.code;
      const message = res.status === 401 ? "AI 인증에 실패했어요. 선생님께 알려 주세요."
        : failure === "insufficient_quota" || failure === "billing_hard_limit_reached" ? "AI 사용 한도와 결제 설정을 확인해 주세요."
        : res.status === 403 || failure === "model_not_found" ? "AI 이미지 모델 사용 권한을 확인해 주세요."
        : res.status === 429 ? "AI 요청이 몰렸어요. 잠시 후 다시 시도하세요."
        : "AI 서비스에서 시안을 만들지 못했어요. 응답 " + res.status;
      for (const k of [id, code]) usage.set(k, (usage.get(k) ?? 1) - 1);
      return error(message, 503);
    }
    const output = body.data?.[0]?.b64_json;
    if (!output) throw Error();
    const patch = await sharp(Buffer.from(output, "base64"))
      .resize(width, height, { fit: "fill" })
      .png()
      .toBuffer();
    const result = await sharp(original.data)
      .composite([{ input: patch, left, top }])
      .jpeg({ quality: 88 })
      .toBuffer();
    return new Response(new Uint8Array(result), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    if (reserved)
      for (const k of [id, code]) usage.set(k, (usage.get(k) ?? 1) - 1);
    return error(
      "시안을 만들지 못했어요. 다시 시도하거나 내 설계로 진행하세요.",
      503,
    );
  }
}

