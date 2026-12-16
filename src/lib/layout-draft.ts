import type { LayoutAnalysis } from "./layout-vision";
import type { SchoolLayout } from "./school-layout";
import type { SchoolPhoto } from "./school-photo-discovery";
import { emptyZones, prepareZones, type SchoolDraft } from "./school-draft";
import type { Zone } from "./florist";

type Input = Pick<SchoolDraft, "school" | "satellite" | "location"> & {
  photos: SchoolPhoto[];
  uploadCount: number;
  analysis: LayoutAnalysis | null;
};

// The model sometimes quotes its zero-based input numbers in Korean prose.
// Use the same one-based numbering as the reviewed thumbnails, even after
// excluding a photo. Leave unrelated counts ("사진 3장", "사진 1층") alone.
function displayReferences(note: string, indices: Map<number, number>) {
  const particles = ["과와", "은는", "이가", "을를"];
  return note.replace(
    /사진\s*\d(?!\d|\s*[장층곳개])(?:\s*(?:과|와|,|·|~|-)\s*\d(?!\d|\s*[장층곳개]))*[은는이가을를]?/g,
    (group) => {
      const numbers = group.match(/\d/g)!.map((v) => indices.get(Number(v)));
      if (numbers.some((n) => n === undefined)) return "관련 사진";
      return group.replace(/(\d)([과와은는이가을를]?)/g, (_, digit, suffix) => {
        const n = indices.get(Number(digit))! + 1;
        const pair = suffix && particles.find((p) => p.includes(suffix));
        return (
          String(n) +
          (pair ? pair[[1, 3, 6, 7, 8, 10].includes(n) ? 0 : 1] : suffix)
        );
      });
    },
  );
}

// A slot is a class member's assignment. Every distinct site gets one before
// any large bed is subdivided. A photo can supply evidence to multiple sites.
function slotsFor(
  rooms: { areas: LayoutAnalysis["sites"][number]["areas"] }[],
) {
  const maxima = rooms.map(
    (r) => prepareZones(r.areas).zones.filter((z) => z.outline).length,
  );
  const counts = rooms.map(() => 1);
  for (let i = rooms.length; i < 6; i++) {
    let selected = 0;
    const score = (j: number) =>
      (maxima[j] > counts[j] ? 10 : 0) -
      counts[j] +
      Math.min(maxima[j], 6) / 10;
    for (let j = 1; j < rooms.length; j++)
      if (score(j) > score(selected)) selected = j;
    counts[selected]++;
  }
  return counts;
}

export function buildSchoolLayout({
  school,
  location,
  satellite,
  photos,
  uploadCount,
  analysis,
}: Input): SchoolDraft | null {
  const views: SchoolLayout["views"] = [];
  const indices = new Map<number, number>();
  const excluded: number[] = [],
    uploads: number[] = [],
    sources: { view: number; url: string }[] = [];
  for (const [i, photo] of photos.entries()) {
    const info = analysis?.views.find((v) => v.index === i);
    // Unreviewed public images must never reach student projects.
    if (analysis ? !info?.usable : i >= uploadCount) {
      excluded.push(i + 1);
      continue;
    }
    const view = views.length;
    indices.set(i, view);
    if (i < uploadCount) uploads.push(view);
    else if (photo.originalUrl) sources.push({ view, url: photo.originalUrl });
    views.push({
      image: photo.url,
      note: info?.note || "선생님이 위치를 확인해 주세요.",
      groundLine: info?.groundLine ?? 0.6,
    });
  }
  if (!views.length || (uploadCount > 0 && !uploads.length)) return null;
  const describe = (value: string) => displayReferences(value, indices);
  for (const view of views) view.note = describe(view.note).slice(0, 150);
  const rooms = (analysis?.sites ?? []).flatMap((site) => {
    if (!indices.has(site.photos[0])) return [];
    const ids = [
      ...new Set(
        site.photos.flatMap((i) => (indices.has(i) ? [indices.get(i)!] : [])),
      ),
    ];
    return [{ ...site, photos: ids, note: describe(site.note).slice(0, 160) }];
  });
  // Preserve ambiguous views as editable placeholders. No fabricated landmarks
  // or ground polygons, including when the model is unavailable.
  if (!rooms.length) {
    for (let i = 0; i < Math.min(6, views.length); i++) {
      rooms.push({
        name: "장소 " + (i + 1),
        photos: [i],
        x: 0.2 + 0.3 * (i % 3),
        y: i < 3 ? 0.28 : 0.74,
        certainty: "unknown",
        note: "임시 위치예요. 위치와 관련 사진을 확인해 주세요.",
        areas: [],
      });
    }
  }
  const counts = slotsFor(rooms);
  const zones: Zone[] = [];
  const assignments: number[] = [];
  const sites: SchoolLayout["sites"] = [];
  const blank = emptyZones();
  let divided = false;
  rooms.forEach(({ areas, ...site }, index) => {
    const n = counts[index];
    sites.push(site);
    const part = prepareZones(areas, 1.8, n);
    divided ||= part.divided;
    for (let j = 0; j < n; j++) {
      const area = part.zones[j];
      const name = site.name.slice(0, 25) + (n > 1 ? " " + (j + 1) : "");
      zones.push({ ...(area?.outline ? area : blank[zones.length]), name });
      assignments.push(index);
    }
  });
  return {
    school,
    location,
    satellite,
    photos: [],
    photoIndex: -1,
    source: uploadCount ? "teacher" : "live",
    analyzed: !!analysis,
    satelliteNote: satellite ? describe(analysis?.satelliteNote ?? "") : "",
    photoNote: "",
    spatial: { inputs: photos.length, excluded, uploads, sources },
    campus: {
      kind: "generated",
      id: "school-" + school.schoolCode,
      schoolName: school.schoolName,
      region: school.region,
      sourceUrl: school.homepage || undefined,
      floors: 3,
      bays: 10,
      wallColor: "#aa765d",
      roofColor: "#5b796b",
      survey: { groundLine: 0.6, fieldSide: "unknown" },
      layout: {
        views,
        sites,
        assignments,
        landmarks: analysis?.landmarks ?? [],
        northUp: !!(satellite && analysis?.northUp),
        summary:
          describe(analysis?.summary ?? "").slice(0, 300) ||
          "사진의 위치가 확인되지 않았어요. 배치도에서 장소와 화단을 직접 지정해 주세요.",
      },
    },
    zones,
    zoneMode: analysis ? (divided ? "divided" : "ai") : "manual",
  };
}
