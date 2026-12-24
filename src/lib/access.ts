import type { Activity, SessionUser } from "./types";

function sameEmail(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

export function canAccessActivity(
  user: SessionUser,
  activity: Pick<Activity, "teacherEmail" | "instructorEmail">,
) {
  if (user.role === "teacher") {
    return sameEmail(activity.teacherEmail, user.email);
  }
  return sameEmail(activity.instructorEmail, user.email);
}
