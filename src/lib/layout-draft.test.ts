import { it, expect, vi, beforeEach } from "vitest";
import { buildSchoolLayout } from "./layout-draft";
import { layoutOverlap, layoutReady, zonePhoto } from "./school-layout";
import { parseClassCreation } from "./school-class-validation";
import { type LayoutAnalysis, analyzeLayout } from "./layout-vision";
import { surveyWithPhotos, makeSchoolDraft } from "./school-survey";
import { discoverSchoolPhotos } from "./school-photo-discovery";
import { schoolSatellite } from "./school-satellite";
import { getSnapshotSchool } from "./school-index";
vi.mock("./layout-vision", () => ({ analyzeLayout: vi.fn() }));
vi.mock("./school-satellite", () => ({ schoolSatellite: vi.fn() }));
vi.mock("./school-photo-discovery", () => ({ discoverSchoolPhotos: vi.fn() }));
const school = getSnapshotSchool("7041178")!;
const photos = [0, 1, 2, 3].map((i) => ({
  url:
    "data:image/jpeg;base64," +
    Buffer.from([255, 216, 255, i]).toString("base64"),
  originalUrl: "",
  label: "사진",
}));
const points = [
  { x: 0.12, y: 0.54 },
  { x: 0.9, y: 0.54 },
  { x: 0.9, y: 0.92 },
  { x: 0.12, y: 0.92 },
];
const analysis: LayoutAnalysis = {
  summary: "본관을 중심으로 양쪽 통로가 연결돼요.",
  northUp: false,
  satelliteNote: "",
  views: photos.map((_, index) => ({
    index,
    groundLine: 0.45,
    note: "본관 끝",
    usable: index !== 1,
  })),
  landmarks: [
    { name: "본관", kind: "building", x: 0.5, y: 0.4, w: 0.33, h: 0.15 },
  ],
  sites: [
    {
      name: "앞뜰",
      photos: [2, 0],
      x: 0.24,
      y: 0.72,
      certainty: "matched",
      note: "계단이 이어져요.",
      areas: [{ name: "앞뜰 화단", points }],
    },
    {
      name: "뒤뜰",
      photos: [3],
      x: 0.6,
      y: 0.18,
      certainty: "unknown",
      note: "확인할 곳",
      areas: [{ name: "뒤쪽 화단", points }],
    },
  ],
};
const inputs = {
  school,
  photos,
  uploadCount: 4,
  location: null,
  satellite: null,
  analysis,
};
beforeEach(() => {
  vi.mocked(discoverSchoolPhotos).mockReset().mockResolvedValue([]);
  vi.mocked(schoolSatellite).mockReset().mockResolvedValue(null);
  vi.mocked(analyzeLayout).mockReset().mockResolvedValue(analysis);
});
it("preserves every usable angle and keeps all six polygon coordinates local to the correct site", async () => {
  const draft = await surveyWithPhotos(
    school,
    photos.map((p) => p.url),
  );
  expect(vi.mocked(analyzeLayout).mock.calls[0][0].photos).toEqual(
    photos.map((p) => p.url),
  );
  expect(analyzeLayout).toHaveBeenCalledTimes(1);
  const { campus, zones, spatial } = draft!;
  const layout = campus.layout!;
  expect(spatial?.excluded).toEqual([2]);
  expect(layout.views.map((p) => p.image)).toEqual([
    photos[0].url,
    photos[2].url,
    photos[3].url,
  ]);
  expect(layout.sites[0].photos).toEqual([1, 0]);
  expect(layout.assignments).toEqual([0, 0, 0, 1, 1, 1]);
  expect(zonePhoto(campus, 1)).toEqual(photos[2].url);
  expect(zonePhoto(campus, 4)).toEqual(photos[3].url);
  expect(layoutReady(layout, zones)).toBe(true);
  const project = parseClassCreation({ campus, zones, className: "1반" });
  expect(project.campus.layout?.sites).toHaveLength(2);
  expect(JSON.stringify(project)).not.toContain(photos[1].url);
  expect(layoutOverlap(layout, [zones[0], zones[0], ...zones.slice(2)])).toBe(
    true,
  );
});
it("does not silently remap a polygon when its editing photo is excluded", () => {
  const result = buildSchoolLayout({
    ...inputs,
    analysis: {
      ...analysis,
      sites: [{ ...analysis.sites[0], photos: [1, 2] }, analysis.sites[1]],
    },
  });
  expect(result?.campus.layout?.sites.map((s) => s.name)).toEqual(["뒤뜰"]);
  expect(zonePhoto(result?.campus, 0)).toEqual(photos[3].url);
});
it("numbers references like the reviewed thumbnails and labels each class zone by site", () => {
  const draft = buildSchoolLayout({
    ...inputs,
    analysis: {
      ...analysis,
      summary: "사진 0과 2는 앞뜰, 사진 3은 뒤뜰입니다. 사진 3장을 확인했어요.",
      sites: analysis.sites.map((site) => ({
        ...site,
        note: "사진 2~3의 화단을 비교해요.",
        areas: [{ name: "화단", points }],
      })),
    },
  })!;
  const layout = draft.campus.layout!;
  expect(layout.summary).toBe(
    "사진 1과 2는 앞뜰, 사진 3은 뒤뜰입니다. 사진 3장을 확인했어요.",
  );
  expect(layout.sites[0].note).toBe("사진 2~3의 화단을 비교해요.");
  expect(draft.zones.map((z) => z.name)).toEqual([
    "앞뜰 1",
    "앞뜰 2",
    "앞뜰 3",
    "뒤뜰 1",
    "뒤뜰 2",
    "뒤뜰 3",
  ]);
});
it("keeps connected photo pairs readable after converting from zero-based numbers", () => {
  const result = buildSchoolLayout({
    ...inputs,
    analysis: {
      ...analysis,
      views: analysis.views.map((v) => ({ ...v, usable: true })),
      summary: "사진 2와 3은 같은 곳이고 사진 0과 1은 별개예요.",
    },
  });
  expect(result?.campus.layout?.summary).toBe(
    "사진 3과 4는 같은 곳이고 사진 1과 2는 별개예요.",
  );
});
it("requires teacher confirmation when the grouping model fails; no fake grounds or buildings", () => {
  const result = buildSchoolLayout({ ...inputs, analysis: null })!;
  expect(result.analyzed).toBe(false);
  expect(
    result.campus.layout?.sites.every((s) => s.certainty === "unknown"),
  ).toBe(true);
  expect(result.campus.layout?.landmarks).toEqual([]);
  expect(result.zones.every((z) => !z.outline)).toBe(true);
  expect(() =>
    parseClassCreation({
      campus: result.campus,
      zones: result.zones,
      className: "1반",
    }),
  ).toThrow();
});
it("rejects invalid photo references and unmapped zones", () => {
  const { campus, zones } = buildSchoolLayout(inputs)!;
  const layout = campus.layout!;
  for (const patch of [
    { assignments: [1, 1, 1, 2, 2, 2] },
    { assignments: [0, 0, 0, 0, 0, 0] },
    { sites: [{ ...layout.sites[0], photos: [8] }, layout.sites[1]] },
  ]) {
    expect(() =>
      parseClassCreation({
        campus: { ...campus, layout: { ...layout, ...patch } },
        zones,
        className: "1반",
      }),
    ).toThrow();
  }
});
it("also joins multiple public school views in one inference", async () => {
  vi.mocked(discoverSchoolPhotos).mockResolvedValue(
    photos.map((p, i) => ({ ...p, originalUrl: "https://example.org/" + i })),
  );
  const draft = await makeSchoolDraft(school);
  expect(draft.campus.layout?.sites).toHaveLength(2);
  expect(draft.spatial?.sources).toHaveLength(3);
  expect(draft.spatial?.uploads).toEqual([]);
});
