import type { SchoolProject } from "@/domain/models";
import { boseongOrbit } from "./boseong-orbit";
import { gardenSceneIndex } from "./scene-packs";
import { zonePhoto } from "./school-layout";
import type { GardenFilmProps } from "./garden-film-script";

// The place index is the student's assignment. The school photo identifies
// the physical bed, which may differ when the teacher rearranges the sites.
export function classFilmScene(project: SchoolProject): Pick<GardenFilmProps, "rig" | "campus" | "school" | "zones"> | undefined {
  const { schoolName: school, campusModel: campus, zones } = project;
  if (!zones?.length) return;
  if (project.campusTour === "bongsun-v1") return { school, zones };
  if (!campus) return;
  if (campus.layout && zones.length === 6 && zones.every(z => z.outline?.length)) {
    const sites = zones.map((_, i) => gardenSceneIndex(zonePhoto(campus, i)));
    if (sites.every(i => i >= 0) && new Set(sites).size === 6)
      return { school, zones, rig: boseongOrbit(zones, sites) };
  }
  if (campus.frontPhoto || campus.layout) return { school, zones, campus };
}
