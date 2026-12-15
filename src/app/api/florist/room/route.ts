import { classError, gardenRoom } from "@/lib/school-class-server";
export async function POST(request: Request) {
  try {
    return await gardenRoom(request);
  } catch (error) {
    return classError(error);
  }
}
