import { randomUUID } from "crypto";
import { googleConfigured } from "./config";
import {
  GOOGLE_CREATE_STEPS,
  LOCAL_CREATE_STEPS,
  reportCreateProgress,
  type CreateProgressHandler,
} from "./create-progress";
import { fillCca4Form } from "./docx-form";
import {
  googleCreate,
  googleDeleteSelectedForms,
  googleFormBuffer,
  googleGet,
  googleGrantInstructor,
  googleList,
  googleListInstructors,
  googleLoadRoster,
  googleSave,
  googleSaveRoster,
} from "./google";
import { studentCountForDate } from "./hours";
import {
  localCreate,
  localDeleteSelectedForms,
  localGet,
  localGrantInstructor,
  localList,
  localListInstructors,
  localRoster,
  localSave,
  localSaveRoster,
} from "./local-store";
import type {
  Activity,
  AttendanceRecord,
  SessionLog,
  SessionUser,
  Student,
} from "./types";

function googleEnabled(user: SessionUser) {
  return user.mode === "google" && googleConfigured();
}

export async function listActivities(user: SessionUser) {
  return googleEnabled(user) ? googleList(user) : localList(user);
}

export async function getActivity(user: SessionUser, id: string) {
  return googleEnabled(user) ? googleGet(user, id) : localGet(user, id);
}

export async function createActivity(
  user: SessionUser,
  input: {
    name: string;
    teacherInCharge: string;
    instructorName: string;
    instructorEmail: string;
    venue: string;
    time: string;
  },
  onProgress?: CreateProgressHandler,
) {
  if (user.role !== "teacher") throw new Error("Only a teacher can create a form.");
  const google = googleEnabled(user);
  const steps = google ? GOOGLE_CREATE_STEPS : LOCAL_CREATE_STEPS;
  const activity = google
    ? await googleCreate(user, input, onProgress)
    : await localCreate(user, input, onProgress);
  const roster = google ? await googleLoadRoster(user) : localRoster();
  if (roster.length) {
    activity.students = roster;
  }
  await saveActivity(user, activity);
  await reportCreateProgress(
    onProgress,
    steps.length,
    steps.length,
    steps[steps.length - 1],
  );
  if (!google) {
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return activity;
}

export async function saveActivity(user: SessionUser, activity: Activity) {
  if (googleEnabled(user)) await googleSave(user, activity);
  else localSave(activity);
}

export async function addStudents(
  user: SessionUser,
  id: string,
  students: Student[],
) {
  if (user.role !== "teacher") throw new Error("Only a teacher can add students.");
  const activity = await requireActivity(user, id);
  const existing = new Set(activity.students.map((student) => student.studentNo));
  for (const student of students) {
    if (!existing.has(student.studentNo)) {
      activity.students.push(student);
      existing.add(student.studentNo);
    }
  }
  await saveActivity(user, activity);
  const roster = mergeStudents([
    ...(googleEnabled(user) ? await googleLoadRoster(user) : localRoster()),
    ...activity.students,
  ]);
  if (googleEnabled(user)) await googleSaveRoster(user, roster);
  else localSaveRoster(roster);
  return activity;
}

export async function listInstructors(user: SessionUser) {
  if (user.role !== "teacher") throw new Error("Only a teacher can view instructor access.");
  return googleEnabled(user) ? googleListInstructors(user) : localListInstructors(user);
}

export async function grantInstructor(user: SessionUser, email: string) {
  if (user.role !== "teacher") throw new Error("Only a teacher can grant instructor access.");
  return googleEnabled(user)
    ? googleGrantInstructor(user, email)
    : localGrantInstructor(user, email);
}

export async function deleteSelectedForms(user: SessionUser, ids: string[]) {
  if (user.role !== "teacher") throw new Error("Only a teacher can delete forms.");
  if (googleEnabled(user)) return googleDeleteSelectedForms(user, ids);
  return localDeleteSelectedForms(user, ids);
}

function mergeStudents(students: Student[]) {
  const seen = new Set<string>();
  const roster: Student[] = [];
  for (const student of students) {
    if (!student.studentNo || seen.has(student.studentNo)) continue;
    seen.add(student.studentNo);
    roster.push(student);
  }
  return roster;
}

export async function markAttendance(
  user: SessionUser,
  id: string,
  input: {
    date: string;
    eventType: "training" | "competition";
    compName?: string;
    present: string[];
    recordId?: string;
  },
) {
  const activity = await requireActivity(user, id);
  if (input.eventType === "competition" && !input.compName?.trim() && !input.recordId) {
    throw new Error("Competition name is required.");
  }
  if (input.recordId) {
    const record = activity.attendance.find((item) => item.id === input.recordId);
    if (!record) throw new Error("Past attendance was not found.");
    record.present = input.present;
  } else {
    const existing = activity.attendance.find(
      (item) =>
        item.eventType === input.eventType &&
        item.date === input.date &&
        (input.eventType === "training" || item.compName === input.compName),
    );
    if (existing) existing.present = input.present;
    else {
      const record: AttendanceRecord = {
        id: randomUUID(),
        date: input.date,
        eventType: input.eventType,
        compName: input.compName,
        present: input.present,
      };
      activity.attendance.push(record);
    }
  }
  for (const session of activity.sessions) {
    session.studentCount = studentCountForDate(activity.attendance, session.date);
  }
  await saveActivity(user, activity);
  return activity;
}

export async function saveSession(
  user: SessionUser,
  id: string,
  input: Omit<SessionLog, "id" | "studentCount"> & { id?: string },
) {
  const activity = await requireActivity(user, id);
  const studentCount = studentCountForDate(activity.attendance, input.date);
  if (input.id) {
    const session = activity.sessions.find((item) => item.id === input.id);
    if (!session) throw new Error("Session was not found.");
    Object.assign(session, input, { studentCount });
  } else {
    activity.sessions.push({
      ...input,
      id: randomUUID(),
      studentCount,
    });
  }
  activity.sessions.sort((a, b) => a.date.localeCompare(b.date));
  await saveActivity(user, activity);
  return activity;
}

export async function filledForm(user: SessionUser, id: string) {
  const activity = await requireActivity(user, id);
  if (googleEnabled(user)) return googleFormBuffer(user, activity);
  return fillCca4Form(activity);
}

async function requireActivity(user: SessionUser, id: string) {
  const activity = await getActivity(user, id);
  if (!activity) throw new Error("Activity not found.");
  return activity;
}
