import { NextResponse } from "next/server";
import { isTeacherEmail, localPreviewEnabled } from "@/lib/config";
import { localInstructorKnown } from "@/lib/local-store";
import { writeSession } from "@/lib/session";

export async function POST(request: Request) {
  if (!localPreviewEnabled()) {
    return NextResponse.json(
      { error: "Local preview sign-in is only available before Google credentials are added." },
      { status: 403 },
    );
  }
  const body = (await request.json()) as { email?: string; name?: string };
  const email = (body.email || "").trim().toLowerCase();
  if (!email) {
    return NextResponse.json({ error: "Enter an email address." }, { status: 400 });
  }
  const teacher = isTeacherEmail(email);
  if (!teacher && !localInstructorKnown(email)) {
    return NextResponse.json(
      {
        error:
          "This email is not a teacher, and no teacher has granted it instructor access yet.",
      },
      { status: 403 },
    );
  }
  await writeSession({
    email,
    name: body.name?.trim() || email,
    role: teacher ? "teacher" : "instructor",
    mode: "local",
  });
  return NextResponse.json({ ok: true });
}
