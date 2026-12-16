import { brotliDecompressSync } from "node:zlib";
import index from "@/data/school-index.json";
import { schoolPhotoReferences } from "@/data/school-photo-references";

export type DirectorySchool = {
  schoolName: string;
  schoolCode: string;
  region: string;
  homepage: string;
  address?: string;
};
export const offices: Record<string, string> = {
  서울: "B10",
  부산: "C10",
  대구: "D10",
  인천: "E10",
  광주: "F10",
  대전: "G10",
  울산: "H10",
  세종: "I10",
  경기: "J10",
  강원: "K10",
  충북: "M10",
  충남: "N10",
  전북: "P10",
  전남: "Q10",
  경북: "R10",
  경남: "S10",
  제주: "T10",
};
const officeNames = new Map(Object.entries(offices).map(([name, code]) => [code, name]));

// Public education directories list both pre- and post-migration addresses.
// These normalizations are for the addresses in the directory, never a
// user-supplied alternative port, query, path or redirect.
export function parseHomepage(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const raw = value.trim().replace(/^https?;\/\//i, "https://");
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!/^[a-z\d.-]+\.[a-z]{2,}$/i.test(url.hostname) || url.username || url.password) return "";
    if (url.port && !(/\.gen\.(es|ms|hs)\.kr$/.test(url.hostname) && /^45[123]$/.test(url.port))) return "";
    url.port = "";
    url.protocol = "https:";
    url.hostname = url.hostname
      .replace(/\.gen\.(es|ms|hs|sc)\.kr$/, ".jge.$1.kr")
      .replace(/\.(es|ms|hs|sc)\.jne\.kr$/, ".jge.$1.kr");
    return url.href;
  } catch {
    return "";
  }
}

export function directoryRecord(
  office: string,
  schoolCode: string,
  schoolName: string,
  address: string,
  homepage: string,
  location?: string,
): DirectorySchool {
  const province = officeNames.get(office) ?? location;
  const district = address
    .split(/\s+/)
    .slice(1, 3)
    .filter((part) => /[시군구]$/.test(part));
  const reference = schoolPhotoReferences[schoolCode];
  const knownHome = reference?.schoolName === schoolName ? reference.homepage : homepage;
  return {
    schoolName,
    schoolCode,
    region: [province, ...district].filter(Boolean).join(" "),
    homepage: parseHomepage(knownHome),
    ...(address ? { address } : {}),
  };
}

type SchoolRow = [string, string, string, string, string];
let byCode: Map<string, DirectorySchool> | undefined;
// The source, column names and reference date are embedded in the server-only
// file. Keep just one row per public seven-digit school code. Do not send the
// index to browsers or include phone numbers or unrelated directory fields.
function schools() {
  if (!byCode) {
    const rows = JSON.parse(
      brotliDecompressSync(Buffer.from(index.brotli, "base64")).toString("utf8"),
    ) as SchoolRow[];
    byCode = new Map(rows.map((row) => [row[1], directoryRecord(...row)]));
  }
  return byCode;
}

export const getSnapshotSchool = (code: string) => schools().get(code);
export const snapshotSchools = () => schools().values();
