import { afterEach, expect, it, vi } from "vitest";
import { surveySchool, type SurveyAnalysis } from "./school-vision";

const request = {
  schoolName: "정원초등학교",
  region: "광주 남구",
  photos: [
    "data:image/jpeg;base64,/9j/AA==",
    "data:image/webp;base64,UklGRg==",
  ],
  satellite: {
    image: "data:image/png;base64,iVBORw==",
    meters: 420,
    resolution: 2,
  },
};
const analysis: SurveyAnalysis = {
  photoIndex: 1,
  floors: 3,
  bays: 12,
  wallColor: "#bb9a80",
  roofColor: "#64796c",
  groundLine: 0.67,
  fieldSide: "east",
  photoNote: "교실 아래에 화단이 보여요.",
  satelliteNote: "건물 동쪽에 넓은 공터가 보여요.",
  areas: [
    {
      name: "교실 옆",
      points: [
        { x: 0.2, y: 0.7 },
        { x: 0.72, y: 0.7 },
        { x: 0.64, y: 0.91 },
        { x: 0.11, y: 0.91 },
      ],
    },
  ],
};
function mockResponse(result: unknown, status = "completed") {
  const body = {
    status,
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
    .mockImplementation(async () => Response.json(body));
  vi.stubEnv("OPENAI_API_KEY", "test-fixture");
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("labels every candidate including the north-up context and uses a bounded, strict vision response", async () => {
  const fetch = mockResponse(analysis);
  expect(await surveySchool(request)).toEqual(analysis);
  expect(fetch).toHaveBeenCalledOnce();
  const [url, init] = fetch.mock.calls[0];
  expect(url).toBe("https://api.openai.com/v1/responses");
  expect(init.signal).toBeInstanceOf(AbortSignal);
  const sent = JSON.parse(String(init.body));
  expect(sent).toMatchObject({
    store: false,
    text: { format: { type: "json_schema", strict: true } },
  });
  expect(sent.max_output_tokens).toBeLessThanOrEqual(2000);
  expect(sent.tools).toBeUndefined();
  expect(String(init.body)).not.toContain("test-fixture");
  const schema = sent.text.format.schema;
  expect(schema.required.sort()).toEqual(Object.keys(analysis).sort());
  expect(schema.additionalProperties).toBe(false);
  expect(
    schema.properties.areas.items.properties.points.items.additionalProperties,
  ).toBe(false);
  const blocks = sent.input[0].content;
  expect(
    blocks.map((b: { image_url?: string }) => b.image_url).filter(Boolean),
  ).toEqual([...request.photos, request.satellite.image]);
  expect(blocks[1].text).toContain("후보 0");
  expect(blocks[3].text).toContain("후보 1");
  expect(blocks[5].text).toContain("420m");
  expect(blocks[5].text).toContain("2m");
});

it("drops unsupported claims when no satellite or exterior is available", async () => {
  mockResponse(analysis);
  expect(await surveySchool({ ...request, satellite: undefined })).toEqual({
    ...analysis,
    fieldSide: "unknown",
    satelliteNote: "",
  });
  mockResponse({ ...analysis, photoIndex: -1 });
  expect(await surveySchool({ ...request, photos: [] })).toMatchObject({
    photoIndex: -1,
    areas: [],
  });
});

it("skips unavailable credentials, browser environments, missing images, URLs and invalid image metadata", async () => {
  const fetch = mockResponse(analysis);
  expect(
    await surveySchool({ ...request, photos: [], satellite: undefined }),
  ).toBeNull();
  expect(
    await surveySchool({
      ...request,
      photos: ["https://example.org/picture.jpg"],
    }),
  ).toBeNull();
  expect(
    await surveySchool({
      ...request,
      satellite: { ...request.satellite, meters: 0 },
    }),
  ).toBeNull();
  vi.stubGlobal("window", {});
  expect(await surveySchool(request)).toBeNull();
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("OPENAI_API_KEY", undefined);
  expect(await surveySchool(request)).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

it("returns no draft for unsupported candidate indices, invalid coordinates, incomplete outputs and API failures", async () => {
  mockResponse({ ...analysis, photoIndex: 2 });
  expect(await surveySchool(request)).toBeNull();
  mockResponse({
    ...analysis,
    areas: [
      { name: "화단", points: [...analysis.areas[0].points, { x: 2, y: 0 }] },
    ],
  });
  expect(await surveySchool(request)).toBeNull();
  const fetch = mockResponse(analysis, "incomplete");
  expect(await surveySchool(request)).toBeNull();
  fetch.mockResolvedValueOnce(
    Response.json({
      status: "completed",
      output: [{ type: "message", content: [{ type: "refusal" }] }],
    }),
  );
  expect(await surveySchool(request)).toBeNull();
  fetch.mockResolvedValueOnce(new Response("", { status: 429 }));
  expect(await surveySchool(request)).toBeNull();
  fetch.mockRejectedValueOnce(new Error("timeout"));
  expect(await surveySchool(request)).toBeNull();
});
