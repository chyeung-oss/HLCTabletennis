import { mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type { Activity, InstructorGrant, SessionUser } from "./types";
import { canAccessActivity } from "./access";
import { isTeacherEmail } from "./config";
import {
  LOCAL_CREATE_STEPS,
  reportCreateProgress,
  type CreateProgressHandler,
} from "./create-progress";

type Store = {
  activities: Activity[];
  roster: Activity["students"];
  instructors: InstructorGrant[];
};

const FILE = path.join(process.cwd(), "data", "store.json");

function readStore(): Store {
  try {
    const parsed = JSON.parse(readFileSync(FILE, "utf8")) as Partial<Store>;
    const activities = parsed.activities || [];
    return {
      activities,
      roster: parsed.roster || [],
      instructors: mergeGrants(parsed.instructors || [], grantsFromActivities(activities)),
    };
  } catch {
    return { activities: [], roster: [], instructors: [] };
  }
}

function writeStore(store: Store) {
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(store, null, 2));
}

function visible(activity: Activity, user: SessionUser): boolean {
  if (!canAccessActivity(user, activity)) return false;
  if (user.role === "teacher") return true;
  return localInstructorGrantedBy(activity.teacherEmail, user.email);
}

export function localList(user: SessionUser): Activity[] {
  return readStore().activities.filter((activity) => visible(activity, user));
}

export function localGet(user: SessionUser, id: string): Activity | null {
  const activity = readStore().activities.find((item) => item.id === id);
  if (!activity || !visible(activity, user)) return null;
  return activity;
}

export function localSave(activity: Activity) {
  const store = readStore();
  const index = store.activities.findIndex((item) => item.id === activity.id);
  if (index >= 0) store.activities[index] = activity;
  else store.activities.push(activity);
  writeStore(store);
}

export async function localCreate(
  user: SessionUser,
  input: Omit<Activity, "id" | "teacherEmail" | "driveFileId" | "sheetId" | "students" | "attendance" | "sessions">,
  onProgress?: CreateProgressHandler,
): Promise<Activity> {
  if (!isTeacherEmail(user.email)) {
    throw new Error("Only a teacher can create a form.");
  }
  const total = LOCAL_CREATE_STEPS.length;
  const id = randomUUID();
  const activity: Activity = {
    ...input,
    id,
    teacherEmail: user.email,
    driveFileId: "",
    sheetId: "",
    students: [...readStore().roster],
    attendance: [],
    sessions: [],
  };
  localSave(activity);
  await reportCreateProgress(onProgress, 1, total, LOCAL_CREATE_STEPS[0]);
  await pauseForLocalPreview();

  activity.driveFileId = `local-form-${id}`;
  activity.sheetId = `local-sheet-${id}`;
  localSave(activity);
  localGrantInstructor(user, activity.instructorEmail);
  await reportCreateProgress(onProgress, 2, total, LOCAL_CREATE_STEPS[1]);
  await pauseForLocalPreview();
  return activity;
}

function pauseForLocalPreview() {
  return new Promise((resolve) => setTimeout(resolve, 400));
}

export function localRoster(): Activity["students"] {
  return readStore().roster;
}

export function localSaveRoster(students: Activity["students"]) {
  const store = readStore();
  store.roster = students;
  writeStore(store);
}

export function localDeleteSelectedForms(user: SessionUser, ids: string[]) {
  const store = readStore();
  const selected = new Set(ids);
  const roster = mergeStudents([
    ...store.roster,
    ...store.activities.flatMap((activity) => activity.students),
  ]);
  const remaining = store.activities.filter(
    (activity) => !(selected.has(activity.id) && visible(activity, user)),
  );
  const deleted = store.activities.length - remaining.length;
  writeStore({ activities: remaining, roster, instructors: store.instructors });
  return { deleted, roster };
}

function mergeStudents(students: Activity["students"]) {
  const seen = new Set<string>();
  const roster: Activity["students"] = [];
  for (const student of students) {
    if (!student.studentNo || seen.has(student.studentNo)) continue;
    seen.add(student.studentNo);
    roster.push(student);
  }
  return roster;
}

export function localInstructorKnown(email: string): boolean {
  const needle = email.trim().toLowerCase();
  return readStore().instructors.some((grant) => grant.email === needle);
}

export function localListInstructors(user: SessionUser): InstructorGrant[] {
  return readStore().instructors.filter(
    (grant) => grant.teacherEmail === user.email.trim().toLowerCase(),
  );
}

export function localGrantInstructor(user: SessionUser, email: string): InstructorGrant[] {
  if (user.role !== "teacher" || !isTeacherEmail(user.email)) {
    throw new Error("Only a teacher can grant instructor access.");
  }
  const instructorEmail = email.trim().toLowerCase();
  if (!instructorEmail || !instructorEmail.includes("@")) {
    throw new Error("Enter an instructor email.");
  }
  if (isTeacherEmail(instructorEmail)) {
    throw new Error("That email is already a teacher.");
  }
  const store = readStore();
  const teacherEmail = user.email.trim().toLowerCase();
  if (
    !store.instructors.some(
      (grant) => grant.email === instructorEmail && grant.teacherEmail === teacherEmail,
    )
  ) {
    store.instructors.push({ email: instructorEmail, teacherEmail });
    writeStore(store);
  }
  return localListInstructors(user);
}

function localInstructorGrantedBy(teacherEmail: string, instructorEmail: string) {
  const teacher = teacherEmail.trim().toLowerCase();
  const instructor = instructorEmail.trim().toLowerCase();
  return readStore().instructors.some(
    (grant) => grant.teacherEmail === teacher && grant.email === instructor,
  );
}

function grantsFromActivities(activities: Activity[]): InstructorGrant[] {
  return activities.flatMap((activity) => {
    const email = activity.instructorEmail.trim().toLowerCase();
    const teacherEmail = activity.teacherEmail.trim().toLowerCase();
    if (!email || !teacherEmail) return [];
    return [{ email, teacherEmail }];
  });
}

function mergeGrants(left: InstructorGrant[], right: InstructorGrant[]) {
  const seen = new Set<string>();
  const grants: InstructorGrant[] = [];
  for (const grant of [...left, ...right]) {
    const email = grant.email.trim().toLowerCase();
    const teacherEmail = grant.teacherEmail.trim().toLowerCase();
    const key = `${teacherEmail}|${email}`;
    if (!email || !teacherEmail || seen.has(key)) continue;
    seen.add(key);
    grants.push({ email, teacherEmail });
  }
  return grants;
}
