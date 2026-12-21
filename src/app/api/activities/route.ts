import { NextResponse } from "next/server";
import { errorResponse, isResponse, requireUser } from "@/lib/api";
import { createActivity, deleteAllForms, listActivities } from "@/lib/repository";

const DELETE_CONFIRMATION = "DELETE ALL FORMS";

export async function GET() {
  const user = await requireUser();
  if (isResponse(user)) return user;
  try {
    const activities = await listActivities(user);
    return NextResponse.json({
      activities: activities.map((activity) => ({
        id: activity.id,
        name: activity.name,
        instructorName: activity.instructorName,
        instructorEmail: activity.instructorEmail,
        venue: activity.venue,
        time: activity.time,
      })),
    });
  } catch (error) {
    return errorResponse(error, 500);
  }
}

export async function POST(request: Request) {
  const user = await requireUser(["teacher"]);
  if (isResponse(user)) return user;
  try {
    const body = await request.json();
    const required = [
      "name",
      "teacherInCharge",
      "instructorName",
      "instructorEmail",
      "venue",
      "time",
    ] as const;
    for (const key of required) {
      if (!String(body[key] || "").trim()) {
        return NextResponse.json({ error: `Enter ${key}.` }, { status: 400 });
      }
    }
    const activity = await createActivity(user, {
      name: String(body.name).trim(),
      teacherInCharge: String(body.teacherInCharge).trim(),
      instructorName: String(body.instructorName).trim(),
      instructorEmail: String(body.instructorEmail).trim().toLowerCase(),
      venue: String(body.venue).trim(),
      time: String(body.time).trim(),
    });
    return NextResponse.json({ activity });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  const user = await requireUser(["teacher"]);
  if (isResponse(user)) return user;
  try {
    const body = (await request.json()) as { confirm?: string };
    if (body.confirm !== DELETE_CONFIRMATION) {
      return NextResponse.json(
        { error: `Type ${DELETE_CONFIRMATION} to confirm.` },
        { status: 400 },
      );
    }
    const roster = await deleteAllForms(user);
    return NextResponse.json({ ok: true, rosterCount: roster.length });
  } catch (error) {
    return errorResponse(error, 500);
  }
}
