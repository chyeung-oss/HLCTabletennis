import { NextResponse } from "next/server";
import { errorResponse, isResponse, requireUser } from "@/lib/api";
import { createActivity, deleteSelectedForms, listActivities } from "@/lib/repository";

const DELETE_CONFIRMATION = "DELETE FORMS";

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
        driveFileId: activity.driveFileId,
        sheetId: activity.sheetId,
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
    const input = {
      name: String(body.name).trim(),
      teacherInCharge: String(body.teacherInCharge).trim(),
      instructorName: String(body.instructorName).trim(),
      instructorEmail: String(body.instructorEmail).trim().toLowerCase(),
      venue: String(body.venue).trim(),
      time: String(body.time).trim(),
    };
    const stream = request.headers.get("accept")?.includes("application/x-ndjson");
    if (!stream) {
      const activity = await createActivity(user, input);
      return NextResponse.json({ activity });
    }

    const encoder = new TextEncoder();
    const bodyStream = new ReadableStream({
      async start(controller) {
        const send = (payload: unknown) => {
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
        };
        try {
          send({ percent: 0, step: "Starting form creation" });
          const activity = await createActivity(user, input, async (update) => {
            send(update);
          });
          send({ percent: 100, step: "Form created", done: true, activity });
        } catch (error) {
          send({
            error: error instanceof Error ? error.message : "Could not create the form.",
          });
        } finally {
          controller.close();
        }
      },
    });
    return new Response(bodyStream, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  const user = await requireUser(["teacher"]);
  if (isResponse(user)) return user;
  try {
    const body = (await request.json()) as { confirm?: string; ids?: string[] };
    if (body.confirm !== DELETE_CONFIRMATION) {
      return NextResponse.json(
        { error: `Type ${DELETE_CONFIRMATION} to confirm.` },
        { status: 400 },
      );
    }
    const ids = Array.isArray(body.ids) ? body.ids.map(String).filter(Boolean) : [];
    if (!ids.length) {
      return NextResponse.json(
        { error: "Select at least one form to delete." },
        { status: 400 },
      );
    }
    const result = await deleteSelectedForms(user, ids);
    return NextResponse.json({
      ok: true,
      deleted: result.deleted,
      rosterCount: result.roster.length,
    });
  } catch (error) {
    return errorResponse(error, 500);
  }
}
