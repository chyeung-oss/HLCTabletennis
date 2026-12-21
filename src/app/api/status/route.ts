import { NextResponse } from "next/server";
import {
  googleConfigured,
  localPreviewEnabled,
  missingSetup,
  teacherEmails,
} from "@/lib/config";

export async function GET() {
  return NextResponse.json({
    googleConfigured: googleConfigured(),
    localPreview: localPreviewEnabled(),
    missing: missingSetup(),
    teacherEmails: teacherEmails(),
  });
}
