"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { REPORT_REASONS, type ReportKind, type ReportReason } from "@/lib/types";
import { BlockButton, type Who } from "./Block";
import { LowSheet } from "./LowSheet";
import { ErrorNote } from "./ui";

export function ReportButton({ kind, id, who, className, children = "report" }: { kind: ReportKind; id: string; who?: Who; className?: string; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-label="Report">
        {typeof children === "string" ? <span>{children}</span> : children}
      </button>
      {open ? <ReportSheet kind={kind} id={id} who={who} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

export function ReportSheet({ kind, id, who, onClose }: { kind: ReportKind; id: string; who?: Who; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | "">("");
  const [note, setNote] = useState("");
  const [state, setState] = useState<"" | "busy" | "sent">("");
  const [error, setError] = useState("");

  async function send(event: React.FormEvent) {
    event.preventDefault();
    setState("busy");
    setError("");
    try {
      const res = await fetch("/api/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, id, reason, note }),
      });
      if (res.ok) return setState("sent");
      setError((await res.json()).error ?? "Could not send it.");
    } catch {
      setError("No connection. Try again.");
    }
    setState("");
  }

  return (
    <LowSheet label="Report" onClose={onClose}>
      <div className="low-sheet-top">
        <b>{state === "sent" ? "got it" : reason || (kind === "person" ? "what are they doing?" : "what's wrong with it?")}</b>
        <button type="button" onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>
      </div>
      {state === "sent" ? (
        <>
          <p className="muted text-sm" role="status">
            we&apos;ll look at it. they won&apos;t know it was you.
          </p>
          {who ? (
            <div className="mt-4">
              <BlockButton who={who} on className="btn btn-red" onDone={onClose}>
                block {who.displayName} too
              </BlockButton>
            </div>
          ) : null}
        </>
      ) : reason ? (
        <form onSubmit={send}>
          <textarea rows={3} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="anything we should know? (optional)" aria-label="More about it" />
          <ErrorNote>{error}</ErrorNote>
          <div className="mt-3 flex gap-2">
            <button type="submit" disabled={state === "busy"} className="btn btn-red">
              {state === "busy" ? "…" : "send report"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setReason("")}>
              <span>back</span>
            </button>
          </div>
        </form>
      ) : (
        REPORT_REASONS.map((item) => (
          <button key={item} type="button" className="sheet-line" onClick={() => setReason(item)}>
            <span>{item}</span>
          </button>
        ))
      )}
    </LowSheet>
  );
}
