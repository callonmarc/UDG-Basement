"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { timeAgo } from "@/lib/format";
import type { DirectMessage } from "@/lib/types";
import { ErrorNote } from "./ui";

export function Chat({
  username,
  name,
  messages,
  blocked,
}: {
  username: string;
  name: string;
  messages: DirectMessage[];
  blocked: boolean;
}) {
  const router = useRouter();
  const end = useRef<HTMLDivElement>(null);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const waiting = busy || refreshing;
  const last = messages.at(-1)?.id;

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [last]);

  async function call(path: string, data: object) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/messages/${username}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        setError(payload.error ?? "Could not send.");
        return false;
      }
      startRefresh(() => router.refresh());
      return true;
    } catch {
      setError("No connection. Try again.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (waiting || !body.trim()) return;
    if (await call("", { body })) setBody("");
  }

  function block() {
    if (!blocked && !window.confirm(`Block ${name}? You won't be able to message each other.`)) return;
    void call("/block", { on: !blocked });
  }

  return (
    <div className="card">
      {messages.length === 0 ? <p className="muted text-sm">say what&apos;s up to {name}.</p> : null}
      <div className="request-thread">
        {messages.map((message) => (
          <p key={message.id} className={message.mine ? "mine" : ""}>
            {message.body}
            <small>{timeAgo(message.createdAt)}</small>
          </p>
        ))}
      </div>
      {blocked ? (
        <p className="muted mt-3 text-sm">you blocked {name}.</p>
      ) : (
        <form onSubmit={send} className="row mt-3">
          <input
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={1000}
            placeholder={`message ${name}`}
            aria-label={`Message ${name}`}
          />
          <button disabled={waiting || !body.trim()} className="btn btn-yellow">
            {waiting ? "…" : "send"}
          </button>
        </form>
      )}
      <ErrorNote>{error}</ErrorNote>
      <button type="button" className="muted mt-3 text-xs" disabled={waiting} onClick={block}>
        {blocked ? "unblock" : "block"}
      </button>
      <div ref={end} className="chat-end" />
    </div>
  );
}
