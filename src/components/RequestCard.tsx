"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { filePath, payoutLabel } from "@/lib/format";
import { INQUIRY_STATUSES, unlocks, type Inquiry, type InquiryStatus } from "@/lib/types";
import { Ago, Avatar, ErrorNote, NameLink } from "./ui";
import { useInApp } from "./InApp";

const TONE: Record<InquiryStatus, string> = {
  new: "on-orange",
  accepted: "on-blue",
  paid: "on-yellow",
  delivered: "on-green",
};

const BUYER_HINT: Record<InquiryStatus, string> = {
  new: "waiting on the seller",
  accepted: "they're in. pay them, then they mark it paid",
  paid: "paid",
  delivered: "delivered",
};

export function RequestCard({ item }: { item: Inquiry }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const waiting = busy || refreshing;
  const app = useInApp();
  const selling = item.side === "selling";
  const paidBeat = item.listingKind === "beat" && !item.free;

  async function send(path: string, method: string, data: object) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(path, {
        method,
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

  async function reply(event: React.FormEvent) {
    event.preventDefault();
    if (waiting || !body.trim()) return;
    if (await send(`/api/inquiries/${item.id}/messages`, "POST", { body })) setBody("");
  }

  function mark(status: InquiryStatus) {
    if (waiting || status === item.status) return;
    if (
      paidBeat &&
      unlocks(status) &&
      !unlocks(item.status) &&
      !window.confirm(`Mark it ${status}? ${item.other.displayName} gets the full beat.`)
    ) {
      return;
    }
    void send(`/api/inquiries/${item.id}`, "PATCH", { status });
  }

  return (
    <article id={item.id} className="card request-card">
      <div className="flex items-center gap-3">
        <Avatar profile={item.other} />
        <div className="min-w-0">
          <span className="flex items-center gap-2">
            <NameLink profile={item.other} />
            {item.unread ? <i className="unread-dot" aria-label="new" /> : null}
          </span>
          <p className="muted text-xs">
            {item.listingKind} · {item.listingTitle} · <Ago at={item.createdAt} />
          </p>
        </div>
      </div>
      {selling && app && paidBeat ? null : selling ? (
        <div className="seg mt-3" role="group" aria-label="Request status">
          {INQUIRY_STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={item.status === status}
              className={item.status === status ? `on ${TONE[status]}` : ""}
              disabled={waiting}
              onClick={() => mark(status)}
            >
              {status}
            </button>
          ))}
        </div>
      ) : (
        <p className="beat-tags">
          <span>{item.status}</span>
          {app ? null : item.status === "new" || item.status === "accepted" ? <span>{BUYER_HINT[item.status]}</span> : null}
          {app ? null : <span>
            {payoutLabel(item.other.payoutMethod)}
            {item.other.payoutHandle ? ` · ${item.other.payoutHandle}` : ""}
          </span>}
        </p>
      )}
      {selling && paidBeat && !app && !unlocks(item.status) ? (
        <p className="muted mt-2 text-xs">they get the full beat when you mark it paid.</p>
      ) : null}
      {!selling && item.canDownload ? (
        <a href={filePath(item.listingId, item.listingTitle)} download className="btn btn-green mt-3">
          get the full beat
        </a>
      ) : null}
      {item.messages.length > 0 ? (
        <div className="request-thread">
          {item.messages.map((message) => (
            <p key={message.id} className={message.mine ? "mine" : ""}>
              {message.body}
              <small><Ago at={message.createdAt} /></small>
            </p>
          ))}
        </div>
      ) : null}
      <form onSubmit={reply} className="row mt-3">
        <input
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={1000}
          placeholder={`message ${item.other.displayName}`}
          aria-label={`Message ${item.other.displayName}`}
        />
        <button disabled={waiting || !body.trim()} className="btn btn-yellow">
          {waiting ? "…" : "send"}
        </button>
      </form>
      <ErrorNote>{error}</ErrorNote>
    </article>
  );
}

/** Pulls in new messages while the page is open and on screen. */
export function KeepFresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    // The page may be a few seconds old when someone comes back to it.
    refresh();
    const id = window.setInterval(refresh, seconds * 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, seconds]);
  return null;
}
