import { expect, it } from "vitest";
import { getSnapshotSchool } from "./school-index";
import { locateSchool } from "./school-location";

it("returns the official school point and source for 봉선중학교", async () => {
  const location = await locateSchool(getSnapshotSchool("7402271")!);
  expect(location).toEqual({
    lat: 35.129498,
    lon: 126.91255,
    source: expect.stringContaining("한국교육시설안전원"),
    url: "https://schoolzone.emac.kr/publicData/publicDataList.do",
  });
});

it("distinguishes 문성중학교 in Seoul and Gwangju by school code", async () => {
  const seoul = getSnapshotSchool("7041178")!;
  const gwangju = getSnapshotSchool("7402311")!;
  expect(seoul.schoolName).toBe(gwangju.schoolName);
  expect(await locateSchool(seoul)).toMatchObject({
    lat: 37.475468,
    lon: 126.908494,
  });
  expect(await locateSchool(gwangju)).toMatchObject({
    lat: 35.119913,
    lon: 126.905421,
  });
  expect(await locateSchool({ ...seoul, region: gwangju.region })).toBeNull();
});

it("declines missing coordinates, unknown schools and changed records", async () => {
  const school = getSnapshotSchool("7402271")!;
  expect(await locateSchool(getSnapshotSchool("7531360")!)).toBeNull();
  expect(await locateSchool({ ...school, schoolCode: "0000000" })).toBeNull();
  expect(
    await locateSchool({ ...school, schoolName: "주월중학교" }),
  ).toBeNull();
  expect(
    await locateSchool({ ...school, address: "광주 남구 이전한 주소" }),
  ).toBeNull();
});
