const DEFAULT_TEACHER = "chyeung@hlc.edu.hk";

export function teacherEmails(): string[] {
  const raw = process.env.TEACHER_EMAILS?.trim();
  const list = (raw ? raw.split(",") : [DEFAULT_TEACHER])
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return list.length ? list : [DEFAULT_TEACHER];
}

export function isTeacherEmail(email: string): boolean {
  return teacherEmails().includes(email.trim().toLowerCase());
}

export function googleConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}

export function isVercel(): boolean {
  return Boolean(process.env.VERCEL);
}

export function localPreviewEnabled(): boolean {
  return !googleConfigured() && !isVercel();
}

export function appUrl(): string {
  if (process.env.APP_URL?.trim()) return process.env.APP_URL.trim().replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export function googleRedirectUri(): string {
  return `${appUrl()}/api/auth/callback`;
}

export function missingSetup(): string[] {
  const missing: string[] = [];
  if (!process.env.GOOGLE_CLIENT_ID?.trim()) missing.push("GOOGLE_CLIENT_ID");
  if (!process.env.GOOGLE_CLIENT_SECRET?.trim()) missing.push("GOOGLE_CLIENT_SECRET");
  if (isVercel() && !process.env.SESSION_SECRET?.trim()) missing.push("SESSION_SECRET");
  if (isVercel() && !process.env.APP_URL?.trim() && !process.env.VERCEL_URL) {
    missing.push("APP_URL");
  }
  return missing;
}

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/spreadsheets",
].join(" ");
