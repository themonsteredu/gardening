import { afterEach, expect, it, vi } from "vitest";
import { analyzeLayout, type LayoutAnalysis } from "./layout-vision";

const scene = {
  schoolName: "늘빛초등학교",
  region: "전남",
  photos: [
    "data:image/jpeg;base64,/9j/AA==",
    "data:image/webp;base64,UklGRg==",
    "data:image/png;base64,iVBORw==",
    "data:image/jpeg;base64,/9j/BA==",
  ],
  satellite: {
    image: "data:image/png;base64,iVBPQQ==",
    meters: 400,
    resolution: 10,
  },
};
const analysis: LayoutAnalysis = {
  views: [
    { index: 0, note: "학교 전경", groundLine: 0.55, usable: true },
    { index: 1, note: "계단과 녹색 지붕", groundLine: 0.48, usable: true },
    { index: 2, note: "계단 옆 화단", groundLine: 0.35, usable: true },
    { index: 3, note: "담장 안쪽", groundLine: 0.65, usable: true },
  ],
  satelliteNote: "건물 아래에 넓은 공터가 보여요.",
  northUp: true,
  landmarks: [
    { name: "본관", kind: "building", x: 0.5, y: 0.3, w: 0.6, h: 0.2 },
    { name: "운동장", kind: "field", x: 0.48, y: 0.68, w: 0.56, h: 0.24 },
  ],
  sites: [
    {
      name: "계단 옆",
      photos: [2, 1, 0],
      x: 0.25,
      y: 0.44,
      certainty: "matched",
      note: "같은 지붕의 끝과 계단이 보여요.",
      areas: [
        {
          name: "입구 화단",
          points: [
            { x: 0.34, y: 0.51 },
            { x: 0.72, y: 0.51 },
            { x: 0.74, y: 0.87 },
            { x: 0.35, y: 0.9 },
          ],
        },
      ],
    },
    {
      name: "담장 안",
      photos: [3],
      x: 0.83,
      y: 0.65,
      certainty: "unknown",
      note: "학교 안에서 위치를 확인해 주세요.",
      areas: [],
    },
  ],
  summary:
    "계단 옆 화단을 세 방향에서 확인했어요. 담장 위치는 확인이 필요해요.",
};
function mock(result: unknown) {
  const response = {
    status: "completed",
    output: [
      { type: "reasoning" },
      {
        type: "message",
        content: [{ type: "output_text", text: JSON.stringify(result) }],
      },
    ],
  };
  const fetch = vi
    .fn<(url: string, init: RequestInit) => Promise<Response>>()
    .mockImplementation(async () => Response.json(response));
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("OPENAI_API_KEY", "mock-secret");
  return fetch;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("sends all views once in their original order and keeps multiple sites and angles", async () => {
  const fetch = mock(analysis);
  expect(await analyzeLayout(scene)).toEqual(analysis);
  expect(fetch).toHaveBeenCalledOnce();
  const [url, init] = fetch.mock.calls[0];
  expect(url).toBe("https://api.openai.com/v1/responses");
  expect(init.signal).toBeInstanceOf(AbortSignal);
  const request = JSON.parse(String(init.body));
  expect(request).toMatchObject({
    store: false,
    text: { format: { type: "json_schema", strict: true } },
  });
  expect(String(init.body)).not.toContain("mock-secret");
  expect(request.tools).toBeUndefined();
  const content = request.input[0].content;
  expect(
    content.flatMap((b: { image_url?: string }) =>
      b.image_url ? [b.image_url] : [],
    ),
  ).toEqual([...scene.photos, scene.satellite.image]);
  expect(content[1].text).toContain("사진 0");
  expect(content[7].text).toContain("사진 3");
  expect(content[9].text).toContain("400m");
  expect(content[9].text).toContain("10m");
  const schema = request.text.format.schema;
  expect(schema.required.sort()).toEqual(Object.keys(analysis).sort());
  expect(schema.additionalProperties).toBe(false);
  expect(
    schema.properties.sites.items.properties.areas.items.properties.points.items
      .additionalProperties,
  ).toBe(false);
});
it("preserves original photo IDs for non-sequential inputs and allows ten photos", async () => {
  const views = Array.from({ length: 10 }, (_, index) => ({
    ...analysis.views[0],
    index,
  }));
  const photos = views.map((_, i) => scene.photos[i % scene.photos.length]);
  const site = { ...analysis.sites[0], photos: [9, 4, 7] };
  mock({ ...analysis, views: [...views].reverse(), sites: [site] });
  expect(
    await analyzeLayout({ ...scene, photos, satellite: undefined }),
  ).toMatchObject({
    views,
    sites: [site],
    northUp: false,
    satelliteNote: "",
  });
});
it("does not reattach polygons to a different camera if their anchor is missing or rejected", async () => {
  const views = analysis.views.map((v) => ({ ...v, usable: v.index !== 2 }));
  const site = analysis.sites[1];
  mock({
    ...analysis,
    views,
    sites: [
      analysis.sites[0],
      { ...analysis.sites[0], photos: [6, 1] },
      { ...site, photos: [3, 2, 3, 5], certainty: "matched" },
    ],
  });
  expect((await analyzeLayout(scene))?.sites).toEqual([
    { ...site, certainty: "estimated" },
  ]);
});
it("keeps uncertain and unavailable locations explicit", async () => {
  const views = analysis.views.map((v) => ({ ...v, usable: false }));
  mock({ ...analysis, views });
  expect(await analyzeLayout(scene)).toMatchObject({ views, sites: [] });
  mock({ ...analysis, views: [views[0], views[0]] });
  expect(await analyzeLayout(scene)).toBeNull();
  mock({ ...analysis, views: [{ ...views[0], index: 4 }] });
  expect(await analyzeLayout(scene)).toBeNull();
  mock({ ...analysis, sites: [{ ...analysis.sites[0], y: 1.2 }] });
  expect(await analyzeLayout(scene)).toBeNull();
});
it("skips unsupported or unbounded images, browser calls and missing credentials", async () => {
  const fetch = mock(analysis);
  expect(await analyzeLayout({ ...scene, photos: [] })).toBeNull();
  expect(
    await analyzeLayout({ ...scene, photos: Array(11).fill(scene.photos[0]) }),
  ).toBeNull();
  expect(
    await analyzeLayout({
      ...scene,
      photos: ["https://invalid.example/photo.png"],
    }),
  ).toBeNull();
  expect(
    await analyzeLayout({
      ...scene,
      satellite: { ...scene.satellite, resolution: 0 },
    }),
  ).toBeNull();
  vi.stubGlobal("window", {});
  expect(await analyzeLayout(scene)).toBeNull();
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("OPENAI_API_KEY", undefined);
  expect(await analyzeLayout(scene)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});
it("treats incomplete, refused, malformed or failed responses as unavailable", async () => {
  const fetch = mock(analysis);
  fetch.mockResolvedValueOnce(
    Response.json({ status: "incomplete", output: [] }),
  );
  expect(await analyzeLayout(scene)).toBeNull();
  fetch.mockResolvedValueOnce(
    Response.json({
      status: "completed",
      output: [{ type: "message", content: [{ type: "refusal" }] }],
    }),
  );
  expect(await analyzeLayout(scene)).toBeNull();
  fetch.mockResolvedValueOnce(
    Response.json({
      status: "completed",
      output: [
        { type: "message", content: [{ type: "output_text", text: "{}" }] },
      ],
    }),
  );
  expect(await analyzeLayout(scene)).toBeNull();
  fetch.mockResolvedValueOnce(new Response("", { status: 429 }));
  expect(await analyzeLayout(scene)).toBeNull();
  fetch.mockRejectedValueOnce(new Error("timeout"));
  expect(await analyzeLayout(scene)).toBeNull();
});

it("keeps distinct planting sites in the same wide photo and a separate reference map", async () => {
  const views = analysis.views.map((view) =>
    view.index === 3
      ? { ...view, groundLine: 0, note: "배치도 · 운동장과 건물" }
      : view,
  );
  const sites = [
    analysis.sites[0],
    {
      ...analysis.sites[1],
      photos: [2, 0],
      areas: [
        {
          name: "나무 아래",
          points: [
            { x: 0.1, y: 0.52 },
            { x: 0.25, y: 0.52 },
            { x: 0.28, y: 0.82 },
            { x: 0.11, y: 0.82 },
          ],
        },
      ],
    },
  ];
  const fetch = mock({ ...analysis, views, sites });
  expect(await analyzeLayout(scene)).toMatchObject({ views, sites });
  const instructions = JSON.parse(String(fetch.mock.calls[0][1].body)).instructions;
  expect(instructions).toContain("여러 site가 같은 사진을 photos[0]으로 가질 수 있다");
  expect(instructions).toContain("지도, 배치도, 위성영상과 usable=false인 사진은 photos에서 제외한다");
});
