import { makeBoseongDraft } from "./scene-packs";
import { reviewGround } from "./layout-ground";
import { analyzeLayout } from "./layout-vision";
import { buildSchoolLayout } from "./layout-draft";
import { MAX_LAYOUT_PHOTOS } from "./school-layout";
import path from "node:path";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { schoolPhotoReferences } from "@/data/school-photo-references";
import { BONGSUN_CAMPUS, type CampusModel } from "./campus-model";
import { tourZones } from "./campus-tour";
import {
  discoverSchoolPhotos,
  type SchoolPhoto,
} from "./school-photo-discovery";
import { locateSchool } from "./school-location";
import type { DirectorySchool } from "./school-index";
import { schoolSatellite } from "./school-satellite";
import { prepareZones, type SchoolDraft } from "./school-draft";
import { surveySchool } from "./school-vision";

async function fitPhoto(buffer: Buffer, limit = 168000) {
  const source = sharp(buffer, { limitInputPixels: 24000000 });
  const meta = await source.metadata();
  if (
    !["jpeg", "webp", "png"].includes(meta.format || "") ||
    !meta.height ||
    !meta.width ||
    meta.width < 180 ||
    meta.height < 75
  )
    return null;
  for (const [width, quality] of [
    [1400, 85],
    [1180, 74],
    [930, 65],
    [750, 55],
  ]) {
    const out = await source
      .clone()
      .rotate()
      .resize({
        width,
        height: Math.round(width * 0.78),
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality })
      .toBuffer();
    if (out.length <= limit)
      return "data:image/jpeg;base64," + out.toString("base64");
  }
  return null;
}
async function evidence(school: DirectorySchool) {
  const ref = schoolPhotoReferences[school.schoolCode];
  const known = ref?.schoolName === school.schoolName;
  const saved = known
    ? readFile(path.join(process.cwd(), "public", ref.url))
        .then(fitPhoto)
        .catch(() => null)
    : null;
  const live = school.homepage
    ? discoverSchoolPhotos(school.homepage, AbortSignal.timeout(21000)).catch(
        () => [],
      )
    : [];
  const [local, found] = await Promise.all([saved, live]);
  const photos: SchoolPhoto[] = [];
  if (local)
    photos.push({
      url: local,
      originalUrl: ref.originalUrl,
      label: "학교 홈페이지 전경 보관본",
    });
  for (const photo of found) {
    if (photos.some((p) => p.originalUrl === photo.originalUrl)) continue;
    const url =
      photo.url.length < 228000
        ? photo.url
        : await fitPhoto(Buffer.from(photo.url.split(",")[1], "base64")).catch(
            () => null,
          );
    if (url) photos.push({ ...photo, url });
  }
  return { photos, local: Boolean(local) };
}
// The following outline was marked on the local, fixed-size Munseong reference
// (the terraced planted slope, not the green playing field in the foreground).
const slope = [
  {
    name: "본관 앞 비탈 화단",
    points: [
      { x: 0.475, y: 0.535 },
      { x: 0.67, y: 0.535 },
      { x: 0.675, y: 0.64 },
      { x: 0.46, y: 0.64 },
    ],
  },
];

export async function makeSchoolDraft(
  school: DirectorySchool,
  onlySources = false,
  photo?: string,
): Promise<SchoolDraft> {
  if (!photo && !onlySources) {
    const prepared = makeBoseongDraft(school);
    if (prepared) return prepared;
  }
  const [{ photos, local }, { location, satellite }] = await Promise.all([
    photo
      ? Promise.resolve({
          photos: [{ url: photo, originalUrl: "", label: "직접 등록한 전경" }],
          local: false,
        })
      : evidence(school),
    locateSchool(school).then(async (location) => ({
      location,
      satellite: location
        ? await schoolSatellite(location.lat, location.lon).catch(() => null)
        : null,
    })),
  ]);
  const preset =
    school.schoolCode === "7402271" &&
    school.schoolName === "봉선중학교" &&
    !photo;
  // Several public angles can supply the same spatial evidence as uploaded
  // photos. Preserve the separately authored Bongsun tour when no files were added.
  const joint = !preset && !onlySources && photos.length > 1;
  let spatial: Awaited<ReturnType<typeof analyzeLayout>> = null;
  if (joint) {
    const set: SchoolPhoto[] = [];
    for (const item of photos) {
      const url =
        item.url.length <= 180000
          ? item.url
          : await fitPhoto(
              Buffer.from(item.url.split(",")[1], "base64"),
              134000,
            ).catch(() => null);
      if (url) set.push({ ...item, url });
    }
    spatial = await analyzeLayout({
      schoolName: school.schoolName,
      region: school.region,
      photos: set.map((p) => p.url),
      satellite: satellite ?? undefined,
    });
    if (spatial) {
      const draft = buildSchoolLayout({
        school,
        location,
        satellite,
        photos: set,
        uploadCount: 0,
        analysis: await reviewGround(
          spatial,
          set.map((p) => p.url),
        ),
      });
      if (draft) return draft;
    }
  }
  const result =
    onlySources || joint || (!photos.length && !satellite)
      ? null
      : await surveySchool({
          schoolName: school.schoolName,
          region: school.region,
          photos: photos.map((p) => p.url),
          satellite: satellite ?? undefined,
        });
  const chosen = result?.photoIndex ?? -1;
  // A rejected arbitrary banner is never automatically sent into a class.
  const photoIndex =
    preset && local
      ? 0
      : chosen >= 0
        ? chosen
        : local || (photo && !result)
          ? 0
          : -1;
  const selected = photos[photoIndex];
  const stored = photoIndex === 0 && local;
  const vision = selected && chosen === photoIndex ? result : null;
  const source =
    photo && selected
      ? "teacher"
      : stored
        ? "stored"
        : selected
          ? "live"
          : "none";
  const { zones: proposed, divided } = prepareZones(vision?.areas ?? []);
  let zones = proposed;
  let zoneMode: SchoolDraft["zoneMode"] = divided
    ? "divided"
    : zones[0].outline
      ? "ai"
      : "manual";
  if (
    stored &&
    school.schoolCode === "7402311" &&
    zones.some((z) => !z.outline)
  ) {
    zones = prepareZones(slope, 4).zones;
    zoneMode = "reference";
  }
  const campus: CampusModel = preset
    ? BONGSUN_CAMPUS
    : {
        id: "school-" + school.schoolCode,
        kind: "generated",
        schoolName: school.schoolName,
        region: school.region,
        floors: vision?.floors ?? 3,
        bays: vision?.bays ?? 10,
        wallColor: vision?.wallColor ?? "#b7876c",
        roofColor: vision?.roofColor ?? "#64867d",
        sourceUrl: school.homepage || undefined,
        frontPhoto: selected?.url,
        survey: {
          groundLine: vision?.groundLine ?? 0.6,
          fieldSide: satellite && vision ? vision.fieldSide : "unknown",
        },
      };
  return {
    school,
    location,
    satellite,
    // Do not show rejected homepage portraits or posters as alternative classroom photos.
    photos: result || joint ? (selected ? [selected] : []) : photos,
    photoIndex: result && selected ? 0 : photoIndex,
    source,
    analyzed: !!(result || spatial),
    photoNote: result?.photoNote ?? spatial?.summary ?? "",
    satelliteNote: satellite
      ? (result?.satelliteNote ?? spatial?.satelliteNote ?? "")
      : "",
    campus,
    zones: preset ? tourZones : zones,
    zoneMode: preset ? "preset" : zoneMode,
  };
}

export async function checkTeacherPhoto(data: string, limit = 168000) {
  if (!/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z\d+/]+=*$/.test(data))
    return null;
  return fitPhoto(
    Buffer.from(data.slice(data.indexOf(",") + 1), "base64"),
    limit,
  ).catch(() => null);
}

// Upload order stays fixed. Append site photographs only in the remaining
// input slots, so an automatic website lookup cannot displace a teacher photo.
export async function surveyWithPhotos(
  school: DirectorySchool,
  uploads: string[],
  manual = false,
): Promise<SchoolDraft | null> {
  if (!manual && uploads.length === 4) {
    const prepared = makeBoseongDraft(school, uploads);
    if (prepared) return prepared;
  }
  const [{ photos: official }, { location, satellite }] = await Promise.all([
    manual || uploads.length >= MAX_LAYOUT_PHOTOS
      ? Promise.resolve({ photos: [] as SchoolPhoto[] })
      : evidence(school),
    locateSchool(school).then(async (location) => ({
      location,
      satellite:
        location && !manual
          ? await schoolSatellite(location.lat, location.lon).catch(() => null)
          : null,
    })),
  ]);
  const photos = uploads.map((url, i) => ({
    url,
    label: "학교 사진 " + (i + 1),
    originalUrl: "",
  }));
  for (const item of official) {
    if (photos.length >= MAX_LAYOUT_PHOTOS) break;
    const url = await fitPhoto(
      Buffer.from(item.url.split(",")[1], "base64"),
      134000,
    ).catch(() => null);
    if (url && !photos.some((p) => p.url === url))
      photos.push({ ...item, url });
  }
  const analysis = manual
    ? null
    : await analyzeLayout({
        schoolName: school.schoolName,
        region: school.region,
        photos: photos.map((p) => p.url),
        satellite: satellite ?? undefined,
      });
  return buildSchoolLayout({
    school,
    location,
    satellite,
    photos,
    uploadCount: uploads.length,
    analysis: analysis
      ? await reviewGround(
          analysis,
          photos.map((p) => p.url),
        )
      : null,
  });
}
