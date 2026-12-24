import { NextResponse } from "next/server";
import { errorResponse, isResponse, requireUser } from "@/lib/api";
import { grantInstructor, listInstructors } from "@/lib/repository";

export async function GET() {
  const user = await requireUser(["teacher"]);
  if (isResponse(user)) return user;
  try {
    const instructors = await listInstructors(user);
    return NextResponse.json({ instructors });
  } catch (error) {
    return errorResponse(error, 500);
  }
}

export async function POST(request: Request) {
  const user = await requireUser(["teacher"]);
  if (isResponse(user)) return user;
  try {
    const body = (await request.json()) as { email?: string };
    const instructors = await grantInstructor(user, String(body.email || ""));
    return NextResponse.json({ instructors });
  } catch (error) {
    return errorResponse(error);
  }
}
