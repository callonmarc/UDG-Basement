"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { clock } from "@/lib/format";
import type { Profile, TimedComment } from "@/lib/types";
import { ReportButton } from "./Report";
import { NameLink } from "./ui";
import { ErrorNote } from "./ui";

export function TimedNotes({
  comments,
  me,
  atSecond,
  kind,
  endpoint,
  onSeek,
}: {
  comments: TimedComment[];
  me: Profile | null;
  atSecond: number;
  kind: "beat_note" | "track_note";
  endpoint: string;
  onSeek: (seconds: number) => void;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!me || busy) return;
    setBusy(true);
    setError("");
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body, atSecond }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not comment.");
      return;
    }
    setBody("");
    router.refresh();
  }

  return (
    <div className="timed-notes">
      <div className="timed-list">
        {comments.map((comment) => (
          <p key={comment.id}>
            <button type="button" className="timed-stamp" onClick={() => onSeek(comment.atSecond)}>
              {clock(comment.atSecond)}
            </button>
            <NameLink profile={comment.author} /> {comment.body}
            {me && comment.userId !== me.id ? <ReportButton kind={kind} id={comment.id} who={comment.author} className="say-report" /> : null}
          </p>
        ))}
      </div>
      {me ? (
        <form onSubmit={send} className="timed-form">
          <input
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={280}
            placeholder={`say something at ${clock(atSecond)}`}
            aria-label="Timestamped note"
          />
          <button disabled={busy || !body.trim()} className="btn btn-ghost">
            <span>{busy ? "…" : "add note"}</span>
          </button>
          <ErrorNote>{error}</ErrorNote>
        </form>
      ) : null}
    </div>
  );
}
