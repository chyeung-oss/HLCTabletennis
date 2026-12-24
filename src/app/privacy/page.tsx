import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy policy · HLC Attendance",
  description:
    "How HLC Attendance uses Google sign-in, Drive, and Sheets for club and team attendance.",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-4 py-10">
      <div className="overflow-hidden rounded-2xl bg-white shadow-lg">
        <div className="bg-orange-500 px-6 py-5 text-white">
          <p className="text-sm uppercase tracking-wide">HLC Attendance</p>
          <h1 className="text-2xl font-bold">Privacy policy</h1>
        </div>
        <div className="space-y-4 px-6 py-6 text-sm leading-6 text-gray-700">
          <p>
            This site is HLC Attendance at{" "}
            <a className="text-orange-700 underline" href="https://hlc-table-tennis.vercel.app">
              https://hlc-table-tennis.vercel.app
            </a>
            .
          </p>
          <p>Google sign-in is used to identify teachers and instructors.</p>
          <p>
            Attendance records are stored in the teacher&apos;s Google Drive and Google
            Sheets.
          </p>
          <p>
            Teacher emails and instructor emails granted by a teacher are used only to
            decide who can open the site.
          </p>
          <p>
            Contact:{" "}
            <a className="text-orange-700 underline" href="mailto:chyeung@hlc.edu.hk">
              chyeung@hlc.edu.hk
            </a>
          </p>
          <p>
            <Link className="text-orange-700 underline" href="/">
              Back to sign-in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
