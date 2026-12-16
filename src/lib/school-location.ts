import { brotliDecompressSync } from "node:zlib";
import snapshot from "@/data/school-locations.json";
import { getSnapshotSchool, type DirectorySchool } from "./school-index";

export type SchoolLocation = {
  lat: number;
  lon: number;
  source: string;
  url: string;
};

// 한국교육시설안전원 학교ID and NEIS school codes are different identifiers.
// The offline crosswalk matches school name and education office, then uses
// the exact road address or a unique match in the same 시/군/구. Ambiguous
// entries are omitted. The coordinates are school reference points, not
// property boundaries. Source URLs and snapshot dates are in the JSON files.
type Coordinates = Record<string, [latitudeE6: number, longitudeE6: number]>;
let byCode: Coordinates | undefined;

export async function locateSchool(
  school: DirectorySchool,
): Promise<SchoolLocation | null> {
  const known = getSnapshotSchool(school.schoolCode);
  if (
    !known ||
    known.schoolName !== school.schoolName ||
    (school.region && known.region !== school.region) ||
    (school.address && known.address !== school.address)
  ) {
    return null;
  }

  byCode ??= JSON.parse(
    brotliDecompressSync(Buffer.from(snapshot.brotli, "base64")).toString(
      "utf8",
    ),
  ) as Coordinates;
  const point = byCode[school.schoolCode];
  if (!point) return null;
  return {
    lat: point[0] / 1e6,
    lon: point[1] / 1e6,
    source: `${snapshot.source} (${snapshot.asOf})`,
    url: snapshot.url,
  };
}
