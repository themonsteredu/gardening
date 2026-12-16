"use client";

import { Suspense } from "react";
import { StudentJourney } from "@/components/student/StudentJourney";
import { makeBoseongDraft } from "@/lib/scene-packs";
import type { SchoolProject } from "@/domain/models";
import { DEMO_MINI_GARDEN_KIT } from "@/data/demo-mini-garden";

const draft = makeBoseongDraft()!;
const project: SchoolProject = {
  id:"boseong-garden-v1", schoolName:draft.school.schoolName, className:"개인 연습",
  title:"보성초등학교 정원 꾸미기", mission:"우리 학교에 자연을 더하다",
  campusModel:draft.campus, zones:draft.zones, classCode:"", status:"open",
  createdAt:"2026-12-16T00:00:00Z", siteImageId:null, miniGardenKitId:DEMO_MINI_GARDEN_KIT.id,
};

export default function BoseongPreview() {
  return (
    <Suspense fallback={<p>보성초 정원을 준비하고 있어요.</p>}>
      <StudentJourney sessionId="boseong-tour" practiceProject={project} />
    </Suspense>
  );
}
