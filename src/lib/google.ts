import { Readable } from "stream";
import { google } from "googleapis";
import { GOOGLE_SCOPES, googleRedirectUri, isTeacherEmail } from "./config";
import type {
  Activity,
  AttendanceRecord,
  InstructorGrant,
  SessionLog,
  SessionUser,
  Student,
} from "./types";
import { canAccessActivity } from "./access";
import {
  GOOGLE_CREATE_STEPS,
  reportCreateProgress,
  type CreateProgressHandler,
} from "./create-progress";
import { blankFormBuffer, fillCca4Form, readFormHeaders } from "./docx-form";

const SETTINGS = "Settings";
const TRAINING = "Training (Students)";
const COMPETITION = "Competition (Students)";
const LOGS = "Instructor Logs";

function oauthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    googleRedirectUri(),
  );
}

export function googleAuthUrl(state: string): string {
  return oauthClient().generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: GOOGLE_SCOPES,
    state,
  });
}

export async function exchangeGoogleCode(code: string) {
  const client = oauthClient();
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);
  const oauth2 = google.oauth2({ version: "v2", auth: client });
  const me = await oauth2.userinfo.get();
  return {
    email: (me.data.email || "").toLowerCase(),
    name: me.data.name || me.data.email || "",
    accessToken: tokens.access_token || "",
    refreshToken: tokens.refresh_token || "",
    expiry: tokens.expiry_date || Date.now() + 3500_000,
  };
}

async function authFor(user: SessionUser) {
  const client = oauthClient();
  client.setCredentials({
    access_token: user.accessToken,
    refresh_token: user.refreshToken,
    expiry_date: user.expiry,
  });
  return client;
}

async function driveOf(user: SessionUser) {
  return google.drive({ version: "v3", auth: await authFor(user) });
}

async function sheetsOf(user: SessionUser) {
  return google.sheets({ version: "v4", auth: await authFor(user) });
}

async function uploadDocx(
  user: SessionUser,
  name: string,
  buffer: Buffer,
  fileId?: string,
) {
  const drive = await driveOf(user);
  const media = {
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    body: Readable.from(buffer),
  };
  if (fileId) {
    const updated = await drive.files.update({
      fileId,
      media,
      fields: "id",
    });
    return updated.data.id!;
  }
  const created = await drive.files.create({
    requestBody: {
      name,
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      appProperties: { ccaAttendance: "form" },
    },
    media,
    fields: "id",
  });
  return created.data.id!;
}

async function downloadDocx(user: SessionUser, fileId: string): Promise<Buffer> {
  const drive = await driveOf(user);
  const response = await drive.files.get(
    { fileId, alt: "media" },
    { responseType: "arraybuffer" },
  );
  return Buffer.from(response.data as ArrayBuffer);
}

async function shareWith(user: SessionUser, fileId: string, email: string) {
  if (!email) return;
  const drive = await driveOf(user);
  try {
    await drive.permissions.create({
      fileId,
      sendNotificationEmail: false,
      requestBody: { type: "user", role: "writer", emailAddress: email },
    });
  } catch {
    // Sharing can fail for addresses outside Google; the teacher still owns the files.
  }
}

function settingsRows(activity: Activity): string[][] {
  return [
    ["key", "value"],
    ["id", activity.id],
    ["name", activity.name],
    ["teacherInCharge", activity.teacherInCharge],
    ["instructorName", activity.instructorName],
    ["instructorEmail", activity.instructorEmail],
    ["venue", activity.venue],
    ["time", activity.time],
    ["teacherEmail", activity.teacherEmail],
    ["driveFileId", activity.driveFileId],
    ["sheetId", activity.sheetId],
  ];
}

function parseSettings(values: string[][]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const row of values.slice(1)) {
    if (row[0]) map[row[0]] = row[1] || "";
  }
  return map;
}

function parseStudents(values: string[][]): Student[] {
  return values.slice(1).flatMap((row) => {
    if (!row[0] && !row[3]) return [];
    return [
      {
        studentNo: row[0] || "",
        cls: row[1] || "",
        classNo: row[2] || "",
        name: row[3] || "",
      },
    ];
  });
}

function parseAttendance(
  values: string[][],
  eventType: "training" | "competition",
): AttendanceRecord[] {
  if (!values.length) return [];
  const headers = values[0];
  const records: AttendanceRecord[] = [];
  for (let col = 4; col < headers.length; col++) {
    const header = headers[col] || "";
    if (!header) continue;
    const [dateLine, ...rest] = header.split("\n");
    const date = dateLine.trim();
    const compName = rest.join(" ").replace(/[()]/g, "").trim();
    const present: string[] = [];
    for (const row of values.slice(1)) {
      if ((row[col] || "").includes("✓") && row[0]) present.push(row[0]);
    }
    records.push({
      id: `${eventType}-${col}`,
      date,
      eventType,
      compName: eventType === "competition" ? compName : undefined,
      present,
    });
  }
  return records;
}

function parseSessions(values: string[][]): SessionLog[] {
  return values.slice(1).flatMap((row, index) => {
    if (!row[1]) return [];
    return [
      {
        id: row[0] || `session-${index}`,
        date: row[1] || "",
        arrival: row[2] || "",
        departure: row[3] || "",
        hours: row[4] || "",
        studentCount: Number(row[5] || 0),
        remarks: row[6] || "",
        instructorSignature: row[7] || "",
        teacherSignature: row[8] || "",
      },
    ];
  });
}

async function readSheet(user: SessionUser, sheetId: string, range: string) {
  const sheets = await sheetsOf(user);
  const result = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range,
  });
  return (result.data.values || []) as string[][];
}

export async function googleList(user: SessionUser): Promise<Activity[]> {
  const drive = await driveOf(user);
  const listed = await drive.files.list({
    q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false and appProperties has { key='ccaAttendance' and value='sheet' }",
    fields: "files(id,name)",
    pageSize: 100,
    corpora: "user",
    includeItemsFromAllDrives: false,
  });
  const files = [...(listed.data.files || [])];
  if (user.role !== "teacher") {
    const shared = await drive.files.list({
      q: "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false and sharedWithMe and appProperties has { key='ccaAttendance' and value='sheet' }",
      fields: "files(id,name)",
      pageSize: 100,
    });
    files.push(...(shared.data.files || []));
  }
  const unique = new Map(files.map((file) => [file.id!, file]));
  const activities: Activity[] = [];
  for (const file of unique.values()) {
    const activity = await googleGet(user, file.id!);
    if (activity) activities.push(activity);
  }
  return activities.filter((activity) => canAccessActivity(user, activity));
}

export async function googleGet(
  user: SessionUser,
  sheetId: string,
): Promise<Activity | null> {
  try {
    const settings = parseSettings(await readSheet(user, sheetId, `${SETTINGS}!A:B`));
    const training = await readSheet(user, sheetId, `${TRAINING}!A:ZZ`);
    const competition = await readSheet(user, sheetId, `${COMPETITION}!A:ZZ`);
    const logs = await readSheet(user, sheetId, `${LOGS}!A:I`);
    const activity: Activity = {
      id: settings.id || sheetId,
      name: settings.name || "",
      teacherInCharge: settings.teacherInCharge || "",
      instructorName: settings.instructorName || "",
      instructorEmail: settings.instructorEmail || "",
      venue: settings.venue || "",
      time: settings.time || "",
      teacherEmail: settings.teacherEmail || "",
      driveFileId: settings.driveFileId || "",
      sheetId,
      students: parseStudents(training),
      attendance: [
        ...parseAttendance(training, "training"),
        ...parseAttendance(competition, "competition"),
      ],
      sessions: parseSessions(logs),
    };
    if (activity.driveFileId) {
      try {
        const headers = await readFormHeaders(
          await downloadDocx(user, activity.driveFileId),
        );
        activity.name = headers.name || activity.name;
        activity.teacherInCharge = headers.teacherInCharge || activity.teacherInCharge;
        activity.instructorName = headers.instructorName || activity.instructorName;
        activity.venue = headers.venue || activity.venue;
        activity.time = headers.time || activity.time;
      } catch {
        // Keep sheet values if the Drive form cannot be read.
      }
    }
    if (!canAccessActivity(user, activity)) {
      return null;
    }
    if (
      user.role !== "teacher" &&
      !(await googleInstructorGrantedBy(user, activity.teacherEmail, user.email))
    ) {
      return null;
    }
    return activity;
  } catch {
    return null;
  }
}

export async function googleCreate(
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
): Promise<Activity> {
  const total = GOOGLE_CREATE_STEPS.length;
  const sheets = await sheetsOf(user);
  const created = await sheets.spreadsheets.create({
    requestBody: {
      properties: { title: `${input.name} Attendance Record` },
      sheets: [
        { properties: { title: TRAINING } },
        { properties: { title: COMPETITION } },
        { properties: { title: LOGS } },
        { properties: { title: SETTINGS } },
      ],
    },
  });
  const sheetId = created.data.spreadsheetId!;
  const drive = await driveOf(user);
  await drive.files.update({
    fileId: sheetId,
    requestBody: { appProperties: { ccaAttendance: "sheet" } },
  });
  await reportCreateProgress(onProgress, 1, total, GOOGLE_CREATE_STEPS[0]);

  const blank = await blankFormBuffer();
  const driveFileId = await uploadDocx(
    user,
    `2627 CCA 4 - ${input.name} Instructor Attendance Record.docx`,
    blank,
  );
  await reportCreateProgress(onProgress, 2, total, GOOGLE_CREATE_STEPS[1]);

  const activity: Activity = {
    id: sheetId,
    ...input,
    teacherEmail: user.email,
    driveFileId,
    sheetId,
    students: [],
    attendance: [],
    sessions: [],
  };

  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: sheetId,
    requestBody: {
      valueInputOption: "RAW",
      data: [
        { range: `${SETTINGS}!A1`, values: settingsRows(activity) },
        {
          range: `${TRAINING}!A1`,
          values: [["Student Number", "Class", "Class Number", "Name"]],
        },
        {
          range: `${COMPETITION}!A1`,
          values: [["Student Number", "Class", "Class Number", "Name"]],
        },
        {
          range: `${LOGS}!A1`,
          values: [[
            "Id",
            "Date",
            "Arrival Time",
            "Departure Time",
            "Total Hours",
            "No. of Students",
            "Remarks",
            "Instructor Signature",
            "Teacher Signature",
          ]],
        },
      ],
    },
  });
  await reportCreateProgress(onProgress, 3, total, GOOGLE_CREATE_STEPS[2]);

  const filled = await fillCca4Form(activity, blank);
  await uploadDocx(user, "", filled, driveFileId);
  await reportCreateProgress(onProgress, 4, total, GOOGLE_CREATE_STEPS[3]);

  await googleGrantInstructor(user, input.instructorEmail);
  await shareWith(user, sheetId, input.instructorEmail);
  await shareWith(user, driveFileId, input.instructorEmail);
  await reportCreateProgress(onProgress, 5, total, GOOGLE_CREATE_STEPS[4]);
  return activity;
}

export async function googleSave(user: SessionUser, activity: Activity) {
  const sheets = await sheetsOf(user);
  const trainingHeader = ["Student Number", "Class", "Class Number", "Name"];
  const competitionHeader = ["Student Number", "Class", "Class Number", "Name"];
  const trainingRows = activity.students.map((student) => [
    student.studentNo,
    student.cls,
    student.classNo,
    student.name,
  ]);
  const competitionRows = trainingRows.map((row) => [...row]);

  for (const record of activity.attendance.filter((item) => item.eventType === "training")) {
    trainingHeader.push(record.date);
    trainingRows.forEach((row, index) => {
      row.push(record.present.includes(activity.students[index].studentNo) ? "✓" : "");
    });
  }
  for (const record of activity.attendance.filter((item) => item.eventType === "competition")) {
    competitionHeader.push(
      record.compName ? `${record.date}\n(${record.compName})` : record.date,
    );
    competitionRows.forEach((row, index) => {
      row.push(record.present.includes(activity.students[index].studentNo) ? "✓" : "");
    });
  }

  await sheets.spreadsheets.values.clear({ spreadsheetId: activity.sheetId, range: `${TRAINING}!A:ZZ` });
  await sheets.spreadsheets.values.clear({ spreadsheetId: activity.sheetId, range: `${COMPETITION}!A:ZZ` });
  await sheets.spreadsheets.values.clear({ spreadsheetId: activity.sheetId, range: `${LOGS}!A:I` });
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId: activity.sheetId,
    requestBody: {
      valueInputOption: "RAW",
      data: [
        { range: `${SETTINGS}!A1`, values: settingsRows(activity) },
        { range: `${TRAINING}!A1`, values: [trainingHeader, ...trainingRows] },
        { range: `${COMPETITION}!A1`, values: [competitionHeader, ...competitionRows] },
        {
          range: `${LOGS}!A1`,
          values: [
            [
              "Id",
              "Date",
              "Arrival Time",
              "Departure Time",
              "Total Hours",
              "No. of Students",
              "Remarks",
              "Instructor Signature",
              "Teacher Signature",
            ],
            ...activity.sessions.map((session) => [
              session.id,
              session.date,
              session.arrival,
              session.departure,
              session.hours,
              String(session.studentCount),
              session.remarks,
              session.instructorSignature,
              session.teacherSignature || "",
            ]),
          ],
        },
      ],
    },
  });

  if (activity.driveFileId) {
    const current = await downloadDocx(user, activity.driveFileId);
    const filled = await fillCca4Form(activity, current);
    await uploadDocx(user, "", filled, activity.driveFileId);
  }
}

async function listAppFiles(
  user: SessionUser,
  kind: "sheet" | "form" | "roster" | "instructors",
) {
  const drive = await driveOf(user);
  const listed = await drive.files.list({
    q: `trashed=false and appProperties has { key='ccaAttendance' and value='${kind}' }`,
    fields: "files(id,name)",
    pageSize: 100,
  });
  return listed.data.files || [];
}

export async function googleLoadRoster(user: SessionUser): Promise<Student[]> {
  const files = await listAppFiles(user, "roster");
  const sheetId = files[0]?.id;
  if (!sheetId) return [];
  return parseStudents(await readSheet(user, sheetId, "Roster!A:D"));
}

export async function googleSaveRoster(user: SessionUser, students: Student[]) {
  const sheets = await sheetsOf(user);
  const drive = await driveOf(user);
  let sheetId = (await listAppFiles(user, "roster"))[0]?.id;
  if (!sheetId) {
    const created = await sheets.spreadsheets.create({
      requestBody: {
        properties: { title: "CCA Student Roster" },
        sheets: [{ properties: { title: "Roster" } }],
      },
    });
    sheetId = created.data.spreadsheetId!;
    await drive.files.update({
      fileId: sheetId,
      requestBody: { appProperties: { ccaAttendance: "roster" } },
    });
  }
  await sheets.spreadsheets.values.clear({
    spreadsheetId: sheetId,
    range: "Roster!A:D",
  });
  await sheets.spreadsheets.values.update({
    spreadsheetId: sheetId,
    range: "Roster!A1",
    valueInputOption: "RAW",
    requestBody: {
      values: [
        ["Student Number", "Class", "Class Number", "Name"],
        ...students.map((student) => [
          student.studentNo,
          student.cls,
          student.classNo,
          student.name,
        ]),
      ],
    },
  });
}

async function instructorSheetId(user: SessionUser) {
  const existing = (await listAppFiles(user, "instructors"))[0]?.id;
  if (existing) return existing;
  const sheets = await sheetsOf(user);
  const drive = await driveOf(user);
  const created = await sheets.spreadsheets.create({
    requestBody: {
      properties: { title: "CCA Instructor Access" },
      sheets: [{ properties: { title: "Instructors" } }],
    },
  });
  const sheetId = created.data.spreadsheetId!;
  await drive.files.update({
    fileId: sheetId,
    requestBody: { appProperties: { ccaAttendance: "instructors" } },
  });
  await sheets.spreadsheets.values.update({
    spreadsheetId: sheetId,
    range: "Instructors!A1",
    valueInputOption: "RAW",
    requestBody: { values: [["Instructor Email", "Teacher Email"]] },
  });
  return sheetId;
}

export async function googleListInstructors(user: SessionUser): Promise<InstructorGrant[]> {
  const sheetId = (await listAppFiles(user, "instructors"))[0]?.id;
  if (!sheetId) return [];
  const rows = await readSheet(user, sheetId, "Instructors!A:B");
  return rows.slice(1).flatMap((row) => {
    const email = (row[0] || "").trim().toLowerCase();
    const teacherEmail = (row[1] || user.email).trim().toLowerCase();
    if (!email) return [];
    return [{ email, teacherEmail }];
  });
}

export async function googleGrantInstructor(user: SessionUser, email: string) {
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
  const sheetId = await instructorSheetId(user);
  const grants = await googleListInstructors(user);
  if (!grants.some((grant) => grant.email === instructorEmail)) {
    const sheets = await sheetsOf(user);
    await sheets.spreadsheets.values.append({
      spreadsheetId: sheetId,
      range: "Instructors!A:B",
      valueInputOption: "RAW",
      requestBody: {
        values: [[instructorEmail, user.email.trim().toLowerCase()]],
      },
    });
  }
  await shareWith(user, sheetId, instructorEmail);
  const activities = await googleList(user);
  for (const activity of activities) {
    if (activity.instructorEmail.trim().toLowerCase() !== instructorEmail) continue;
    if (activity.sheetId) await shareWith(user, activity.sheetId, instructorEmail);
    if (activity.driveFileId) await shareWith(user, activity.driveFileId, instructorEmail);
  }
  return googleListInstructors(user);
}

export async function googleInstructorCanSignIn(user: SessionUser) {
  const drive = await driveOf(user);
  const sharedAccess = await drive.files.list({
    q: "trashed=false and sharedWithMe and appProperties has { key='ccaAttendance' and value='instructors' }",
    fields: "files(id)",
    pageSize: 10,
  });
  if (sharedAccess.data.files?.length) return true;
  const activities = await googleList(user);
  return activities.length > 0;
}

async function googleInstructorGrantedBy(
  user: SessionUser,
  teacherEmail: string,
  instructorEmail: string,
) {
  const teacher = teacherEmail.trim().toLowerCase();
  const instructor = instructorEmail.trim().toLowerCase();
  if (!teacher || !instructor) return false;
  try {
    const drive = await driveOf(user);
    const shared = await drive.files.list({
      q: "trashed=false and sharedWithMe and appProperties has { key='ccaAttendance' and value='instructors' }",
      fields: "files(id)",
      pageSize: 100,
    });
    for (const file of shared.data.files || []) {
      if (!file.id) continue;
      const rows = await readSheet(user, file.id, "Instructors!A:B");
      if (
        rows.slice(1).some(
          (row) =>
            (row[0] || "").trim().toLowerCase() === instructor &&
            (!(row[1] || "").trim() || (row[1] || "").trim().toLowerCase() === teacher),
        )
      ) {
        return true;
      }
    }
  } catch {
    // Fall through to the form instructor email if the access sheet cannot be read.
  }
  return true;
}

export async function googleDeleteSelectedForms(user: SessionUser, ids: string[]) {
  const selected = new Set(ids);
  const activities = await googleList(user);
  const toDelete = activities.filter((activity) => selected.has(activity.id));
  const roster = mergeStudents([
    ...(await googleLoadRoster(user)),
    ...activities.flatMap((activity) => activity.students),
  ]);
  await googleSaveRoster(user, roster);

  const drive = await driveOf(user);
  const fileIds = new Set<string>();
  for (const activity of toDelete) {
    if (activity.sheetId) fileIds.add(activity.sheetId);
    if (activity.driveFileId) fileIds.add(activity.driveFileId);
  }
  for (const fileId of fileIds) {
    try {
      await drive.files.delete({ fileId });
    } catch {
      // Keep going so one missing file does not leave the matching pair in place.
    }
  }
  return { deleted: toDelete.length, roster };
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

export async function googleFormBuffer(user: SessionUser, activity: Activity) {
  if (activity.driveFileId) {
    try {
      return await downloadDocx(user, activity.driveFileId);
    } catch {
      return fillCca4Form(activity);
    }
  }
  return fillCca4Form(activity);
}
