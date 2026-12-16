import {
  directoryRecord,
  getSnapshotSchool,
  offices,
  parseHomepage,
  snapshotSchools,
  type DirectorySchool,
} from "./school-index";
import { discoverSchoolName } from "./school-photo-discovery";

export { parseHomepage, type DirectorySchool } from "./school-index";

const provinces: Record<string, string> = {
  충청북도: "충북",
  충청남도: "충남",
  전라북도: "전북",
  전북특별자치도: "전북",
  전라남도: "전남",
  경상북도: "경북",
  경상남도: "경남",
  강원특별자치도: "강원",
  제주특별자치도: "제주",
};

export function parseSchoolQuery(query: string) {
  const words = query
    .normalize("NFKC")
    .replace(/전남광주통합특별시(?:\s*\((광주|전남)\))?/g, " $1 ")
    .replace(/[,·()]/g, " ")
    .trim()
    .split(/\s+/);
  const names: string[] = [];
  const region: string[] = [];
  for (const word of words) {
    const place = provinces[word] ?? word.replace(/(?:광역시|특별시|특별자치시|도)$/, "");
    if (Object.hasOwn(offices, place) || (words.length > 1 && /[시군구읍면동]$/.test(word)))
      region.push(place);
    else names.push(word);
  }
  const office = region
    .map((word) => (Object.hasOwn(offices, word) ? offices[word] : undefined))
    .find(Boolean);
  return { schoolName: names.join(""), region, office };
}

type NeisRow = {
  SCHUL_NM?: string;
  SD_SCHUL_CODE?: string;
  HMPG_ADRES?: string;
  ORG_RDNMA?: string;
  ATPT_OFCDC_SC_CODE?: string;
  LCTN_SC_NM?: string;
};
function parseRow(row: NeisRow): DirectorySchool | null {
  if (!row.SCHUL_NM || !row.SD_SCHUL_CODE || !/^\d{7}$/.test(row.SD_SCHUL_CODE)) return null;
  return directoryRecord(
    row.ATPT_OFCDC_SC_CODE ?? "",
    row.SD_SCHUL_CODE,
    row.SCHUL_NM,
    (row.ORG_RDNMA ?? "").trim(),
    row.HMPG_ADRES ?? "",
    row.LCTN_SC_NM,
  );
}

async function fromNeis(params: Record<string, string>): Promise<DirectorySchool[]> {
  // 교육부 나이스 교육정보개방포털, 학교기본정보 (OPEN17020190531110010104913).
  const url = new URL("https://open.neis.go.kr/hub/schoolInfo");
  const key = process.env.NEIS_API_KEY;
  url.search = new URLSearchParams({
    Type: "json",
    pIndex: "1",
    pSize: key ? "50" : "5",
    ...params,
  }).toString();
  if (key) url.searchParams.set("KEY", key);
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8500),
    redirect: "error",
    next: { revalidate: 86400 },
  });
  if (!response.ok) throw new Error("School directory unavailable");
  const data = (await response.json()) as { RESULT?: { CODE?: string }; schoolInfo?: { row?: NeisRow[] }[] };
  if (data.RESULT?.CODE === "INFO-200") return [];
  if (!Array.isArray(data.schoolInfo)) throw new Error("School directory unavailable");
  return data.schoolInfo.flatMap((block) =>
    (block.row ?? []).map(parseRow).filter((s): s is DirectorySchool => Boolean(s)),
  );
}

// A homepage is a lookup key, never a user-provided image fetch target.
// Shared education servers use the first path segment to identify the school.
const hostKey = (url: URL) => url.hostname.replace(/^www\./, "");
const firstPart = (url: URL) => url.pathname.split("/").filter(Boolean)[0]?.toLowerCase() ?? "";
const shared = /^(?:school\.|www\.goe)/;
function siteMatches(school: DirectorySchool, target: URL) {
  if (!school.homepage) return false;
  const official = new URL(school.homepage);
  if (hostKey(official) !== hostKey(target)) return false;
  if (shared.test(official.hostname) || shared.test(hostKey(official))) {
    const part = firstPart(official);
    return Boolean(part) && firstPart(target) === part;
  }
  return true;
}

let hosts: Map<string, DirectorySchool[]> | undefined;
function lookupBySite(url: URL) {
  if (!hosts) {
    hosts = new Map();
    for (const school of snapshotSchools()) {
      if (!school.homepage) continue;
      const key = hostKey(new URL(school.homepage));
      const list = hosts.get(key) ?? [];
      list.push(school);
      hosts.set(key, list);
    }
  }
  const found = (hosts.get(hostKey(url)) ?? []).filter((row) => siteMatches(row, url));
  if (found.length || !/^[^.]+\.jge\.(?:es|ms|hs|sc)\.kr$/.test(hostKey(url))) return found;
  // Gwangju moved a number of school sites to a new CMS with an 'n' prefix.
  // Never change a known exact host or a Jeonnam school's spelling.
  const variant = new URL(url);
  const old = hostKey(url);
  variant.hostname = old.startsWith("n") ? old.slice(1) : "n" + old;
  return (hosts.get(variant.hostname) ?? []).filter(
    (row) => row.region.startsWith("광주 ") && siteMatches(row, variant),
  );
}

async function websiteSearch(raw: string) {
  const home = parseHomepage(raw);
  const unavailable = {
    schools: [] as DirectorySchool[],
    notice: "등록된 학교 홈페이지를 찾지 못했어요. 지역과 학교 이름으로 검색해 주세요.",
  };
  if (!home) return unavailable;
  const url = new URL(home);
  const schools = lookupBySite(url);
  if (schools.length) return { schools };
  try {
    // New site absent from the snapshot: ask the official directory to
    // corroborate the site title and the institutional address independently.
    const name = await discoverSchoolName(url, AbortSignal.timeout(5500));
    if (!name) return unavailable;
    const rows = await fromNeis({ SCHUL_NM: name });
    const verified = rows.filter((s) => s.schoolName === name && siteMatches(s, url));
    if (verified.length) return { schools: verified };
  } catch {
    /* Fall back to asking for the school's name. */
  }
  return unavailable;
}

function nameKey(s: string) {
  return s
    .replace(/\s/g, "")
    .replace(/여자(중|고)/g, "여$1")
    .replace(/초등학교$/, "초")
    .replace(/중학교$/, "중")
    .replace(/고등학교$/, "고");
}

export async function searchSchools(query: string): Promise<{ schools: DirectorySchool[]; notice?: string }> {
  const normalized = query.normalize("NFKC").trim();
  if (/[.:/]/.test(normalized)) return websiteSearch(normalized);
  const { schoolName, region, office } = parseSchoolQuery(normalized);
  if ((!schoolName && !region.length) || schoolName.length === 1 || normalized.length > 100)
    return { schools: [] as DirectorySchool[] };
  const integrated = normalized.includes("전남광주통합특별시");
  const matchesRegion = (s: DirectorySchool) =>
    (!integrated || /^(광주|전남)( |$)/.test(s.region)) &&
    region.every((word) => {
      if (Object.hasOwn(offices, word)) return s.region.split(" ")[0] === word;
      return s.region.split(" ").includes(word) || s.address?.split(" ").includes(word);
    });
  const name = nameKey(schoolName);
  const matches = (s: DirectorySchool) => matchesRegion(s) && nameKey(s.schoolName).includes(name);
  const local: DirectorySchool[] = [];
  for (const row of snapshotSchools()) if (matches(row)) local.push(row);
  const exact = local.filter((row) => nameKey(row.schoolName) === name);
  if (exact.length) return { schools: exact };
  // Allow e.g. "전남 화순 화순중학교" without the 군 suffix.
  if (!local.length) {
    const parts = normalized.split(/\s+/);
    if (parts.length >= 2) {
      const candidates = [...snapshotSchools()].filter((s) => {
        const regionWords = s.region.split(" ").flatMap((w) => [w, w.replace(/[시군구]$/, "")]);
        const rest = parts.filter((word) => !regionWords.includes(word));
        return rest.length === 1 && nameKey(rest[0]) === nameKey(s.schoolName);
      });
      if (candidates.length) return { schools: candidates };
    }
    if (!schoolName) return { schools: [] as DirectorySchool[] };
    try {
      const rows = await fromNeis({
        SCHUL_NM: schoolName,
        ...(office ? { ATPT_OFCDC_SC_CODE: office } : {}),
      });
      return { schools: rows.filter(matches).slice(0, 25) };
    } catch {
      return {
        schools: [] as DirectorySchool[],
        notice: "학교 목록에 없고 나이스에 연결하지 못했어요. 학교 이름을 다시 확인해 주세요.",
      };
    }
  }
  const schools = local
    .sort(
      (a, b) =>
        Number(b.schoolName === schoolName) - Number(a.schoolName === schoolName) ||
        a.schoolName.localeCompare(b.schoolName, "ko"),
    )
    .slice(0, 25);
  return {
    schools,
    ...(local.length > 25
      ? { notice: "검색 결과가 많아요. 시·군·구와 학교 이름을 함께 입력해 주세요." }
      : {}),
  };
}

export async function getDirectorySchool(code: string, name: string) {
  if (!/^\d{7}$/.test(code) || !name || name.length > 70) return null;
  const cached = getSnapshotSchool(code);
  if (cached?.schoolName === name) return cached;
  const rows = await fromNeis({ SD_SCHUL_CODE: code });
  return rows.find((row) => row.schoolCode === code && row.schoolName === name) ?? null;
}
