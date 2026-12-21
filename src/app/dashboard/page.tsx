"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { PrintPreview } from "@/components/PrintPreview";
import { SignaturePad } from "@/components/SignaturePad";
import { hoursFromTimes, studentCountForDate } from "@/lib/hours";
import type { Activity, ActivitySummary, AttendanceRecord } from "@/lib/types";

type User = { email: string; name: string; role: "teacher" | "instructor"; mode: string };
type Tab = "mark" | "edit" | "add" | "log" | "preview" | "new" | "delete" | "instructors";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [activities, setActivities] = useState<ActivitySummary[]>([]);
  const [activityId, setActivityId] = useState("");
  const [activity, setActivity] = useState<Activity | null>(null);
  const [tab, setTab] = useState<Tab>("mark");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const teacherTabs: { id: Tab; label: string }[] = [
    { id: "mark", label: "Mark" },
    { id: "edit", label: "Edit" },
    { id: "add", label: "Add Student" },
    { id: "log", label: "Instructor" },
    { id: "preview", label: "Print" },
    { id: "new", label: "New form" },
    { id: "instructors", label: "Instructors" },
    { id: "delete", label: "Delete forms" },
  ];
  const instructorTabs: { id: Tab; label: string }[] = [
    { id: "mark", label: "Mark" },
    { id: "log", label: "Instructor" },
  ];
  const tabs = user?.role === "teacher" ? teacherTabs : instructorTabs;

  async function loadActivities() {
    const response = await fetch("/api/activities");
    if (response.status === 401) {
      router.replace("/");
      return;
    }
    const data = await response.json();
    setActivities(data.activities || []);
    if (!activityId && data.activities?.[0]) setActivityId(data.activities[0].id);
  }

  async function loadActivity(id: string) {
    if (!id) {
      setActivity(null);
      return;
    }
    const response = await fetch(`/api/activities/${id}`);
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not open activity.");
      return;
    }
    setActivity(data.activity);
  }

  useEffect(() => {
    fetch("/api/me")
      .then(async (response) => {
        if (!response.ok) {
          router.replace("/");
          return;
        }
        const data = await response.json();
        setUser(data.user);
      })
      .catch(() => router.replace("/"));
  }, [router]);

  useEffect(() => {
    if (!user) return;
    fetch("/api/activities")
      .then(async (response) => {
        if (response.status === 401) {
          router.replace("/");
          return;
        }
        const data = await response.json();
        setActivities(data.activities || []);
        if (data.activities?.[0]) {
          setActivityId((current) => current || data.activities[0].id);
        }
      })
      .catch(() => setError("Could not load activities."));
  }, [user, router]);

  useEffect(() => {
    if (!activityId) return;
    fetch(`/api/activities/${activityId}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          setError(data.error || "Could not open activity.");
          return;
        }
        setActivity(data.activity);
      })
      .catch(() => setError("Could not open activity."));
  }, [activityId]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
  }

  if (!user) {
    return <p className="p-8 text-center">Loading…</p>;
  }

  return (
    <div className="min-h-screen">
      <header className="no-print bg-orange-500 px-4 py-4 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide">CCA attendance</p>
            <h1 className="text-xl font-bold">Club and team attendance</h1>
          </div>
          <div className="text-right text-sm">
            <p>
              {user.email} · {user.role}
            </p>
            <button className="underline" onClick={logout}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-5">
        <div className="no-print rounded-xl bg-white p-4 shadow">
          <label className="mb-1 block text-sm font-medium">Activity</label>
          <select
            className="w-full rounded-lg border border-gray-200 px-3 py-2"
            value={activityId}
            onChange={(event) => setActivityId(event.target.value)}
          >
            <option value="">Select an activity</option>
            {activities.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          {user.mode === "local" ? (
            <p className="mt-2 text-sm text-orange-800">
              Local preview is on. Google Drive and Sheets will be used after Google
              credentials are added.
            </p>
          ) : null}
        </div>

        <div className="no-print flex flex-wrap gap-2">
          {tabs.map((item) => (
            <button
              key={item.id}
              className={`rounded-full px-4 py-2 text-sm font-semibold ${
                tab === item.id ? "bg-orange-500 text-white" : "bg-white text-gray-700"
              }`}
              onClick={() => {
                setTab(item.id);
                setStatus("");
                setError("");
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error ? <p className="no-print text-sm text-red-600">{error}</p> : null}
        {status ? <p className="no-print text-sm text-green-700">{status}</p> : null}

        {tab === "new" && user.role === "teacher" ? (
          <NewForm
            onCreated={async (id) => {
              await loadActivities();
              setActivityId(id);
              setTab("add");
              setStatus("Form created. Add students next.");
            }}
            onError={setError}
          />
        ) : null}

        {tab === "instructors" && user.role === "teacher" ? (
          <InstructorAccess
            onGranted={(email) =>
              setStatus(`${email} can now open student attendance marking and their instructor page.`)
            }
            onError={setError}
          />
        ) : null}

        {tab !== "new" && tab !== "delete" && tab !== "instructors" && !activityId ? (
          <p className="rounded-xl bg-white p-4 shadow">
            {user.role === "teacher"
              ? "Create a new form, then select the activity."
              : "No activity is assigned to this instructor yet."}
          </p>
        ) : null}

        {activity && tab === "mark" ? (
          <MarkPanel
            activity={activity}
            onSaved={async () => {
              await loadActivity(activity.id);
              setStatus("Attendance saved.");
            }}
            onError={setError}
          />
        ) : null}
        {activity && tab === "edit" && user.role === "teacher" ? (
          <EditPanel
            activity={activity}
            onSaved={async () => {
              await loadActivity(activity.id);
              setStatus("Attendance updated.");
            }}
            onError={setError}
          />
        ) : null}
        {activity && tab === "add" && user.role === "teacher" ? (
          <AddPanel
            activity={activity}
            onSaved={async () => {
              await loadActivity(activity.id);
              setStatus("Students added.");
            }}
            onError={setError}
          />
        ) : null}
        {activity && tab === "log" ? (
          <LogPanel
            activity={activity}
            role={user.role}
            onSaved={async () => {
              await loadActivity(activity.id);
              setStatus("Instructor session saved and written to the form.");
            }}
            onError={setError}
          />
        ) : null}
        {tab === "delete" && user.role === "teacher" ? (
          <DeleteForms
            activities={activities}
            onDeleted={async (deleted, rosterCount) => {
              const response = await fetch("/api/activities");
              const data = await response.json();
              const remaining = data.activities || [];
              setActivities(remaining);
              const nextId = remaining[0]?.id || "";
              setActivityId(nextId);
              if (!nextId) setActivity(null);
              setStatus(
                `${deleted} form${deleted === 1 ? "" : "s"} deleted. Unselected forms and the student roster were kept (${rosterCount} student${rosterCount === 1 ? "" : "s"}).`,
              );
            }}
            onError={setError}
          />
        ) : null}
        {activity && tab === "preview" && user.role === "teacher" ? (
          <div className="space-y-3">
            <div className="no-print flex gap-2">
              <button
                className="rounded-lg bg-orange-500 px-4 py-2 font-semibold text-white"
                onClick={() => window.print()}
              >
                Print
              </button>
              <a
                className="rounded-lg bg-gray-900 px-4 py-2 font-semibold text-white"
                href={`/api/activities/${activity.id}/form?download=1`}
              >
                Download filled form
              </a>
            </div>
            <PrintPreview activity={activity} />
          </div>
        ) : null}
      </main>
    </div>
  );
}

function InstructorAccess({
  onGranted,
  onError,
}: {
  onGranted: (email: string) => void;
  onError: (message: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [instructors, setInstructors] = useState<{ email: string }[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/instructors")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          onError(data.error || "Could not load instructor access.");
          return;
        }
        setInstructors(data.instructors || []);
      })
      .catch(() => onError("Could not load instructor access."));
  }, [onError]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const response = await fetch("/api/instructors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      onError(data.error || "Could not grant instructor access.");
      return;
    }
    setInstructors(data.instructors || []);
    onGranted(email.trim().toLowerCase());
    setEmail("");
  }

  return (
    <form className="space-y-3 rounded-xl bg-white p-4 shadow" onSubmit={submit}>
      <h2 className="text-lg font-semibold">Grant instructor access</h2>
      <p className="text-sm text-gray-600">
        Enter an instructor email to let that person open student attendance marking
        and their own instructor attendance page. They will only see forms you shared
        with them.
      </p>
      <label className="block text-sm">
        Instructor email
        <input
          className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="instructor@example.com"
        />
      </label>
      <button
        className="w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white disabled:opacity-50"
        disabled={busy}
      >
        Grant access
      </button>
      <div className="space-y-1">
        <p className="text-sm font-medium">Instructors with access</p>
        {instructors.length ? (
          instructors.map((item) => (
            <p key={item.email} className="rounded-lg border border-gray-200 px-3 py-2 text-sm">
              {item.email}
            </p>
          ))
        ) : (
          <p className="text-sm text-gray-600">No instructor has been granted access yet.</p>
        )}
      </div>
    </form>
  );
}

function DeleteForms({
  activities,
  onDeleted,
  onError,
}: {
  activities: ActivitySummary[];
  onDeleted: (deleted: number, rosterCount: number) => void;
  onError: (message: string) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected.length) {
      onError("Select at least one form to delete.");
      return;
    }
    if (confirm !== "DELETE FORMS") {
      onError("Type DELETE FORMS to confirm.");
      return;
    }
    setBusy(true);
    const response = await fetch("/api/activities", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm, ids: selected }),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      onError(data.error || "Could not delete the selected forms.");
      return;
    }
    setSelected([]);
    setConfirm("");
    onDeleted(Number(data.deleted || 0), Number(data.rosterCount || 0));
  }

  return (
    <form className="space-y-3 rounded-xl border border-red-200 bg-white p-4 shadow" onSubmit={submit}>
      <h2 className="text-lg font-semibold text-red-700">Delete forms</h2>
      <p className="text-sm text-gray-700">
        Tick the CCA 4 forms to delete. Each selected form and its matching attendance
        sheet will be removed from Google Drive and from this site. Unselected forms
        and the student roster are kept. This cannot be undone from the site.
      </p>
      {activities.length ? (
        <div className="space-y-2">
          {activities.map((item) => (
            <label
              key={item.id}
              className="flex items-start gap-3 rounded-lg border border-gray-200 p-3"
            >
              <input
                type="checkbox"
                className="mt-1"
                checked={selected.includes(item.id)}
                onChange={() => toggle(item.id)}
              />
              <span>
                <span className="block font-medium">{item.name}</span>
                <span className="block text-sm text-gray-600">
                  CCA 4 form: 2627 CCA 4 - {item.name} Instructor Attendance Record.docx
                </span>
                <span className="block text-sm text-gray-600">
                  Attendance sheet: {item.name} Attendance Record
                </span>
              </span>
            </label>
          ))}
        </div>
      ) : (
        <p className="text-sm text-gray-700">There are no forms to delete.</p>
      )}
      <label className="block text-sm">
        Type DELETE FORMS to confirm
        <input
          className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
        />
      </label>
      <button
        className="w-full rounded-lg bg-red-600 px-4 py-3 font-semibold text-white disabled:opacity-50"
        disabled={
          busy || confirm !== "DELETE FORMS" || selected.length === 0 || activities.length === 0
        }
      >
        Delete selected forms
      </button>
    </form>
  );
}

function NewForm({
  onCreated,
  onError,
}: {
  onCreated: (id: string) => void;
  onError: (message: string) => void;
}) {
  const [form, setForm] = useState({
    name: "",
    teacherInCharge: "",
    instructorName: "",
    instructorEmail: "",
    venue: "",
    time: "",
  });
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [step, setStep] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setPercent(0);
    setStep("Starting form creation");
    try {
      const response = await fetch("/api/activities", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson",
        },
        body: JSON.stringify(form),
      });
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}));
        onError(data.error || "Could not create the form.");
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let activityId = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const eventData = JSON.parse(line) as {
            percent?: number;
            step?: string;
            done?: boolean;
            error?: string;
            activity?: { id: string };
          };
          if (eventData.error) {
            onError(eventData.error);
            return;
          }
          flushSync(() => {
            if (typeof eventData.percent === "number") setPercent(eventData.percent);
            if (eventData.step) setStep(eventData.step);
          });
          if (eventData.activity?.id) activityId = eventData.activity.id;
        }
      }
      if (!activityId) {
        onError("Could not create the form.");
        return;
      }
      flushSync(() => {
        setPercent(100);
        setStep("Form created");
      });
      await new Promise((resolve) => setTimeout(resolve, 500));
      onCreated(activityId);
    } catch {
      onError("Could not create the form.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-3 rounded-xl bg-white p-4 shadow" onSubmit={submit}>
      <h2 className="text-lg font-semibold">Create a new CCA 4 form</h2>
      <p className="text-sm text-gray-600">
        This puts a blank CCA 4 form in the teacher&apos;s Google Drive and creates a
        Google Sheet for the activity. Until Google is connected, the form is kept in
        local preview storage.
      </p>
      {(
        [
          ["name", "Name of CCA / Activity"],
          ["teacherInCharge", "Teacher in-Charge"],
          ["instructorName", "Name of Instructor"],
          ["instructorEmail", "Instructor email"],
          ["venue", "Venue"],
          ["time", "Time"],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="block text-sm">
          {label}
          <input
            className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
            value={form[key]}
            onChange={(event) => setForm({ ...form, [key]: event.target.value })}
          />
        </label>
      ))}
      {busy ? (
        <div className="space-y-2 rounded-lg border border-orange-200 bg-orange-50 p-3">
          <p className="text-sm font-semibold text-orange-900">
            Creating form and attendance sheet… {percent}%
          </p>
          <div className="h-3 overflow-hidden rounded-full bg-orange-100">
            <div
              className="h-3 rounded-full bg-orange-500"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="text-sm text-orange-900">{step}</p>
        </div>
      ) : null}
      <button
        className="w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white disabled:opacity-50"
        disabled={busy}
      >
        {busy ? `Creating… ${percent}%` : "Create form"}
      </button>
    </form>
  );
}

function StudentChecks({
  activity,
  selected,
  onChange,
}: {
  activity: Activity;
  selected: string[];
  onChange: (value: string[]) => void;
}) {
  if (!activity.students.length) {
    return <p className="text-sm text-gray-600">No students registered yet.</p>;
  }
  return (
    <div className="max-h-72 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
      {activity.students.map((student) => {
        const checked = selected.includes(student.studentNo);
        return (
          <label key={student.studentNo} className="flex items-center gap-2 rounded p-2 hover:bg-orange-50">
            <input
              type="checkbox"
              checked={checked}
              onChange={() =>
                onChange(
                  checked
                    ? selected.filter((id) => id !== student.studentNo)
                    : [...selected, student.studentNo],
                )
              }
            />
            {student.name} ({student.cls} - {student.classNo})
          </label>
        );
      })}
    </div>
  );
}

function MarkPanel({
  activity,
  onSaved,
  onError,
}: {
  activity: Activity;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [eventType, setEventType] = useState<"training" | "competition">("training");
  const [compName, setCompName] = useState("");
  const [date, setDate] = useState("");
  const [present, setPresent] = useState<string[]>([]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const response = await fetch(`/api/activities/${activity.id}/attendance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, eventType, compName, present }),
    });
    const data = await response.json();
    if (!response.ok) {
      onError(data.error || "Could not save attendance.");
      return;
    }
    onSaved();
  }

  return (
    <form className="space-y-3 rounded-xl bg-white p-4 shadow" onSubmit={submit}>
      <label className="block text-sm">
        Event type
        <select
          className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
          value={eventType}
          onChange={(event) => setEventType(event.target.value as "training" | "competition")}
        >
          <option value="training">Training</option>
          <option value="competition">Competition</option>
        </select>
      </label>
      {eventType === "competition" ? (
        <label className="block text-sm">
          Competition name
          <input
            className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
            value={compName}
            onChange={(event) => setCompName(event.target.value)}
          />
        </label>
      ) : null}
      <label className="block text-sm">
        Date
        <input
          type="date"
          className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      </label>
      <StudentChecks activity={activity} selected={present} onChange={setPresent} />
      <button className="w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white">
        Submit attendance
      </button>
    </form>
  );
}

function EditPanel({
  activity,
  onSaved,
  onError,
}: {
  activity: Activity;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [eventType, setEventType] = useState<"training" | "competition">("training");
  const records = activity.attendance.filter((item) => item.eventType === eventType);
  const [recordId, setRecordId] = useState(records[0]?.id || "");
  const current = records.find((item) => item.id === recordId) || records[0];
  const [present, setPresent] = useState<string[]>(current?.present || []);

  function choose(record: AttendanceRecord | undefined) {
    setRecordId(record?.id || "");
    setPresent(record?.present || []);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const response = await fetch(`/api/activities/${activity.id}/attendance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordId, present, eventType, date: current?.date }),
    });
    const data = await response.json();
    if (!response.ok) {
      onError(data.error || "Could not update attendance.");
      return;
    }
    onSaved();
  }

  return (
    <form className="space-y-3 rounded-xl bg-white p-4 shadow" onSubmit={submit}>
      <label className="block text-sm">
        Event type
        <select
          className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
          value={eventType}
          onChange={(event) => {
            const nextType = event.target.value as "training" | "competition";
            const next = activity.attendance.filter((item) => item.eventType === nextType);
            setEventType(nextType);
            choose(next[0]);
          }}
        >
          <option value="training">Training</option>
          <option value="competition">Competition</option>
        </select>
      </label>
      <label className="block text-sm">
        Past event
        <select
          className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
          value={recordId}
          onChange={(event) =>
            choose(records.find((item) => item.id === event.target.value))
          }
        >
          {records.length ? null : <option value="">No past events</option>}
          {records.map((record) => (
            <option key={record.id} value={record.id}>
              {record.date}
              {record.compName ? ` (${record.compName})` : ""}
            </option>
          ))}
        </select>
      </label>
      <StudentChecks activity={activity} selected={present} onChange={setPresent} />
      <button className="w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white">
        Update attendance
      </button>
    </form>
  );
}

function AddPanel({
  activity,
  onSaved,
  onError,
}: {
  activity: Activity;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [text, setText] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    const response = await fetch(`/api/activities/${activity.id}/students`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const data = await response.json();
    if (!response.ok) {
      onError(data.error || "Could not add students.");
      return;
    }
    setText("");
    onSaved();
  }
  return (
    <form className="space-y-3 rounded-xl bg-white p-4 shadow" onSubmit={submit}>
      <p className="text-sm text-gray-600">
        Paste one student per line: Student No, Class, Class No, Full Name.
      </p>
      <textarea
        className="h-40 w-full rounded-lg border border-gray-200 px-3 py-2 font-mono text-sm"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={"20261234, 3A, 15, Chan Tai Man\n20261235, 3A, 16, Lee Siu Ming"}
      />
      <p className="text-sm text-gray-600">{activity.students.length} student(s) on the roster.</p>
      <button className="w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white">
        Add all students
      </button>
    </form>
  );
}

function LogPanel({
  activity,
  role,
  onSaved,
  onError,
}: {
  activity: Activity;
  role: "teacher" | "instructor";
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [date, setDate] = useState("");
  const [arrival, setArrival] = useState("");
  const [departure, setDeparture] = useState("");
  const [hours, setHours] = useState("");
  const [remarks, setRemarks] = useState("");
  const [instructorSignature, setInstructorSignature] = useState("");
  const [teacherSignature, setTeacherSignature] = useState("");
  const count = useMemo(
    () => (date ? studentCountForDate(activity.attendance, date) : 0),
    [activity.attendance, date],
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    const response = await fetch(`/api/activities/${activity.id}/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date,
        arrival,
        departure,
        hours: hours || hoursFromTimes(arrival, departure),
        remarks,
        instructorSignature,
        teacherSignature,
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      onError(data.error || "Could not save the session.");
      return;
    }
    onSaved();
  }

  return (
    <form className="space-y-3 rounded-xl bg-white p-4 shadow" onSubmit={submit}>
      <label className="block text-sm">
        Date
        <input
          type="date"
          className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          Arrival time
          <input
            type="time"
            className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
            value={arrival}
            onChange={(event) => {
              const next = event.target.value;
              setArrival(next);
              if (next && departure) setHours(hoursFromTimes(next, departure));
            }}
          />
        </label>
        <label className="block text-sm">
          Departure time
          <input
            type="time"
            className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
            value={departure}
            onChange={(event) => {
              const next = event.target.value;
              setDeparture(next);
              if (arrival && next) setHours(hoursFromTimes(arrival, next));
            }}
          />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          Total hour(s)
          <input
            className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
            value={hours}
            onChange={(event) => setHours(event.target.value)}
          />
        </label>
        <label className="block text-sm">
          No. of students
          <input
            className="mt-1 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2"
            value={date ? String(count) : ""}
            readOnly
          />
        </label>
      </div>
      <label className="block text-sm">
        Remarks
        <input
          className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"
          value={remarks}
          onChange={(event) => setRemarks(event.target.value)}
        />
      </label>
      <SignaturePad
        label="Instructor signature"
        value={instructorSignature}
        onChange={setInstructorSignature}
      />
      {role === "teacher" ? (
        <SignaturePad
          label="Teacher signature"
          value={teacherSignature}
          onChange={setTeacherSignature}
        />
      ) : null}
      <button className="w-full rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white">
        Save session
      </button>
      {activity.sessions.length ? (
        <ul className="space-y-1 text-sm text-gray-700">
          {activity.sessions.map((session) => (
            <li key={session.id}>
              {session.date}: {session.arrival}-{session.departure}, {session.hours} hr,{" "}
              {session.studentCount} students
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
