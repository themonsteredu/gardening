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

async function fitPhoto(buffer: Buffer) {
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
    if (out.length <= 168000)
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
  const result =
    onlySources || (!photos.length && !satellite)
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
    photos: result ? (selected ? [selected] : []) : photos,
    photoIndex: result && selected ? 0 : photoIndex,
    source,
    analyzed: !!result,
    photoNote: result?.photoNote ?? "",
    satelliteNote: satellite ? (result?.satelliteNote ?? "") : "",
    campus,
    zones: preset ? tourZones : zones,
    zoneMode: preset ? "preset" : zoneMode,
  };
}

export async function checkTeacherPhoto(data: string) {
  if (!/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z\d+/]+=*$/.test(data))
    return null;
  return fitPhoto(
    Buffer.from(data.slice(data.indexOf(",") + 1), "base64"),
  ).catch(() => null);
}
