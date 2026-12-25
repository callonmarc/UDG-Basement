"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorNote } from "./ui";

export function AuthForm({ mode, canEmail = false, producer = false }: { mode: "join" | "login"; canEmail?: boolean; /** Came from the producer link, so their beats are next. */ producer?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirm") ?? "");
    if (mode === "join" && password !== confirm) {
      setBusy(false);
      setError("Passwords don't match.");
      return;
    }
    const res = await fetch(mode === "join" ? "/api/auth/signup" : "/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        displayName: form.get("displayName"),
        username: form.get("username"),
        email: form.get("email") ?? "",
        password,
        as: producer ? "producer" : "",
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Could not continue.");
      return;
    }
    router.push(producer ? "/beats?new=pack" : mode === "join" ? "/setup" : "/");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card">
      {mode === "join" && (
        <label className="muted block text-xs">
          name
          <input name="displayName" required minLength={2} maxLength={40} autoComplete="name" className="mt-1" />
        </label>
      )}
      <label className={`muted block text-xs ${mode === "join" ? "mt-3" : ""}`}>
        username
        <input
          name="username"
          required
          minLength={3}
          maxLength={20}
          autoComplete="username"
          className="mt-1"
        />
      </label>
      <label className="muted mt-3 block text-xs">
        password
        <input
          name="password"
          type="password"
          required
          minLength={mode === "join" ? 8 : 1}
          maxLength={200}
          autoComplete={mode === "join" ? "new-password" : "current-password"}
          className="mt-1"
        />
      </label>
      {mode === "join" && (
        <label className="muted mt-3 block text-xs">
          confirm password
          <input
            name="confirm"
            type="password"
            required
            minLength={8}
            maxLength={200}
            autoComplete="new-password"
            className="mt-1"
          />
        </label>
      )}
      {mode === "join" && canEmail ? (
        <label className="muted mt-3 block text-xs">
          email (optional, but it&apos;s the only way to reset your password)
          <input name="email" type="email" maxLength={254} autoComplete="email" className="mt-1" />
        </label>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
      <button disabled={busy} className={`btn btn-wide mt-5 ${mode === "join" ? "btn-yellow" : "btn-blue"}`}>
        {busy ? "…" : mode === "join" ? "join" : "log in"}
      </button>
      {mode === "join" ? (
        <p className="muted mt-3 text-xs">
          joining means you&apos;re good with the{" "}
          <Link href="/terms" className="hit underline">
            terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="hit underline">
            privacy
          </Link>
          .
        </p>
      ) : null}
      {mode === "login" ? (
        <p className="mt-4 text-sm">
          <Link href="/forgot" className="hit">
            forgot your password?
          </Link>
        </p>
      ) : null}
      <p className="muted mt-4 text-sm">
        {mode === "join" ? (
          <>
            already have one?{" "}
            <Link href={producer ? "/login?to=beats" : "/login"} className="hit">
              log in
            </Link>
          </>
        ) : (
          <>
            new here?{" "}
            <Link href={producer ? "/producers" : "/join"} className="hit">
              join
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
