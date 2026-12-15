import sharp from "sharp";
import path from "node:path";
import { z } from "zod";
import { readSchoolClass } from "@/lib/school-class-server";
import {
  groundAnchor,
  groundAsset,
  groundSize,
  isGroundPlan,
  itemScale,
  onGround,
  sceneUrl,
} from "@/lib/campus-tour";
import {
  fits,
  type Plan,
  type Zone,
  asset,
  design,
  isTree,
  isGravel,
  moods,
  palette,
} from "@/lib/florist";

export const maxDuration = 120;
const schema = z.object({
  code: z.string().regex(/^[A-Z0-9]{6,10}$/),
  session: z.string().uuid(),
  plan: design,
});
const usage = new Map<string, number>();
const error = (message: string, status = 400) =>
  Response.json({ error: message }, { status });
// Foliage is allowed to overlap the backdrop. Only its visible silhouette
// and a small contact shadow on the ground may change in the final image.
function groundAlpha(plan: Plan, marks: Buffer, width: number, height: number) {
  const alpha = Buffer.alloc(width * height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = marks[4 * i + 3];
  for (const item of plan.items) {
    if (isGravel(item.kind)) continue;
    const cx = item.x * width,
      cy = item.y * height;
    const size = groundSize(item) * height;
    const rx = size * (isTree(item.kind) ? 0.2 : 0.38),
      ry = size * 0.065;
    const left = Math.max(0, Math.floor(cx - rx)),
      right = Math.min(width, Math.ceil(cx + rx));
    const top = Math.max(0, Math.floor(cy - ry)),
      bottom = Math.min(height, Math.ceil(cy + ry));
    for (let y = top; y < bottom; y++)
      for (let x = left; x < right; x++) {
        const t = 1 - ((x + 0.5 - cx) / rx) ** 2 - ((y + 0.5 - cy) / ry) ** 2;
        if (
          t <= 0 ||
          !onGround(plan.place, { x: (x + 0.5) / width, y: (y + 0.5) / height })
        )
          continue;
        const i = y * width + x;
        alpha[i] = Math.max(alpha[i], Math.round(255 * Math.min(1, t * 1.4)));
      }
  }
  return alpha;
}

function bedAlpha(
  d: Plan,
  outline: NonNullable<Zone["outline"]>,
  width: number,
  height: number,
  W: number,
  H: number,
) {
  // Compute the same polygon in original photo pixels for both masking passes.
  const vertices = outline.map((p) => ({
    x: (d.x + p.x * d.w) * W - Math.floor(d.x * W),
    y: (d.y + p.y * d.h) * H - Math.floor(d.y * H),
  }));
  const edges = vertices.map((a, i) => {
    const b = vertices[(i + 1) % vertices.length],
      dx = b.x - a.x,
      dy = b.y - a.y;
    const norm = Math.hypot(dx, dy);
    return (x: number, y: number) => ((y - a.y) * dx - (x - a.x) * dy) / norm;
  });
  const sign = Math.sign(edges[0](vertices[2].x, vertices[2].y));
  const edge = Math.max(1, Math.min(width, height) * 0.09);
  const alpha = Buffer.alloc(width * height);

  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let dist = edge;
      for (const line of edges)
        dist = Math.min(dist, sign * line(x + 0.5, y + 0.5) - 0.71);
      const t = Math.max(0, dist / edge),
        i = y * width + x;
      alpha[i] = Math.round(255 * t * t * (3 - 2 * t));
    }

  return alpha;
}

// Use the same byte budget as class submissions, including chunked requests.
const maxPlanBytes = 256_000;
async function parseRequest(req: Request) {
  if (Number(req.headers.get("content-length")) > maxPlanBytes) return null;
  const reader = req.body?.getReader();
  if (!reader) return schema.safeParse(null);
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxPlanBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
    return schema.safeParse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch {
    return schema.safeParse(null);
  } finally {
    reader.releaseLock();
  }
}

export async function POST(req: Request) {
  const key = process.env.OPENAI_API_KEY;
  if (!key)
    return error("AI 연결 전이에요. 직접 꾸민 설계로 계속할 수 있어요.", 503);
  const parsed = await parseRequest(req);
  if (!parsed) return error("설계가 너무 커요.", 413);
  if (!parsed.success || !parsed.data.plan.items.length)
    return error("정원에 재료를 놓아 주세요.");
  const { code, session, plan: d } = parsed.data;
  const id = code + ":" + session;
  let reserved = false;
  try {
    const { project } = await (await readSchoolClass(code)).json();
    const tour =
      project?.campusTour === "bongsun-v1" && project?.sharedClass === true;
    const photo = project?.campusModel?.frontPhoto;
    const zone: Zone | undefined = project?.zones?.[d.place];
    const ground = tour && isGroundPlan(d);
    if (ground && !d.items.every((item) => onGround(d.place, item)))
      return error("재료의 밑부분이 바닥에 닿도록 놓아 주세요.");
    if (
      !zone?.outline ||
      (!ground &&
        (!d.items.every((t) => fits(zone, t)) ||
          (["x", "y", "w", "h"] as const).some((k) => zone[k] !== d[k])))
    )
      return error("선생님이 정한 구역을 확인해 주세요.", 400);
    if (project?.status !== "open" || (!tour && !photo))
      return error("선생님이 등록한 수업 사진이 필요해요.", 403);
    if ((usage.get(id) ?? 0) >= 2 || (usage.get(code) ?? 0) >= 60)
      return error("오늘의 AI 시안을 모두 사용했어요.", 429);
    for (const k of [id, code]) usage.set(k, (usage.get(k) ?? 0) + 1);
    reserved = true;
    // Only a verified class can select a bundled scene. No path comes from the client.
    const source = tour
      ? sharp(path.join(process.cwd(), "public", sceneUrl(d.place)))
      : sharp(Buffer.from(photo.split(",")[1], "base64"), {
          limitInputPixels: 24000000,
        })
          .rotate()
          .resize(1500, 1200, { fit: "inside", withoutEnlargement: true });
    const original = await source.png().toBuffer({ resolveWithObject: true });
    const { width: W, height: H } = original.info;
    const left = Math.floor(d.x * W),
      top = Math.floor(d.y * H),
      width = Math.floor(d.w * W),
      height = Math.floor(d.h * H);
    // Preserve perspective by showing the model the surroundings at the original aspect ratio.
    const side = tour
      ? Math.max(W, H)
      : Math.max(
          width,
          height,
          Math.min(Math.max(W, H), Math.round(Math.max(width, height) * 1.9)),
        );
    const origin = (pos: number, length: number, extent: number) =>
      Math.max(
        Math.min(0, extent - side),
        Math.min(
          Math.max(0, extent - side),
          Math.round(pos + (length - side) / 2),
        ),
      );
    const ox = origin(left, width, W),
      oy = origin(top, height, H);
    const px = left - ox,
      py = top - oy;
    const crop = await sharp(original.data)
      .extract({
        left: Math.max(0, ox),
        top: Math.max(0, oy),
        width: Math.min(W, side),
        height: Math.min(H, side),
      })
      .extend({
        left: Math.max(0, -ox),
        top: Math.max(0, -oy),
        right: Math.max(0, ox + side - W),
        bottom: Math.max(0, oy + side - H),
        extendWith: "copy",
      })
      .png()
      .toBuffer();
    const scale = 1024 / side;
    const context = await sharp(crop).resize(1024, 1024).png().toBuffer();
    if (!width || !height) return error("사진이 너무 작아요.");
    // Composite at photo resolution for the ground view so clipped trees
    // and their mask share exactly the same silhouette at every edge.
    const raw = {
      width: ground ? width : 1024,
      height: ground ? height : 1024,
      channels: 4 as const,
    };
    let marks: Buffer = Buffer.alloc(raw.width * raw.height * 4);
    // A brush can make hundreds of dabs. Reuse decoded sprites by pixel size
    // and bound temporary memory independently of the number of dabs.
    const sprites = new Map<
      string,
      { data: Buffer; info: { width: number; height: number } }
    >();
    const batch: {
      input: Buffer;
      raw: typeof raw;
      left: number;
      top: number;
    }[] = [];
    const memoryBudget = 16 * 1024 * 1024;
    let spriteBytes = 0,
      batchBytes = 0;
    async function flush() {
      if (!batch.length) return;
      marks = await sharp(marks, { raw }).composite(batch).raw().toBuffer();
      batch.length = 0;
      batchBytes = 0;
    }
    const items = [...d.items].sort(
      (a, b) =>
        Number(isGravel(b.kind)) - Number(isGravel(a.kind)) ||
        (tour ? a.y - b.y : 0),
    );
    for (const item of items) {
      const side = Math.max(
        1,
        Math.round(
          (ground ? groundSize(item) : tour ? itemScale(item) : item.size) *
            Math.min(width, height) *
            (ground ? 1 : scale),
        ),
      );
      const rotation = (item.rotation ?? 0) % 360;
      const spriteKey = item.kind + ":" + side + ":" + rotation;
      let icon = sprites.get(spriteKey);
      if (!icon) {
        const square = await sharp(
          path.join(
            process.cwd(),
            "public",
            ground ? groundAsset(item.kind) : asset(item.kind),
          ),
        )
          .resize(side, side, { fit: "contain", background: "#00000000" })
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        // Fit before rotating, just like the editor's square CSS background.
        icon = rotation
          ? await sharp(square.data, { raw: square.info })
              .rotate(rotation, { background: "#00000000" })
              .raw()
              .toBuffer({ resolveWithObject: true })
          : square;
        if (spriteBytes + icon.data.byteLength > memoryBudget) {
          sprites.clear();
          spriteBytes = 0;
        }
        sprites.set(spriteKey, icon);
        spriteBytes += icon.data.byteLength;
      }
      // Sharp rotates about the square's center. Move the result by the
      // rotated offset to keep the plant base at the student's chosen point.
      const radians = (rotation * Math.PI) / 180;
      const offset = ground ? side * (groundAnchor(item.kind) - 0.5) : 0;
      const cx = ground ? item.x * width : (px + item.x * width) * scale;
      const cy = ground ? item.y * height : (py + item.y * height) * scale;
      batch.push({
        input: icon.data,
        raw: { width: icon.info.width, height: icon.info.height, channels: 4 },
        left: Math.round(cx + Math.sin(radians) * offset - icon.info.width / 2),
        top: Math.round(cy - Math.cos(radians) * offset - icon.info.height / 2),
      });
      batchBytes += icon.data.byteLength;
      if (batch.length >= 192 || batchBytes >= memoryBudget) await flush();
    }
    await flush();
    const alpha = ground
      ? groundAlpha(d, marks, width, height)
      : bedAlpha(d, zone.outline, width, height, W, H);
    const overlay = sharp(marks, { raw });
    if (ground)
      overlay.resize(Math.round(width * scale), Math.round(height * scale));
    const layers = [
      {
        input: await overlay.png().toBuffer(),
        left: ground ? Math.round(px * scale) : 0,
        top: ground ? Math.round(py * scale) : 0,
      },
    ];
    const cutout = Buffer.alloc(width * height * 4, 255);
    for (let i = 0; i < alpha.length; i++)
      cutout[i * 4 + 3] = alpha[i] > 0 ? 255 : 0;
    const mask = await sharp({
      create: {
        width: side,
        height: side,
        channels: 4,
        background: "#ffffffff",
      },
    })
      .composite([
        {
          input: cutout,
          raw: { width, height, channels: 4 },
          left: px,
          top: py,
          blend: "dest-out",
        },
      ])
      .png()
      .toBuffer();
    const maskFile = await sharp(mask).resize(1024, 1024).png().toBuffer();
    const input = await sharp(context).composite(layers).png().toBuffer();
    const form = new FormData();
    form.set(
      "mask",
      new Blob([new Uint8Array(maskFile)], { type: "image/png" }),
      "mask.png",
    );
    form.set("model", "gpt-image-2");
    form.set("quality", "low");
    form.set("size", "1024x1024");
    form.set(
      "image",
      new Blob([new Uint8Array(input)], { type: "image/png" }),
      "garden.png",
    );
    // The image and mask contain every stamp. Keep text concise even for long strokes.
    const kinds = [...new Set(d.items.map((item) => item.kind))];
    const examples = d.items
      .filter((item) => !isGravel(item.kind))
      .slice(0, 12);
    form.set(
      "prompt",
      (tour
        ? "Preserve this exact ground-level school view, camera angle and distance. Respect each plant base and prop location, including on paved areas. Add subtle realistic contact shadows. Match the lighting and depth of the scene. Keep the existing bed border, paving, facade and windows intact. "
        : "Preserve this exact school photograph, camera angle and distance. ") +
        "Work only inside the transparent mask. Blend the pasted plants and props into the scene at the student's chosen locations, angles and relative sizes. Preserve buildings, paths, playgrounds and perspective. No people, text or extra structures. Theme " +
        moods[d.mood] +
        ". Materials: " +
        kinds.map((k) => palette[k][2]).join(", ") +
        "." +
        (kinds.some(isGravel)
          ? " Keep gravel flat beneath all other objects, following the exact painted strokes."
          : "") +
        (examples.length
          ? (ground ? " Example ground contacts" : " Example positions") +
            " in percent from top left: "
          : "") +
        examples
          .map(
            (i) =>
              palette[i.kind][2] +
              " " +
              Math.round(((px + i.x * width) * 100) / side) +
              "," +
              Math.round(((py + i.y * height) * 100) / side),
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
      const message =
        res.status === 401
          ? "AI 인증에 실패했어요. 선생님께 알려 주세요."
          : failure === "insufficient_quota" ||
              failure === "billing_hard_limit_reached"
            ? "AI 사용 한도와 결제 설정을 확인해 주세요."
            : res.status === 403 || failure === "model_not_found"
              ? "AI 이미지 모델 사용 권한을 확인해 주세요."
              : res.status === 429
                ? "AI 요청이 몰렸어요. 잠시 후 다시 시도하세요."
                : "AI 서비스에서 시안을 만들지 못했어요. 응답 " + res.status;
      for (const k of [id, code]) usage.set(k, (usage.get(k) ?? 1) - 1);
      return error(message, 503);
    }
    const output = body.data?.[0]?.b64_json;
    if (!output) throw Error();
    const square = await sharp(Buffer.from(output, "base64"))
      .resize(side, side)
      .png()
      .toBuffer();
    const rgb = await sharp(square)
      .extract({ left: px, top: py, width, height })
      .removeAlpha()
      .toColourspace("srgb")
      .raw()
      .toBuffer();
    const patch = await sharp(rgb, { raw: { width, height, channels: 3 } })
      .joinChannel(alpha, { raw: { width, height, channels: 1 } })
      .png()
      .toBuffer();
    const result = await sharp(original.data)
      .composite([{ input: patch, left, top }])
      .png()
      .toBuffer();
    return new Response(new Uint8Array(result), {
      headers: {
        "Content-Type": "image/png",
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
