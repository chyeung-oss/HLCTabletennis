# CCA Attendance

Universal club and team attendance site for HKFYG Lee Shau Kee College CCA activities. It keeps the current training/competition marking, past-attendance edits, bulk student add, and instructor session log, and fills the official CCA 4 Instructor/Coach Attendance Record.

This app is a Next.js project for the existing Vercel project `hlc-table-tennis`.

## What it does

- Google sign-in. Teachers get the full site, including Edit. Each teacher can see, open, edit, and delete only the forms they created. A teacher can grant an instructor email access to student attendance marking and that instructor's own attendance page. Instructors only see forms the teacher shared with them.
- Teacher creates a form: the updated CCA 4 template is copied into that teacher's Google Drive, plus a Google Sheet for the activity. The create-form screen shows a progress percentage that updates as each step finishes.
- Selecting an activity reads the Drive form and writes activity, Teacher in-Charge, Name of Instructor, venue, time, and each session's date, arrival, departure, hours, student count, and signatures.
- Student count fills from the attendance just marked.
- Instructor signs on screen (iPad and phone). The signature is placed on the form.
- In-app print preview of the filled form.
- Teachers can select forms to delete after typing DELETE FORMS. Only the selected CCA 4 files and matching attendance sheets are removed. Unselected forms and the student roster are kept. Instructors cannot see this function.

Teacher access is limited to emails in `TEACHER_EMAILS`. The default teacher email is `chyeung@hlc.edu.hk`. A teacher sees only forms whose `teacherEmail` matches their signed-in email. Instructor access is granted by a teacher from the Instructors tab.

The public privacy policy is at `/privacy` and does not require sign-in.

## Local run

```bash
npm install
npm run dev
```

If Google credentials are missing, local preview sign-in is available on this machine only. Vercel deployments require Google sign-in.

## Vercel environment variables

Set these on the existing `hlc-table-tennis` project. Do not invent values.

| Name | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `SESSION_SECRET` | Random string used to sign the session cookie |
| `APP_URL` | Public site URL, for example `https://hlc-table-tennis.vercel.app` |
| `TEACHER_EMAILS` | Optional. Defaults to `chyeung@hlc.edu.hk` |

Google Cloud setup:

1. Create an OAuth client of type Web application.
2. Enable Google Drive API and Google Sheets API.
3. Add authorized redirect URI: `{APP_URL}/api/auth/callback`
4. Consent screen scopes: email, profile, Drive file access, Sheets.

OAuth uses the signed-in teacher's Drive. Instructor files are shared with the instructor email on the activity.
