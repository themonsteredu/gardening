import { classError, prepareTeamFilm } from "@/lib/school-class-server";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ code: string }> }) {
  try { return await prepareTeamFilm((await context.params).code, request); }
  catch (error) { return classError(error); }
}
