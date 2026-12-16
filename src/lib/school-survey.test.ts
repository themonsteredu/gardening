import { beforeEach, expect, it, vi } from "vitest";
import { parseClassCreation } from "./school-class-validation";
import { overlappingZones, type SchoolDraft } from "./school-draft";
import { getSnapshotSchool } from "./school-index";
import { discoverSchoolPhotos } from "./school-photo-discovery";
import { schoolSatellite } from "./school-satellite";
import { makeSchoolDraft } from "./school-survey";
import { surveySchool, type SurveyAnalysis } from "./school-vision";

vi.mock("./school-photo-discovery", () => ({ discoverSchoolPhotos: vi.fn() }));
vi.mock("./school-satellite", () => ({ schoolSatellite: vi.fn() }));
vi.mock("./school-vision", () => ({ surveySchool: vi.fn() }));

const gwangju = getSnapshotSchool("7402311")!;
const seoul = getSnapshotSchool("7041178")!;
const satellite = {
  image: "data:image/png;base64,iVBORw==",
  url: "https://example.org/map",
  credit: "테스트",
  meters: 400,
  resolution: 10,
};
const photo = {
  url: "data:image/jpeg;base64,/9j/AA==",
  originalUrl: "https://example.org/front.jpg",
  label: "학교 전경",
};
const analysis: SurveyAnalysis = {
  photoIndex: 0,
  floors: 4,
  bays: 12,
  wallColor: "#aa7045",
  roofColor: "#405060",
  groundLine: 0.56,
  fieldSide: "west",
  photoNote: "본관 앞에 긴 화단이 보여요.",
  satelliteNote: "큰 건물 서쪽에 운동장이 보여요.",
  areas: [
    {
      name: "본관 앞 화단",
      points: [
        { x: 0.1, y: 0.6 },
        { x: 0.9, y: 0.6 },
        { x: 0.9, y: 0.8 },
        { x: 0.1, y: 0.8 },
      ],
    },
  ],
};

beforeEach(() => {
  vi.mocked(discoverSchoolPhotos).mockReset().mockResolvedValue([]);
  vi.mocked(schoolSatellite).mockReset().mockResolvedValue(null);
  vi.mocked(surveySchool).mockReset().mockResolvedValue(null);
});

function checkClass({ campus, zones }: SchoolDraft) {
  expect(zones.every((zone) => zone.outline)).toBe(true);
  expect(overlappingZones(zones)).toBe(false);
  const parsed = parseClassCreation({ campus, zones, className: "2학년 3반" });
  expect(parsed.zones).toHaveLength(6);
  expect(parsed.campus.frontPhoto).toBe(campus.frontPhoto);
}

it("keeps Gwangju Munseong's local photo and valid slope zones when online sources and AI are unavailable", async () => {
  vi.mocked(discoverSchoolPhotos).mockRejectedValue(new Error("unavailable"));
  vi.mocked(schoolSatellite).mockRejectedValue(new Error("timeout"));
  const draft = await makeSchoolDraft(gwangju);
  expect(schoolSatellite).toHaveBeenCalledWith(35.119913, 126.905421);
  expect(draft).toMatchObject({
    source: "stored",
    photoIndex: 0,
    zoneMode: "reference",
    analyzed: false,
    satellite: null,
    satelliteNote: "",
    campus: {
      id: "school-7402311",
      kind: "generated",
      schoolName: "문성중학교",
      survey: { fieldSide: "unknown" },
    },
  });
  expect(draft.campus.frontPhoto).toMatch(/^data:image\/jpeg;base64,/);
  expect(draft.campus.frontPhoto).toBe(draft.photos[0].url);
  checkClass(draft);
});

it("does not borrow a reference or invent planting zones for the Seoul namesake with no imagery", async () => {
  const draft = await makeSchoolDraft(seoul);
  expect(schoolSatellite).toHaveBeenCalledWith(37.475468, 126.908494);
  expect(surveySchool).not.toHaveBeenCalled();
  expect(draft).toMatchObject({
    source: "none",
    photoIndex: -1,
    photos: [],
    zoneMode: "manual",
    analyzed: false,
    campus: {
      id: "school-7041178",
      kind: "generated",
      schoolName: "문성중학교",
    },
  });
  expect(draft.campus.frontPhoto).toBeUndefined();
  expect(draft.zones.some((z) => z.outline)).toBe(false);
});

it("uses the selected exterior and satellite together, subdividing only within the proposed bed", async () => {
  vi.mocked(discoverSchoolPhotos).mockResolvedValue([photo]);
  vi.mocked(schoolSatellite).mockResolvedValue(satellite);
  vi.mocked(surveySchool).mockResolvedValue(analysis);
  const draft = await makeSchoolDraft(seoul);
  expect(discoverSchoolPhotos).toHaveBeenCalledWith(
    seoul.homepage,
    expect.any(AbortSignal),
  );
  expect(surveySchool).toHaveBeenCalledWith({
    schoolName: seoul.schoolName,
    region: seoul.region,
    photos: [photo.url],
    satellite,
  });
  expect(draft).toMatchObject({
    analyzed: true,
    source: "live",
    zoneMode: "divided",
    satelliteNote: analysis.satelliteNote,
    campus: {
      frontPhoto: photo.url,
      floors: 4,
      bays: 12,
      survey: { groundLine: 0.56, fieldSide: "west" },
    },
  });
  checkClass(draft);
  for (const z of draft.zones) {
    expect(z.x).toBeGreaterThanOrEqual(0.1);
    expect(z.x + z.w).toBeLessThanOrEqual(0.900001);
    expect(z.y).toBeGreaterThanOrEqual(0.6);
    expect(z.y + z.h).toBeLessThanOrEqual(0.800001);
  }
});

it("keeps a rejected homepage candidate out of the class even if satellite evidence exists", async () => {
  vi.mocked(discoverSchoolPhotos).mockResolvedValue([photo]);
  vi.mocked(schoolSatellite).mockResolvedValue(satellite);
  vi.mocked(surveySchool).mockResolvedValue({
    ...analysis,
    photoIndex: -1,
    areas: [],
    photoNote: "전경이 보이지 않아요.",
  });
  const draft = await makeSchoolDraft(seoul);
  expect(draft.source).toBe("none");
  expect(draft.photos).toEqual([]);
  expect(draft.campus.frontPhoto).toBeUndefined();
  expect(draft.zoneMode).toBe("manual");
  expect(draft.satelliteNote).toBe(analysis.satelliteNote);
});

it("allows source review without a model call, and does not reuse the saved slope on a teacher's replacement", async () => {
  const review = await makeSchoolDraft(gwangju, true);
  expect(review.source).toBe("stored");
  expect(surveySchool).not.toHaveBeenCalled();
  vi.mocked(discoverSchoolPhotos).mockClear();
  const replacement = await makeSchoolDraft(gwangju, false, photo.url);
  expect(discoverSchoolPhotos).not.toHaveBeenCalled();
  expect(replacement.source).toBe("teacher");
  expect(replacement.campus.frontPhoto).toBe(photo.url);
  expect(replacement.zoneMode).toBe("manual");
  expect(replacement.zones.some((z) => z.outline)).toBe(false);
});
