"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ErrorNote } from "./ui";

async function post(path: string, data: object): Promise<{ ok: boolean; error: string; username?: string }> {
  try {
    const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
    const reply = await res.json();
    return { ...reply, ok: res.ok, error: res.ok ? "" : (reply.error ?? "That didn't work. Try again.") };
  } catch {
    return { ok: false, error: "No connection. Try again." };
  }
}

function onHash(tell: () => void) {
  window.addEventListener("hashchange", tell);
  return () => window.removeEventListener("hashchange", tell);
}

/** The secret half of the link. Null until the page wakes up. */
function useToken() {
  return useSyncExternalStore(onHash, () => window.location.hash.slice(1), () => null);
}

const talk = (
  <Link href="/contact?about=account" className="hit underline">
    talk to us
  </Link>
);

export function ForgotForm({ on }: { on: boolean }) {
  const [state, setState] = useState<"" | "busy" | "sent">("");
  const [error, setError] = useState("");

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const who = new FormData(event.currentTarget).get("who");
    setState("busy");
    const reply = await post("/api/auth/forgot", { who });
    setError(reply.error);
    setState(reply.ok ? "sent" : "");
  }

  if (!on) {
    return (
      <div className="card">
        <p className="text-sm leading-6">we can&apos;t email links yet. {talk} and say your username, and we&apos;ll get you back in.</p>
      </div>
    );
  }
  if (state === "sent") {
    return (
      <div className="card" role="status">
        <h2 className="text-xl font-semibold">check your email</h2>
        <p className="muted mt-2 text-sm leading-6">if that account has an email on it, a link is on the way. it works once, for an hour. look in spam too.</p>
        <p className="muted mt-3 text-sm leading-6">nothing came? you might not have added an email. {talk}.</p>
      </div>
    );
  }
  return (
    <form onSubmit={send} className="card">
      <label className="muted block text-xs">
        username or email
        <input name="who" required minLength={3} maxLength={254} autoComplete="username" autoCapitalize="none" spellCheck={false} className="mt-1" />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <button disabled={state === "busy"} className="btn btn-yellow btn-wide mt-5">
        {state === "busy" ? "…" : "send the link"}
      </button>
      <p className="muted mt-4 text-sm">
        remembered it?{" "}
        <Link href="/login" className="hit">
          log in
        </Link>
      </p>
    </form>
  );
}

function OldLink({ children }: { children: React.ReactNode }) {
  return (
    <div className="card" role="status">
      <h2 className="text-xl font-semibold">that link&apos;s done</h2>
      <p className="muted mt-2 text-sm leading-6">it was already used, or it&apos;s too old.</p>
      <div className="mt-4">{children}</div>
    </div>
  );
}

export function ResetForm() {
  const router = useRouter();
  const token = useToken();
  const [who, setWho] = useState<string | null>(null);
  const [old, setOld] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    let here = true;
    void post("/api/auth/reset", { token }).then((reply) => {
      if (!here) return;
      if (reply.username) setWho(reply.username);
      else setOld(true);
    });
    return () => {
      here = false;
    };
  }, [token]);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password !== form.get("confirm")) return setError("Passwords don't match.");
    setBusy(true);
    const reply = await post("/api/auth/reset", { token, password });
    if (!reply.ok) {
      setError(reply.error);
      setBusy(false);
      return;
    }
    router.replace("/");
    router.refresh();
  }

  if (old || token === "") {
    return (
      <OldLink>
        <Link href="/forgot" className="btn btn-yellow">
          get a new one
        </Link>
      </OldLink>
    );
  }
  if (!who) return <p className="muted text-sm">checking the link…</p>;
  return (
    <form onSubmit={save} className="card">
      <p className="text-sm">
        for <b>@{who}</b>
      </p>
      <input type="hidden" name="username" value={who} autoComplete="username" readOnly />
      <label className="muted mt-3 block text-xs">
        new password
        <input name="password" type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="mt-1" />
      </label>
      <label className="muted mt-3 block text-xs">
        one more time
        <input name="confirm" type="password" required minLength={8} maxLength={200} autoComplete="new-password" className="mt-1" />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <button disabled={busy} className="btn btn-yellow btn-wide mt-5">
        {busy ? "…" : "save it"}
      </button>
      <p className="muted mt-3 text-xs">this logs you out everywhere else.</p>
    </form>
  );
}

export function ConfirmEmail() {
  const router = useRouter();
  const token = useToken();
  const [state, setState] = useState<"" | "busy" | "done">("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function yes() {
    setState("busy");
    const reply = await post("/api/auth/email", { token });
    setError(reply.error);
    setName(reply.username ?? "");
    setState(reply.ok ? "done" : "");
    if (reply.ok) router.refresh();
  }

  if (token === "") {
    return (
      <OldLink>
        <Link href="/setup" className="btn btn-ghost">
          <span>settings</span>
        </Link>
      </OldLink>
    );
  }
  if (state === "done") {
    return (
      <div className="card" role="status">
        <h2 className="text-xl font-semibold">you&apos;re set</h2>
        <p className="muted mt-2 text-sm leading-6">if you ever forget the password for @{name}, we can email you a way back in.</p>
        <Link href="/" className="btn btn-yellow mt-4">
          home
        </Link>
      </div>
    );
  }
  return (
    <div className="card">
      <p className="text-sm leading-6">tap this to put your email on your account. nobody else sees it.</p>
      <ErrorNote>{error}</ErrorNote>
      <button type="button" disabled={!token || state === "busy"} className="btn btn-yellow btn-wide mt-4" onClick={() => void yes()}>
        {state === "busy" ? "…" : "yeah, it's mine"}
      </button>
    </div>
  );
}
