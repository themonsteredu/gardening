import type { Metadata } from "next";
import { CampusBuilder } from "@/components/teacher/CampusBuilder";
import { SchoolPlanner } from "@/components/teacher/SchoolPlanner";

export const metadata: Metadata = {
  title: "AI로 우리 학교 정원 준비하기 | 가드닝 커리어 랩",
};

export default async function TeacherCampusesPage({
  searchParams,
}: {
  searchParams: Promise<{ manual?: string }>;
}) {
  return (await searchParams).manual === "1" ? (
    <CampusBuilder />
  ) : (
    <SchoolPlanner />
  );
}
