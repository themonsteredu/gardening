import { classCodePattern } from "@/lib/class-code";
import { isGardenScene } from "@/lib/scene-packs";
import sharp from "sharp";
import { zonePhoto } from "@/lib/school-layout";
import path from "node:path";
import { z } from "zod";
import {
  prepareLayout,
  applyGardenLighting,
  onFullPhoto,
  photoLayer,
} from "@/lib/garden-relight";
import {
  gardenBodyLimit,
  ownsGardenZone,
  readSchoolClass,
} from "@/lib/school-class-server";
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
  isGravel,
  isTree,
  moods,
  palette,
  sizeLimit,
} from "@/lib/florist";

export const maxDuration = 120;
const schema = z.object({
  code: z.string().regex(classCodePattern),
  session: z.string().uuid(),
  editKey: z.string().regex(/^[0-9a-f]{64}$/).optional(),
  plan: design,
});
const usage = new Map<string, number>();
const error = (message: string, status = 400) =>
  Response.json({ error: message }, { status });
function bedAlpha(
  d: Plan,
  outline: NonNullable<Zone["outline"]>,
  width: number,
  height: number,
  W: number,
  H: number,
  fullFrame = false,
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
  const stride = fullFrame ? W : width;
  const origin = fullFrame ? Math.floor(d.y * H) * W + Math.floor(d.x * W) : 0;
  const alpha = Buffer.alloc(fullFrame ? W * H : width * height);

  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let dist = edge;
      for (const line of edges)
        dist = Math.min(dist, sign * line(x + 0.5, y + 0.5) - 0.71);
      const t = Math.max(0, dist / edge),
        i = origin + y * stride + x;
      alpha[i] = Math.round(255 * t * t * (3 - 2 * t));
    }

  return alpha;
}

// Use the same byte budget as class submissions, including chunked requests.
async function parseRequest(req: Request) {
  if (Number(req.headers.get("content-length")) > gardenBodyLimit) return null;
  const reader = req.body?.getReader();
  if (!reader) return schema.safeParse(null);
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > gardenBodyLimit) {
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
    return error("AI 연결 설정이 필요해요. 선생님께 알려 주세요.", 503);
  const parsed = await parseRequest(req);
  if (!parsed) return error("설계가 너무 커요.", 413);
  if (!parsed.success || !parsed.data.plan.items.length)
    return error("정원에 재료를 놓아 주세요.");
  const { code, session, editKey, plan: d } = parsed.data;
  const id = code + ":" + session + (editKey ? ":" + d.place : "");
  let reserved = false;
  try {
    const { project } = await (await readSchoolClass(code, req)).json();
    const tour =
      project?.campusTour === "bongsun-v1" && project?.sharedClass === true;
    const photo = zonePhoto(project?.campusModel, d.place);
    const zone: Zone | undefined = project?.zones?.[d.place];
    const ground = tour && isGroundPlan(d);
    if (ground && !d.items.every((item) => onGround(d.place, item)))
      return error("재료의 밑부분이 바닥에 닿도록 놓아 주세요.");
    if (
      !zone?.outline ||
      (tour && d.items.some((t) => t.size > sizeLimit(t.kind) / 100)) ||
      (!ground &&
        (!d.items.every((t) => fits(zone, t, isGardenScene(photo))) ||
          (["x", "y", "w", "h"] as const).some((k) => zone[k] !== d[k])))
    )
      return error("선생님이 정한 구역을 확인해 주세요.", 400);
    if (project?.status !== "open" || (!tour && !photo))
      return error("선생님이 등록한 수업 사진이 필요해요.", 403);
    // Keep the original two previews for practice. Only students who own a
    // classroom bed can use separate allowances for each of their beds.
    if (
      editKey &&
      (!project.sharedClass || !(await ownsGardenZone(code, editKey, d.place)))
    )
      return error("내가 맡은 구역을 확인해 주세요.", 403);
    if ((usage.get(code) ?? 0) >= 60)
      return error(
        "우리 반의 AI 시안 횟수를 모두 썼어요. 선생님께 알려 주세요.",
        429,
      );
    if ((usage.get(id) ?? 0) >= 2)
      return error(
        editKey ? "이 구역의 AI 시안 횟수를 모두 썼어요." : "AI 시안 횟수를 모두 썼어요.",
        429,
      );
    for (const k of [id, code]) usage.set(k, (usage.get(k) ?? 0) + 1);
    reserved = true;
    // Only a verified class can select a bundled scene. No path comes from the client.
    const source = tour
      ? sharp(path.join(process.cwd(), "public", sceneUrl(d.place)))
      : isGardenScene(photo)
        ? sharp(path.join(process.cwd(), "public", photo!))
        : sharp(Buffer.from(photo!.split(",")[1], "base64"), {
            limitInputPixels: 24000000,
          })
            .rotate()
            .resize(1500, 1200, { fit: "inside", withoutEnlargement: true });
    const original = await source.png().toBuffer({ resolveWithObject: true });
    const { width: W, height: H } = original.info;
    const rootedPhoto =
      !tour &&
      isGardenScene(photo) &&
      d.items.some((item) => isTree(item.kind));
    const drawing = rootedPhoto ? onFullPhoto(d, W, H) : d;
    const left = Math.floor(drawing.x * W),
      top = Math.floor(drawing.y * H),
      width = Math.floor(drawing.w * W),
      height = Math.floor(drawing.h * H);
    const soil = ground
      ? undefined
      : bedAlpha(
          d,
          zone.outline,
          Math.floor(d.w * W),
          Math.floor(d.h * H),
          W,
          H,
          rootedPhoto,
        );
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
    if (!width || !height) return error("사진이 너무 작아요.");
    // Use native pixel coordinates throughout. Only the request sent to the
    // image service is scaled, after the layers are aligned.
    const raw = { width, height, channels: 4 as const };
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
    const items = [...drawing.items].sort(
      (a, b) =>
        Number(isGravel(b.kind)) - Number(isGravel(a.kind)) ||
        (tour ? a.y - b.y : 0),
    );
    for (const item of items) {
      const rootedTree = rootedPhoto && isTree(item.kind);
      const side = Math.max(
        1,
        Math.round(
          (ground ? groundSize(item) : tour ? itemScale(item) : item.size) *
            Math.min(width, height),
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
            ground || rootedTree ? groundAsset(item.kind) : asset(item.kind),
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
      const offset =
        ground || rootedTree ? side * (groundAnchor(item.kind) - 0.5) : 0;
      const cx = item.x * width;
      const cy = item.y * height;
      const x = Math.round(
        cx + Math.sin(radians) * offset - icon.info.width / 2,
      );
      const y = Math.round(
        cy - Math.cos(radians) * offset - icon.info.height / 2,
      );
      const layer = rootedPhoto
        ? photoLayer(icon, x, y, width, height, rootedTree ? undefined : soil)
        : {
            input: icon.data,
            raw: {
              width: icon.info.width,
              height: icon.info.height,
              channels: 4 as const,
            },
            left: x,
            top: y,
          };
      if (!layer) continue;
      batch.push(layer);
      batchBytes += layer.input.byteLength;
      if (batch.length >= 192 || batchBytes >= memoryBudget) await flush();
    }
    await flush();
    const base = await sharp(original.data)
      .extract({ left, top, width, height })
      .removeAlpha()
      .toColourspace("srgb")
      .raw()
      .toBuffer();
    const layout = prepareLayout(
      drawing,
      base,
      marks,
      width,
      height,
      tour,
      ground,
      soil,
      rootedPhoto,
    );
    const cutout = Buffer.alloc(width * height * 4, 255);
    for (let i = 0; i < layout.coverage.length; i++)
      cutout[i * 4 + 3] = layout.coverage[i] ? 255 : 0;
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
    const aligned = await sharp(crop)
      .composite([
        {
          input: layout.rgb,
          raw: { width, height, channels: 3 },
          left: px,
          top: py,
        },
      ])
      .png()
      .toBuffer();
    const input = await sharp(aligned).resize(1024, 1024).png().toBuffer();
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
    const counts = new Map<number, number>();
    for (const item of d.items)
      counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
    const materials = Array.from(counts, ([k, n]) =>
      isGravel(k)
        ? "fine pale pebble gravel along the exact painted path"
        : n + " × " + palette[k][2],
    );
    const anchors = drawing.items
      .filter((i) => !isGravel(i.kind))
      .slice(0, 12)
      .map(
        (i) =>
          palette[i.kind][2] +
          (rootedPhoto && isTree(i.kind) ? " base" : "") +
          " (" +
          (((px + i.x * width) * 100) / side).toFixed(1) +
          "," +
          (((py + i.y * height) * 100) / side).toFixed(1) +
          ")",
      );
    form.set(
      "prompt",
      [
        "Photographic relighting of the existing " +
          (tour ? "ground-level school courtyard." : "school garden."),
        "Keep camera, framing, surroundings and every object exactly as supplied. Harmonize daylight, ambient colour, highlights and natural contact shadows only within the mask.",
        "Preserve each silhouette, angle, size and position. Keep every trunk separate even where foliage overlaps. Do not redraw, merge or add objects, grass, people, text or edging.",
        "Materials: " + materials.join(", ") + ".",
        counts.has(18)
          ? "Maintain the fine gravel grain, original path width and endpoints. No large stones or boulders."
          : "",
        anchors.length
          ? "Reference " +
            (ground
              ? "bases"
              : rootedPhoto
                ? "tree bases and other material centers"
                : "centers") +
            " (% from upper left): " +
            anchors.join("; ") +
            "."
          : "",
        "Design intent: " + moods[d.mood] + ".",
      ]
        .filter(Boolean)
        .join(" "),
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
    const patch = await applyGardenLighting(layout, rgb);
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
      "AI 시안을 만들지 못했어요. 잠시 후 다시 시도해 주세요.",
      503,
    );
  }
}
