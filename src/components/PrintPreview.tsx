"use client";

import type { Activity } from "@/lib/types";

export function PrintPreview({ activity }: { activity: Activity }) {
  const rows = Array.from({ length: Math.max(14, activity.sessions.length) }, (_, index) => {
    return activity.sessions[index];
  });

  return (
    <div className="overflow-x-auto">
      <div className="print-sheet mx-auto w-full min-w-[900px] max-w-[1100px] bg-white p-6 text-[12px] text-black shadow-lg">
        <div className="mb-2 text-center text-lg font-bold">
          The HKFYG Lee Shau Kee College
        </div>
        <div className="mb-1 flex justify-between text-xs">
          <span>Contract No.: ________ (For Office Use Only)</span>
          <span>2026-2027 Co-Curricular Activities</span>
        </div>
        <h2 className="mb-3 text-center text-base font-bold">
          Instructor/Coach Attendance Record
        </h2>
        <table className="mb-3 w-full border-collapse border border-black">
          <tbody>
            {[
              ["Name of CCA / Activity", activity.name],
              ["Teacher in-Charge", activity.teacherInCharge],
              ["Name of Instructor", activity.instructorName],
              ["Venue", activity.venue],
              ["Time", activity.time],
            ].map(([label, value]) => (
              <tr key={label}>
                <th className="w-56 border border-black px-2 py-1 text-left">{label}</th>
                <td className="border border-black px-2 py-1">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="w-full border-collapse border border-black text-center">
          <thead>
            <tr>
              <th className="border border-black px-1 py-1" rowSpan={2}>
                Date
              </th>
              <th className="border border-black px-1 py-1" rowSpan={2}>
                Arrival Time
              </th>
              <th className="border border-black px-1 py-1" rowSpan={2}>
                Signature by Instructor
              </th>
              <th className="border border-black px-1 py-1" rowSpan={2}>
                Departure Time
              </th>
              <th className="border border-black px-1 py-1" rowSpan={2}>
                Signature by Instructor
              </th>
              <th className="border border-black px-1 py-1" colSpan={3}>
                For Teacher Use
              </th>
              <th className="border border-black px-1 py-1" colSpan={3}>
                For Office Use
              </th>
            </tr>
            <tr>
              <th className="border border-black px-1 py-1">Total hr(s)</th>
              <th className="border border-black px-1 py-1">No. of students</th>
              <th className="border border-black px-1 py-1">Signature</th>
              <th className="border border-black px-1 py-1">Instructor Fee</th>
              <th className="border border-black px-1 py-1">Checked by</th>
              <th className="border border-black px-1 py-1">Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((session, index) => (
              <tr key={session?.id || index} className="h-12">
                <td className="border border-black px-1">{session?.date || ""}</td>
                <td className="border border-black px-1">{session?.arrival || ""}</td>
                <td className="border border-black px-1">
                  {session?.instructorSignature ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={session.instructorSignature}
                      alt="Instructor signature"
                      className="mx-auto h-10"
                    />
                  ) : null}
                </td>
                <td className="border border-black px-1">{session?.departure || ""}</td>
                <td className="border border-black px-1">
                  {session?.instructorSignature ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={session.instructorSignature}
                      alt="Instructor signature"
                      className="mx-auto h-10"
                    />
                  ) : null}
                </td>
                <td className="border border-black px-1">{session?.hours || ""}</td>
                <td className="border border-black px-1">
                  {session ? session.studentCount : ""}
                </td>
                <td className="border border-black px-1">
                  {session?.teacherSignature ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={session.teacherSignature}
                      alt="Teacher signature"
                      className="mx-auto h-10"
                    />
                  ) : null}
                </td>
                {index === 0 ? (
                  <>
                    <td className="border border-black" rowSpan={rows.length}></td>
                    <td className="border border-black" rowSpan={rows.length}></td>
                    <td className="border border-black" rowSpan={rows.length}></td>
                  </>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs">
          Remarks: Teachers please submit this form to CCA teacher in-charge by the end of
          the activities. Teachers should keep one copy for your own record.
        </p>
      </div>
    </div>
  );
}
