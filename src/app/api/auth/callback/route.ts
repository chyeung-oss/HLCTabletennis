import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isTeacherEmail } from "@/lib/config";
import { exchangeGoogleCode, googleInstructorCanSignIn } from "@/lib/google";
import { writeSession } from "@/lib/session";
import type { SessionUser } from "@/lib/types";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const store = await cookies();
  const expected = store.get("cca_oauth_state")?.value;
  store.delete("cca_oauth_state");
  if (!code || !state || !expected || state !== expected) {
    return NextResponse.redirect(new URL("/?error=oauth", url.origin));
  }

  try {
    const googleUser = await exchangeGoogleCode(code);
    if (!googleUser.email) {
      return NextResponse.redirect(new URL("/?error=email", url.origin));
    }
    const teacher = isTeacherEmail(googleUser.email);
    const session: SessionUser = {
      email: googleUser.email,
      name: googleUser.name,
      role: teacher ? "teacher" : "instructor",
      mode: "google",
      accessToken: googleUser.accessToken,
      refreshToken: googleUser.refreshToken,
      expiry: googleUser.expiry,
    };
    if (!teacher) {
      const allowed = await googleInstructorCanSignIn(session);
      if (!allowed) {
        return NextResponse.redirect(new URL("/?error=access", url.origin));
      }
    }
    await writeSession(session);
    return NextResponse.redirect(new URL("/dashboard", url.origin));
  } catch {
    return NextResponse.redirect(new URL("/?error=oauth", url.origin));
  }
}
