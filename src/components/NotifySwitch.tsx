"use client";

import { useEffect, useState } from "react";
import { pushState, turnOffPush, turnOnPush, type PushState } from "@/lib/push-client";
import { ErrorNote } from "./ui";

const HINT: Partial<Record<PushState, string>> = {
  off: "get a notification when someone books or messages you.",
  on: "you'll get a notification for bookings and messages.",
  install: "to get notifications on iPhone: tap Share, then Add to Home Screen, and open UDG from there.",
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
      {state === "on" || state === "off" ? (
        <button type="button" disabled={busy} className={`btn mt-3 ${state === "on" ? "btn-ghost" : "btn-yellow"}`} onClick={flip}>
          {busy ? "…" : state === "on" ? "turn off" : "turn on"}
        </button>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
