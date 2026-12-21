import { NextResponse } from "next/server";
import { readSession } from "./session";
import type { Role, SessionUser } from "./types";

export async function requireUser(roles?: Role[]): Promise<SessionUser | NextResponse> {
  const user = await readSession();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (roles && !roles.includes(user.role)) {
    return NextResponse.json({ error: "You cannot open this page." }, { status: 403 });
  }
  return user;
}

export function isResponse(value: SessionUser | NextResponse): value is NextResponse {
  return value instanceof NextResponse;
}

export function errorResponse(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : "Request failed.";
  return NextResponse.json({ error: message }, { status });
}
