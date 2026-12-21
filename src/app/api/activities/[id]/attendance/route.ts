import { NextResponse } from "next/server";
import { errorResponse, isResponse, requireUser } from "@/lib/api";
import { markAttendance } from "@/lib/repository";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (!body.date && !body.recordId) {
      return NextResponse.json({ error: "Select a date." }, { status: 400 });
    }
    if (body.recordId && user.role !== "teacher") {
      return NextResponse.json(
        { error: "Only a teacher can edit past attendance." },
        { status: 403 },
      );
    }
    const activity = await markAttendance(user, id, {
      date: String(body.date || ""),
      eventType: body.eventType === "competition" ? "competition" : "training",
      compName: body.compName ? String(body.compName) : undefined,
      present: Array.isArray(body.present) ? body.present.map(String) : [],
      recordId: body.recordId ? String(body.recordId) : undefined,
    });
    return NextResponse.json({ activity });
  } catch (error) {
    return errorResponse(error);
  }
}
