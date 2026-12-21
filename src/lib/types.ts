export type Role = "teacher" | "instructor";

export type Student = {
  studentNo: string;
  cls: string;
  classNo: string;
  name: string;
};

export type AttendanceRecord = {
  id: string;
  date: string;
  eventType: "training" | "competition";
  compName?: string;
  present: string[];
};

export type SessionLog = {
  id: string;
  date: string;
  arrival: string;
  departure: string;
  hours: string;
  studentCount: number;
  remarks: string;
  instructorSignature: string;
  teacherSignature?: string;
};

export type Activity = {
  id: string;
  name: string;
  teacherInCharge: string;
  instructorName: string;
  instructorEmail: string;
  venue: string;
  time: string;
  teacherEmail: string;
  driveFileId: string;
  sheetId: string;
  students: Student[];
  attendance: AttendanceRecord[];
  sessions: SessionLog[];
};

export type SessionUser = {
  email: string;
  name: string;
  role: Role;
  mode: "google" | "local";
  accessToken?: string;
  refreshToken?: string;
  expiry?: number;
};

export type InstructorGrant = {
  email: string;
  teacherEmail: string;
};

export type ActivitySummary = {
  id: string;
  name: string;
  instructorName: string;
  instructorEmail: string;
  venue: string;
  time: string;
  driveFileId: string;
  sheetId: string;
};
