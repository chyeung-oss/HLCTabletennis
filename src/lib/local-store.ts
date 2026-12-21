import { mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type { Activity, SessionUser } from "./types";
import { canAccessActivity } from "./access";
import { isTeacherEmail } from "./config";
import {
  LOCAL_CREATE_STEPS,
  reportCreateProgress,
  type CreateProgressHandler,
} from "./create-progress";

type Store = { activities: Activity[]; roster: Activity["students"] };

const FILE = path.join(process.cwd(), "data", "store.json");

function readStore(): Store {
  try {
    const parsed = JSON.parse(readFileSync(FILE, "utf8")) as Partial<Store>;
    return {
      activities: parsed.activities || [],
      roster: parsed.roster || [],
    };
  } catch {
    return { activities: [], roster: [] };
  }
}

function writeStore(store: Store) {
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(store, null, 2));
}

function visible(activity: Activity, user: SessionUser): boolean {
  return canAccessActivity(user, activity);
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
  writeStore({ activities: remaining, roster });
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
  return readStore().activities.some(
    (activity) => activity.instructorEmail.toLowerCase() === needle,
  );
}
