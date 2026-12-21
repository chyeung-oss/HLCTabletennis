import { mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type { Activity, SessionUser } from "./types";
import { isTeacherEmail } from "./config";

type Store = { activities: Activity[] };

const FILE = path.join(process.cwd(), "data", "store.json");

function readStore(): Store {
  try {
    return JSON.parse(readFileSync(FILE, "utf8")) as Store;
  } catch {
    return { activities: [] };
  }
}

function writeStore(store: Store) {
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(store, null, 2));
}

function visible(activity: Activity, user: SessionUser): boolean {
  if (user.role === "teacher") return true;
  return activity.instructorEmail.toLowerCase() === user.email.toLowerCase();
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

export function localCreate(
  user: SessionUser,
  input: Omit<Activity, "id" | "teacherEmail" | "driveFileId" | "sheetId" | "students" | "attendance" | "sessions">,
): Activity {
  if (!isTeacherEmail(user.email)) {
    throw new Error("Only a teacher can create a form.");
  }
  const id = randomUUID();
  const activity: Activity = {
    ...input,
    id,
    teacherEmail: user.email,
    driveFileId: `local-form-${id}`,
    sheetId: `local-sheet-${id}`,
    students: [],
    attendance: [],
    sessions: [],
  };
  localSave(activity);
  return activity;
}

export function localInstructorKnown(email: string): boolean {
  const needle = email.trim().toLowerCase();
  return readStore().activities.some(
    (activity) => activity.instructorEmail.toLowerCase() === needle,
  );
}
