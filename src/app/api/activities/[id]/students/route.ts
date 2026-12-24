import { NextResponse } from "next/server";
import { errorResponse, isResponse, requireUser } from "@/lib/api";
import { parseStudentLines } from "@/lib/hours";
import { addStudents } from "@/lib/repository";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await requireUser(["teacher"]);
  if (isResponse(user)) return user;
  try {
    const { id } = await context.params;
    const body = (await request.json()) as { text?: string };
    const students = parseStudentLines(body.text || "");
    if (!students.length) {
      return NextResponse.json(
        { error: "Paste students as Student No, Class, Class No, Full Name." },
        { status: 400 },
      );
    }
    const activity = await addStudents(user, id, students);
    return NextResponse.json({ activity, added: students.length });
  } catch (error) {
    return errorResponse(error);
  }
}
