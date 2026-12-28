"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { pushState, turnOffPush, turnOnPush, type PushState } from "@/lib/push-client";
import { NEWS_KINDS, type NewsKind } from "@/lib/types";
import { ErrorNote } from "./ui";

const HINT: Partial<Record<PushState, string>> = {
  off: "know when somebody messages you, books you, or likes what you posted.",
  on: "messages and bookings always come through. pick the rest.",
  install: "iPhones only do notifications once UDG is on your home screen.",
  blocked: "notifications are blocked. turn them on for UDG in your phone or browser settings.",
};

/** `quiet` hides it once there's nothing left to do. */
export function NotifySwitch({ quiet = false }: { quiet?: boolean }) {
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    pushState().then(setState, () => setState("unsupported"));
  }, []);

  async function flip() {
    setBusy(true);
    setError("");
    try {
      if (state === "on") {
        await turnOffPush();
        setState("off");
      } else {
        setState(await turnOnPush());
      }
    } catch {
      setError("Couldn't change notifications. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const hint = HINT[state];
  if (!hint || (quiet && state === "on" && !error)) return null;
  return (
    <div className="card mb-4">
      <p className="text-sm font-semibold">notifications</p>
      <p className="muted mt-1 text-sm">{hint}</p>
      {state === "install" ? (
        <Link href="/app" className="btn btn-yellow mt-3">
          show me how
        </Link>
      ) : null}
      {state === "on" || state === "off" ? (
        <button type="button" disabled={busy} className={`btn mt-3 ${state === "on" ? "btn-ghost" : "btn-yellow"}`} onClick={flip}>
          <span>{busy ? "…" : state === "on" ? "turn off" : "turn on"}</span>
        </button>
      ) : null}
      {state === "on" && !quiet ? <Kinds /> : null}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

/** One switch for each kind of news. */
function Kinds() {
  const [off, setOff] = useState<NewsKind[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/push/quiet")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data && setOff(data.quiet))
      .catch(() => undefined);
  }, []);

  async function flip(kind: NewsKind) {
    if (!off) return;
    const quiet = !off.includes(kind);
    const put = (on: boolean) => setOff((now) => [...(now ?? []).filter((item) => item !== kind), ...(on ? [kind] : [])]);
    put(quiet);
    setError("");
    const ok = await fetch("/api/push/quiet", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, quiet }),
    }).then((res) => res.ok, () => false);
    if (ok) return;
    put(!quiet);
    setError("Couldn't change that. Try again.");
  }

  if (!off) return null;
  return (
    <div className="mt-3">
      {NEWS_KINDS.map((item) => (
        <button key={item.id} type="button" role="switch" aria-checked={!off.includes(item.id)} className="flip-line" onClick={() => void flip(item.id)}>
          <span>{item.label}</span>
          <i aria-hidden />
        </button>
      ))}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
