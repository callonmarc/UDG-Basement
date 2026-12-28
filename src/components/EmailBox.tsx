"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { ErrorNote } from "./ui";

/** Where you put the email that gets you back in. */
export function EmailBox({ email, waiting, username }: { email: string | null; waiting: string | null; username: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(!email && !waiting);
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = sent || waiting;

  async function change(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const remove = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "remove";
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/account/email", {
        method: remove ? "DELETE" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const reply = await res.json();
      if (res.ok) {
        setSent(reply.email ?? "");
        setOpen(remove);
        router.refresh();
      } else setError(reply.error ?? "Could not save it.");
    } catch {
      setError("No connection. Try again.");
    }
    setBusy(false);
  }

  return (
    <section className="card mb-4" id="email">
      <h2 className="text-sm font-semibold">email</h2>
      <p className="muted mt-1 text-sm">{email ? "for getting back in if you forget your password." : "add one, or there's no way to reset your password. nobody else sees it."}</p>
      {email ? <p className="mt-3 text-sm break-all">{email}</p> : null}
      {pending && pending !== email ? (
        <p className="mt-3 text-sm break-words" role="status">
          we sent a link to <b>{pending}</b>. tap it to finish. look in spam too.
        </p>
      ) : null}
      {open ? (
        <form onSubmit={change} className="mt-3 space-y-2">
          <input type="hidden" name="username" value={username} autoComplete="username" readOnly />
          <input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@email.com" aria-label="Your email" />
          <input name="password" type="password" required maxLength={200} autoComplete="current-password" placeholder="your password" aria-label="Your password" />
          <ErrorNote>{error}</ErrorNote>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} className="btn btn-yellow">
              {busy ? "…" : "send the link"}
            </button>
            {email ? (
              <button disabled={busy} value="remove" className="btn btn-ghost" onClick={(event) => event.currentTarget.form?.querySelector("[name=email]")?.removeAttribute("required")}>
                <span>take it off</span>
              </button>
            ) : null}
          </div>
        </form>
      ) : (
        <button type="button" className="btn btn-ghost mt-3" onClick={() => setOpen(true)}>
          <span>{email ? "change it" : "send it again"}</span>
        </button>
      )}
    </section>
  );
}

const KEY = "udg-email-later";
const LATER = 7 * 24 * 60 * 60 * 1000;
const still = () => () => undefined;

function rested() {
  try {
    return Date.now() - Number(localStorage.getItem(KEY) ?? 0) > LATER;
  } catch {
    return true;
  }
}

/** For accounts made before there was a place for an email. */
export function EmailNudge() {
  const due = useSyncExternalStore(still, rested, () => false);
  const [gone, setGone] = useState(false);
  if (!due || gone) return null;
  return (
    <div className="card mb-4 flex items-start gap-3">
      <Link href="/setup#email" className="min-w-0 flex-1">
        <p className="text-sm font-semibold">add your email</p>
        <p className="muted mt-1 text-sm">so you can get back in if you forget your password.</p>
      </Link>
      <button
        type="button"
        aria-label="Not now"
        className="muted grid h-10 w-10 place-items-center"
        onClick={() => {
          try {
            localStorage.setItem(KEY, String(Date.now()));
          } catch {
            /* it comes back next time */
          }
          setGone(true);
        }}
      >
        <X size={18} />
      </button>
    </div>
  );
}
