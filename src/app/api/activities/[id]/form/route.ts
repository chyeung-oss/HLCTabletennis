import { NextResponse } from "next/server";
import { errorResponse, isResponse, requireUser } from "@/lib/api";
import { filledForm, getActivity } from "@/lib/repository";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await requireUser(["teacher"]);
  if (isResponse(user)) return user;
  try {
    const { id } = await context.params;
    const activity = await getActivity(user, id);
    if (!activity) {
      return NextResponse.json({ error: "Activity not found." }, { status: 404 });
    }
    const url = new URL(request.url);
    if (url.searchParams.get("download") === "1") {
      const buffer = await filledForm(user, id);
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": `attachment; filename="CCA4-${activity.name.replace(/[^\w.-]+/g, "_")}.docx"`,
        },
      });
    }
    return NextResponse.json({ activity });
  } catch (error) {
    return errorResponse(error, 500);
  }
}
