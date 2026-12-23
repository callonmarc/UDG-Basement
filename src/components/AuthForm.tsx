"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorNote } from "./ui";

export function AuthForm({ mode }: { mode: "join" | "login" }) {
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
        password,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error ?? "Could not continue.");
      return;
    }
    router.push(mode === "join" ? "/setup" : "/");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card">
      <p className="stamp">{mode === "join" ? "door list" : "back in"}</p>
      <h2 className="text-xl font-semibold">{mode === "join" ? "make an account" : "log in"}</h2>
      <p className="muted mt-1 text-sm">
        {mode === "join" ? "username + password. then you can post." : "use the username you signed up with."}
      </p>
      {mode === "join" && (
        <label className="muted mt-4 block text-xs">
          name
          <input name="displayName" required minLength={2} maxLength={40} autoComplete="name" className="mt-1" />
        </label>
      )}
      <label className="muted mt-3 block text-xs">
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
      <ErrorNote>{error}</ErrorNote>
      <button disabled={busy} className={`btn mt-5 ${mode === "join" ? "btn-yellow" : "btn-blue"}`}>
        {busy ? "…" : mode === "join" ? "join" : "log in"}
      </button>
      <p className="muted mt-4 text-sm">
        {mode === "join" ? (
          <>
            already have one?{" "}
            <Link href="/login" className="hit">
              log in
            </Link>
          </>
        ) : (
          <>
            new here?{" "}
            <Link href="/join" className="hit">
              join
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
