import { outlineZone, type Zone } from "./florist";
import type { SchoolDraft } from "./school-draft";
import type { SchoolLayout } from "./school-layout";
import type { SchoolProject } from "@/domain/models";

// These are normalized only against the reviewed frames. Do not apply boundaries
// to an arbitrary photo of the same school, or publish the teacher's images.
const frames = ["145747-2996378569","134403-546369179","70571-105940866","160303-2176766808"];
function identity(data:string) {
  let hash=2166136261;
  for(let i=0;i<data.length;i++) hash=Math.imul(hash^data.charCodeAt(i),16777619);
  return data.length+"-"+(hash>>>0);
}
const sizes=[[900,506],[900,506],[1118,980],[930,698]];
type Bed = [string,number[], number, number, number[][], string];
const beds:Bed[]=[
  ["큰나무 아래", [0,3], .394,.423, [[122,238],[189,234],[222,243],[212,251],[134,249]], "체육관과 본관 사이 큰나무 아래의 낮은 관목을 기준으로 잡았어요."],
  ["산책로 입구 잔디", [3,0], .548,.45, [[73,578],[195,562],[286,568],[315,595],[62,597]], "산책로 왼쪽 돌 경계 안의 잔디예요. 사진 아래 글씨는 피했어요."],
  ["산책로 안쪽 꽃길",[3,0],.522,.363,[[405,515],[460,511],[573,530],[566,555],[478,537]],"본관 창문 아래 꽃길 중 멀리 있는 구간이에요."],
  ["본관 창가 꽃길",[3,1],.716,.34,[[581,532],[727,550],[863,599],[715,609],[591,564]],"가까운 쪽 꽃길이에요. 산책로를 가리지 않게 꾸며 보세요."],
  ["학교 표지석 앞",[1,0],.838,.393,[[466,344],[548,344],[609,350],[608,366],[501,355]],"학교 표지석 앞 낮은 돌과 풀 사이예요. 빨간 트랙은 그대로 두세요."],
  ["진입로 옆 돌정원",[1,0],.915,.346,[[602,316],[636,319],[669,330],[673,344],[614,338]],"표지석 오른쪽 돌이 쌓인 비탈에 정원을 제안해요. 차가 다니는 길은 비워 둡니다."],
];

// Coordinates are approximate design proposals, not a ground survey.
export function reviewedSites(draft:SchoolDraft): SchoolDraft | undefined {
  const old=draft.campus.layout;
  if(draft.campus.id!=="school-8602014" || !old || old.views.length!==frames.length)return;
  const keys=old.views.map(v=>identity(v.image));
  const ids=frames.map(key=>keys.indexOf(key));
  if(ids.includes(-1))return;
  const zones:Zone[]=[];
  const sites:SchoolLayout["sites"]=[];
  for(const [name,photos,x,y,points,note] of beds) {
    const [w,h]=sizes[photos[0]];
    const zone=outlineZone(name,points.map(([px,py])=>({x:px/w,y:py/h})));
    if(!zone)return;
    sites.push({name,x,y,photos:photos.map(p=>ids[p]),note,certainty:"estimated"});
    zones.push(zone);
  }
  const notes=["본관 전경과 왼쪽 큰나무, 운동장과 진입로의 위치를 확인해요.","표지석과 진입로 옆 돌정원을 가까이서 볼 수 있어요.","본관과 운동장 배치를 확인하는 지도예요.","산책로 양쪽의 잔디와 긴 꽃길을 볼 수 있어요."];
  const layout:SchoolLayout={...old,sites,assignments:sites.map((_,i)=>i),northUp:false,
    mapPhoto:ids[2],landmarks:[],
    views:old.views.map((v,i)=>({...v,note:notes[ids.indexOf(i)],groundLine:[.46,.62,0,.725][ids.indexOf(i)]})),
    summary:"올린 지도에 정원 후보 여섯 곳을 표시했어요. 본관 앞 산책로와 진입로는 구간별로 나눴어요. 핀 위치는 사진을 바탕으로 추정했으니 실제 위치와 비교해 보세요."};
  return {...draft,zones,zoneMode:"manual",satelliteNote:"",campus:{...draft.campus,layout}};
}

// A review link reads an existing class, never writes to it or loads student work.
export function draftFromClass(project:SchoolProject):SchoolDraft|undefined{
  const campus=project.campusModel, zones=project.zones;
  const layout=campus?.layout;
  const code=campus?.id.match(/^school-(\d{7})$/)?.[1];
  if(!code||!campus||!layout||zones?.length!==6)return;
  const draft:SchoolDraft={campus,zones,school:{schoolCode:code,schoolName:campus.schoolName,region:campus.region,homepage:campus.sourceUrl||""},
    source:"teacher",analyzed:false,zoneMode:"manual",satellite:null,location:null,photoIndex:-1,photos:[],photoNote:"",satelliteNote:"",
    spatial:{inputs:layout.views.length,excluded:[],uploads:layout.views.map((_,i)=>i),sources:[]}};
  return layout.sites.length===1 ? reviewedSites(draft)??draft : draft;
}
