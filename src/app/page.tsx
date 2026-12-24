"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Status = {
  googleConfigured: boolean;
  localPreview: boolean;
  missing: string[];
  teacherEmails: string[];
};

export default function HomePage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [email, setEmail] = useState("chyeung@hlc.edu.hk");
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("error");
    fetch("/api/me")
      .then((response) => (response.ok ? router.replace("/dashboard") : null))
      .catch(() => null);
    fetch("/api/status")
      .then((response) => response.json())
      .then((data: Status) => {
        setStatus(data);
        if (code === "access") {
          setError("This Google account is not a teacher or assigned instructor.");
        }
        if (code === "oauth") setError("Google sign-in did not finish. Try again.");
      })
      .catch(() => setError("Could not load sign-in status."));
  }, [router]);

  async function localSignIn(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/auth/local", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Sign-in failed.");
      return;
    }
    router.push("/dashboard");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-10">
      <div className="overflow-hidden rounded-2xl bg-white shadow-lg">
        <div className="bg-orange-500 px-6 py-5 text-white">
          <p className="text-sm uppercase tracking-wide">CCA attendance</p>
          <h1 className="text-2xl font-bold">Club and team attendance</h1>
        </div>
        <div className="space-y-4 px-6 py-6">
          <p className="text-sm text-gray-600">
            Sign in to mark student attendance, log instructor sessions, and fill the
            CCA 4 form.
          </p>
          {status?.googleConfigured ? (
            <a
              href="/api/auth/google"
              className="block rounded-lg bg-orange-500 px-4 py-3 text-center font-semibold text-white"
            >
              Sign in with Google
            </a>
          ) : (
            <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm">
              <p className="font-semibold">Google sign-in is not configured yet.</p>
              <p className="mt-1">
                Add {status?.missing.join(", ") || "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET"}{" "}
                to use Google sign-in and the teacher&apos;s Drive.
              </p>
            </div>
          )}
          {status?.localPreview ? (
            <form className="space-y-3" onSubmit={localSignIn}>
              <p className="text-sm text-gray-600">
                Local preview sign-in is on until Google credentials are added. Teacher
                email: {status.teacherEmails.join(", ")}. An instructor can sign in after
                a teacher grants that email access.
              </p>
              <input
                className="w-full rounded-lg border border-gray-200 px-3 py-2"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Email"
              />
              <button className="w-full rounded-lg bg-gray-900 px-4 py-3 font-semibold text-white">
                Continue with email
              </button>
            </form>
          ) : null}
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <p className="text-sm text-gray-600">
            <Link className="text-orange-700 underline" href="/privacy">
              Privacy policy
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
