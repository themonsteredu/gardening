import { outlineZone } from "./florist";
import { plots } from "./boseong-layout";
import type { SchoolDraft } from "./school-draft";
import type { SchoolLayout } from "./school-layout";

export const BOSEONG_ID = "school-8602014";
const paths = Array.from("abcdef", letter => "/assets/schools/boseong/garden/" + letter + ".webp");

// Shared allowlist for the photo editor, class validation and server image decoding.
export function gardenSceneIndex(image?: string) {
  return image ? paths.indexOf(image) : -1;
}
export function isGardenScene(image?: string) {
  return gardenSceneIndex(image) >= 0;
}

// Match the four original inputs in any order. No source photo or class credentials
// are bundled with the six new views.
const frames = ["145747-2996378569","134403-546369179","70571-105940866","160303-2176766808"];
function identity(data: string) {
  let hash = 2166136261;
  for (let i=0; i<data.length; i++) hash = Math.imul(hash^data.charCodeAt(i),16777619);
  return data.length + "-" + (hash>>>0);
}
const originals = [
  "본관 전경과 체육관, 큰나무의 위치를 확인해요.",
  "표지석과 진입로 옆 돌정원을 가까이서 볼 수 있어요.",
  "본관과 운동장 배치를 확인하는 지도예요.",
  "산책로 양쪽의 잔디와 긴 꽃길을 볼 수 있어요.",
];

// Soil boundaries traced on the 520 × 293 contact prints. Each site has its own
// coordinate space. The map pins are approximate, not survey measurements.
type Site = [string, number[], number, number, [number,number][], string];
const locations: Site[] = [
  ["큰나무 아래", [0,3], .394,.423,
    [[4,177],[140,150],[266,133],[348,132],[478,143],[416,288],[4,288]],
    "큰나무가 만든 그늘에 친구들이 쉴 곳을 만들어 보세요."],
  ["산책로 입구", [3,0], .548,.45,
    [[4,180],[44,145],[160,131],[283,125],[355,129],[430,282],[414,288],[4,288]],
    "산책로를 따라 걸을 때 가장 먼저 어떤 꽃이 보이면 좋을까요?"],
  ["산책로 안쪽", [3,0], .522,.363,
    [[4,189],[111,112],[298,112],[351,116],[515,146],[515,288],[4,288]],
    "길 끝에서 바라볼 때 키가 큰 나무와 작은 꽃이 모두 보이게 해 보세요."],
  ["본관 창가", [3,1], .716,.34,
    [[28,105],[60,98],[164,115],[385,157],[515,192],[515,288],[109,288],[40,148]],
    "창밖을 보는 친구와 길을 걷는 친구가 함께 즐길 정원을 설계해 보세요."],
  ["학교 표지석 앞", [1,0], .838,.393,
    [[4,150],[66,112],[109,98],[202,102],[457,121],[515,167],[515,238],[463,265],[378,273],[209,260],[57,232],[4,211]],
    "학교를 처음 찾은 사람도 표지석을 볼 수 있게 식물의 높이를 골라 보세요."],
  ["진입로 옆 돌정원", [1,0], .915,.346,
    [[4,134],[75,111],[139,106],[358,109],[454,116],[515,154],[515,288],[4,288]],
    "돌 사이를 따라 색과 모양이 다른 식물을 배치해 보세요."],
];

function build(draft: SchoolDraft, references: SchoolLayout["views"], ids: number[]): SchoolDraft {
  const views = references.map((view,i) => {
    const id = ids.indexOf(i);
    return {...view,note:originals[id],groundLine:[.46,.62,0,.725][id]};
  });
  const sites: SchoolLayout["sites"] = [];
  const zones = locations.map(([name,photos,x,y,points,note],i) => {
    const zone = outlineZone(name, points.map(([px,py]) => ({x:px/520,y:py/293})));
    if (!zone) throw new Error("화단 경계를 확인해 주세요. " + name);
    const index = views.length;
    views.push({image:paths[i],note:name+" · AI 예상 공간",groundLine:zone.y-.015});
    // A teacher's map has its own crop and orientation. The practice map
    // uses north-up campus coordinates shared with the orbit editor.
    const pin = ids.length
      ? {x,y}
      : {x:plots[i].reduce((sum,p) => sum+p[0],0)/(plots[i].length*600),
         y:plots[i].reduce((sum,p) => sum+p[1],0)/(plots[i].length*600)};
    sites.push({name,...pin,note,certainty:"estimated",
      photos:[index,...(ids.length ? photos.map(p=>ids[p]) : [])]});
    return zone;
  });
  const layout: SchoolLayout = {
    views, sites, assignments:sites.map((_,i)=>i), northUp:!ids.length,
    summary:"보성초 사진을 참고해 화단을 넓힌 AI 예상 공간이에요. 지도에서의 위치와 실제 모습은 다를 수 있어요.",
    ...(ids.length ? {mapPhoto:ids[2]} : {}),
    landmarks:ids.length ? [] : [
      {name:"본관",kind:"building",x:.568,y:.301,w:.33,h:.07},
      {name:"체육관",kind:"building",x:.423,y:.48,w:.105,h:.165},
      {name:"운동장",kind:"field",x:.658,y:.512,w:.255,h:.16},
      {name:"후관",kind:"building",x:.353,y:.156,w:.32,h:.05},
    ],
  };
  return {...draft,zones,zoneMode:"reference",satelliteNote:"",campus:{...draft.campus,layout}};
}

export function withBoseongScenes(draft: SchoolDraft): SchoolDraft {
  const views = draft.campus.layout?.views;
  if (draft.campus.id!==BOSEONG_ID || !views || views.length!==frames.length) return draft;
  const keys = views.map(view=>identity(view.image));
  const ids = frames.map(key=>keys.indexOf(key));
  return ids.includes(-1) ? draft : build(draft,views,ids);
}

export function makeBoseongDraft(school: SchoolDraft["school"] = {
  schoolName:"보성초등학교",schoolCode:"8602014",region:"전남 보성군",homepage:"",
}, uploads: string[] = []): SchoolDraft | undefined {
  if (school.schoolCode!=="8602014" || school.schoolName!=="보성초등학교") return;
  const keys = uploads.map(identity);
  const ids = uploads.length ? frames.map(key=>keys.indexOf(key)) : [];
  if (uploads.length && (uploads.length!==frames.length || ids.includes(-1))) return;
  const draft:SchoolDraft = {
    school,source:uploads.length?"teacher":"stored",photoIndex:-1,photos:[],photoNote:"",
    zoneMode:"reference",zones:[],analyzed:false,satelliteNote:"",satellite:null,location:null,
    ...(uploads.length ? {spatial:{inputs:uploads.length,uploads:uploads.map((_,i)=>i),excluded:[],sources:[]}} : {}),
    campus:{id:BOSEONG_ID,kind:"generated",schoolName:school.schoolName,region:school.region,
      floors:3,bays:10,wallColor:"#ac6958",roofColor:"#3d5364",survey:{groundLine:.5,fieldSide:"unknown"},
      ...(school.homepage ? {sourceUrl:school.homepage} : {})},
  };
  return build(draft,uploads.map(image=>({image,note:"",groundLine:0})),ids);
}
