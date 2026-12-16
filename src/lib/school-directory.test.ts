import { afterEach, describe, expect, it, vi } from "vitest";
import { getDirectorySchool, searchSchools } from "./school-directory";
import * as discovery from "./school-photo-discovery";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("national school directory", () => {
  it("resolves location and name offline without confusing namesakes", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    expect((await searchSchools("문성중학교")).schools.map((row) => row.schoolCode).sort()).toEqual([
      "7041178",
      "7402311",
      "8781088",
    ]);
    expect((await searchSchools("광주 문성중학교")).schools).toMatchObject([
      { schoolCode: "7402311", address: "전남광주통합특별시 남구 제석로 73" },
    ]);
    expect((await searchSchools("금당중학교 광주광역시 남구")).schools).toMatchObject([
      { schoolCode: "7402279", region: "광주 남구" },
    ]);
    expect((await searchSchools("전남 완도군 금당중학교")).schools).toMatchObject([
      { schoolCode: "8702010" },
    ]);
    expect((await searchSchools("전남광주통합특별시 남구 봉선중")).schools).toMatchObject([
      { schoolCode: "7402271", address: "전남광주통합특별시 남구 봉선중길 14" },
    ]);
    expect(await getDirectorySchool("7402311", "문성중학교")).toMatchObject({
      schoolName: "문성중학교",
      homepage: "https://munseong.jge.ms.kr/main/main.php",
    });
    expect(request).not.toHaveBeenCalled();
  });
  it.each([
    ["https://munseong.jge.ms.kr/main/main.php?menu=1234#info", "7402311"],
    ["munseong.gen.ms.kr", "7402311"],
    ["keumdang.jge.ms.kr", "7402279"],
    ["bongsun.jge.ms.kr", "7402271"],
    ["https://nbongsun.jge.ms.kr/", "7402271"],
    ["school.gyo6.net/munseong/main.do", "8781088"],
    ["https://munseong.sen.ms.kr/", "7041178"],
  ])("recognizes %s and only returns trusted directory fields", async (url, schoolCode) => {
    const discover = vi.spyOn(discovery, "discoverSchoolName").mockResolvedValue(undefined);
    const { schools } = await searchSchools(url);
    expect(schools).toMatchObject([{ schoolCode }]);
    expect(schools[0].homepage).not.toContain("menu=");
    expect(discover).not.toHaveBeenCalled();
  });
  it.each([
    "https://127.0.0.1",
    "https://school.gyo6.net/",
    "https://school.gyo6.net.evil.example/munseong",
    "https://test@munseong.jge.ms.kr/",
    "https://munseong.jge.ms.kr:9876",
    "https://anything.go.kr/private",
    "javascript:alert(1)",
  ])("rejects unrelated or ambiguous site %s", async (url) => {
    expect((await searchSchools(url)).schools).toEqual([]);
  });
  it("checks a new official site against live directory data and discards other schools with the same name", async () => {
    vi.spyOn(discovery, "discoverSchoolName").mockResolvedValue("새로운중학교");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          schoolInfo: [
            {
              row: [
                {
                  SCHUL_NM: "새로운중학교",
                  SD_SCHUL_CODE: "9990001",
                  ATPT_OFCDC_SC_CODE: "F10",
                  HMPG_ADRES: "https://new-example.jge.ms.kr/",
                  ORG_RDNMA: "전남광주통합특별시 남구 가상로 24",
                },
                {
                  SCHUL_NM: "새로운중학교",
                  SD_SCHUL_CODE: "9990002",
                  ATPT_OFCDC_SC_CODE: "B10",
                  HMPG_ADRES: "https://new-example.sen.ms.kr/",
                },
              ],
            },
          ],
        }),
      ),
    );
    expect((await searchSchools("new-example.jge.ms.kr")).schools).toMatchObject([
      { schoolCode: "9990001", region: "광주 남구" },
    ]);
    expect((await searchSchools("other-example.jge.ms.kr")).schools).toEqual([]);
  });
  it("discovers lazy-loaded exterior photos on educational domains", () => {
    const page = new URL("https://example.goehs.kr/");
    const html =
      '<img data-original="/outside.jpg" alt="학교 전경" src="placeholder.gif"><img src="/main_visual2.jpg" alt="입학식">';
    expect(discovery.homepageImageCandidates(html, page)).toMatchObject([
      { url: "https://example.goehs.kr/outside.jpg" },
    ]);
  });
});

it("reads new school front-page photos only from the matching public visual widget", () => {
  const base = new URL("https://nexample.jge.es.kr/example_es/main.do");
  const html = `<script>window.sysId='example_es';</script><div id="react-root"></div>`;
  expect(discovery.visualPage(html, base)?.href).toBe(
    "https://nexample.jge.es.kr/example_es/builder/info.do",
  );
  expect(discovery.visualPage(html, new URL("/another/main.do", base))).toBeUndefined();
  const attributes = {
    sysId: "example_es",
    items: [
      { src: "/upload/example_es/builder/img_src-01.png", alt: "비주얼 이미지" },
      { src: "/upload/other/builder/img_src-02.png" },
      { src: "https://example.com/ad.jpg" },
      { src: "/upload/example_es/builder/../test.jpg" },
      { src: "/upload/example_es/builder/skip.jpg", alt: "졸업식" },
    ],
  };
  const component = {
    components: [
      { type: "visual-02", attributes },
      { type: "gallery", attributes },
    ],
  };
  const data = { resultAt: "Y", wbldData: { pages: [{ type: "main", component }] } };
  expect(discovery.schoolVisuals(data, base).map((p) => p.url)).toEqual([
    "https://nexample.jge.es.kr/upload/example_es/builder/img_src-01.png",
  ]);
});
