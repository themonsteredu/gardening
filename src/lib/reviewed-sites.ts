import type { SchoolDraft } from "./school-draft";
import type { SchoolProject } from "@/domain/models";
import { withBoseongScenes } from "./scene-packs";

export function reviewedSites(draft:SchoolDraft):SchoolDraft | undefined {
  const converted = withBoseongScenes(draft);
  return converted === draft ? undefined : converted;
}

// A review link reads an existing class, never writes to it or loads student work.
export function draftFromClass(project:SchoolProject):SchoolDraft|undefined{
  const campus=project.campusModel, zones=project.zones;
  const layout=campus?.layout;
  const code=campus?.id.match(/^school-(\d{7})$/)?.[1];
  if(!code||!campus||!layout||zones?.length!==6)return;
  const uploads = layout.views.flatMap((v,i) => v.image.startsWith("data:image/") ? [i] : []);
  const draft:SchoolDraft={campus,zones,school:{schoolCode:code,schoolName:campus.schoolName,region:campus.region,homepage:campus.sourceUrl||""},
    source:"teacher",analyzed:false,zoneMode:"manual",satellite:null,location:null,photoIndex:-1,photos:[],photoNote:"",satelliteNote:"",
    spatial:{inputs:uploads.length,excluded:[],uploads,sources:[]}};
  return withBoseongScenes(draft);
}
