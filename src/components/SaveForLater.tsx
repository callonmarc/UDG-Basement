"use client";

import { useState } from "react";
import { Bookmark } from "lucide-react";
import { savedNow, touchSaved } from "@/lib/touched";

/** Keeps a beat or clip under "saved" on your own page. */
export function SaveForLater({ kind, id, saved, className = "", size }: { kind: "post" | "listing"; id: string; saved: boolean; className?: string; size?: number }) {
  const [on, setOn] = useState(() => savedNow(id, saved));
  const [busy, setBusy] = useState(false);

  async function flip() {
    if (busy) return;
    const next = !on;
    setOn(next);
    setBusy(true);
    const ok = await fetch("/api/save", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind, id, on: next }),
    }).then((res) => res.ok, () => false);
    if (ok) touchSaved(id, next);
    else setOn(!next);
    setBusy(false);
  }

  return (
    <button type="button" className={`keep ${on ? "on" : ""} ${className}`} aria-pressed={on} aria-label={on ? "Saved for later" : "Save for later"} onClick={() => void flip()}>
      {size ? <Bookmark size={size} fill={on ? "currentColor" : "none"} aria-hidden /> : null}
      <span>{on ? "saved" : "save"}</span>
    </button>
  );
}
