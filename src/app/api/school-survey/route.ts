import { z } from "zod";
import { getDirectorySchool } from "@/lib/school-directory";
import { MAX_LAYOUT_PHOTOS } from "@/lib/school-layout";
import {
  makeSchoolDraft,
  checkTeacherPhoto,
  surveyWithPhotos,
} from "@/lib/school-survey";
import type { SchoolDraft } from "@/lib/school-draft";
export const runtime = "nodejs";
export const maxDuration = 100;

const input = z
  .strictObject({
    schoolName: z.string().trim().min(2).max(60),
    schoolCode: z.string().regex(/^\d{7}$/),
    sourcesOnly: z.boolean().optional(),
    photo: z.string().min(80).max(230000).optional(),
    photos: z
      .array(z.string().min(80).max(230000))
      .min(1)
      .max(MAX_LAYOUT_PHOTOS)
      .optional(),
    manual: z.boolean().optional(),
  })
  .refine(
    (v) =>
      !(v.photos && v.photo) &&
      !(v.sourcesOnly && (v.photos || v.photo)) &&
      (!v.manual || !!v.photos),
  );
const recent = new Map<
  string,
  { expires: number; work: Promise<SchoolDraft> }
>();
const counts = new Map<string, number[]>();
const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function accept(address: string) {
  const now = Date.now();
  const hits = (counts.get(address) ?? []).filter((time) => now - time < 60000);
  if (hits.length >= 12) return false;
  if (counts.size >= 512) counts.delete(counts.keys().next().value!);
  counts.set(address, [...hits, now]);
  return true;
}
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (
    (origin &&
      URL.parse(origin)?.host !==
        (request.headers.get("host") || new URL(request.url).host)) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return reply({ error: "수업 준비 화면에서 다시 시작해 주세요." }, 403);
  if (
    !request.headers.get("content-type")?.startsWith("application/json") ||
    Number(request.headers.get("content-length") || 0) > 2310000
  )
    return reply({ error: "입력 크기를 확인해 주세요." }, 400);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return reply({ error: "목록에서 학교를 다시 선택해 주세요." }, 400);
  const { schoolName, schoolCode, sourcesOnly, photo, photos, manual } =
    parsed.data;
  const school = await getDirectorySchool(schoolCode, schoolName).catch(
    () => null,
  );
  if (!school)
    return reply(
      {
        error: "학교 정보를 확인하지 못했어요. 학교명과 주소를 확인해 주세요.",
      },
      404,
    );
  const key = schoolCode + (sourcesOnly ? "-sources" : "-draft");
  try {
    const cached = recent.get(key);
    if (!photos && !photo && cached && cached.expires > Date.now())
      return reply(await cached.work);
    if (!accept(request.headers.get("x-real-ip") || "local"))
      return reply(
        { error: "학교 조회가 많아요. 1분 뒤에 다시 시도해 주세요." },
        429,
      );
    if (photos) {
      const prepared: string[] = [];
      for (const [index, raw] of photos.entries()) {
        const picture = await checkTeacherPhoto(raw, 134000);
        if (!picture)
          return reply(
            {
              error:
                index +
                1 +
                "번째 사진을 읽을 수 없어요. 가로 180px 이상인 JPG, PNG, WebP 사진을 올려 주세요.",
            },
            400,
          );
        prepared.push(picture);
      }
      const draft = await surveyWithPhotos(school, prepared, manual);
      if (!draft)
        return reply(
          {
            error:
              "올린 사진에서 학교 공간을 확인하지 못했어요. 사람이 나오지 않는 건물과 화단 사진을 추가해 주세요.",
          },
          422,
        );
      return reply(draft);
    }
    if (photo) {
      const prepared = await checkTeacherPhoto(photo);
      if (!prepared) return reply({ error: "전경 사진을 확인해 주세요." }, 400);
      return reply(await makeSchoolDraft(school, false, prepared));
    }
    if (recent.size >= 24) recent.delete(recent.keys().next().value!);
    const entry = {
      expires: Date.now() + 60000,
      work: makeSchoolDraft(school, sourcesOnly),
    };
    recent.set(key, entry);
    const data = await entry.work;
    if (data.analyzed && data.satellite && data.photos.length)
      entry.expires = Date.now() + 1800000;
    else recent.delete(key);
    return reply(data);
  } catch {
    if (!photos && !photo) recent.delete(key);
    return reply(
      { error: "학교를 준비하지 못했어요. 잠시 후 다시 시도해 주세요." },
      503,
    );
  }
}
