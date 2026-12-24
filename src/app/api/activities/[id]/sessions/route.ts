import { NextResponse } from "next/server";
import { errorResponse, isResponse, requireUser } from "@/lib/api";
import { hoursFromTimes } from "@/lib/hours";
import { saveSession } from "@/lib/repository";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id } = await context.params;
    const body = await request.json();
    const date = String(body.date || "");
    const arrival = String(body.arrival || "");
    const departure = String(body.departure || "");
    const hours = String(body.hours || hoursFromTimes(arrival, departure));
    if (!date || !arrival || !departure || !hours) {
      return NextResponse.json(
        { error: "Enter date, arrival, departure, and hours." },
        { status: 400 },
      );
    }
    if (!body.instructorSignature && user.role === "instructor") {
      return NextResponse.json(
        { error: "Sign on the screen before saving." },
        { status: 400 },
      );
    }
    const activity = await saveSession(user, id, {
      id: body.id ? String(body.id) : undefined,
      date,
      arrival,
      departure,
      hours,
      remarks: String(body.remarks || ""),
      instructorSignature: String(body.instructorSignature || ""),
      teacherSignature: body.teacherSignature
        ? String(body.teacherSignature)
        : undefined,
    });
    return NextResponse.json({ activity });
  } catch (error) {
    return errorResponse(error);
  }
}
