"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import type { AdminReport } from "@/lib/types";
import { Ago } from "./ui";

type Account = { id: string; username: string; isAdmin: boolean; disabled: boolean; hasEmail: boolean; createdAt: string };
type Post = { id: string; body: string; kind: string; username: string; createdAt: string };
type Listing = { id: string; title: string; kind: string; username: string; createdAt: string };
type Track = { id: string; title: string; username: string; createdAt: string };

export function AdminDesk({
  reports,
  accounts,
  posts,
  listings,
  feedback,
}: {
  reports: AdminReport[];
  accounts: Account[];
  posts: Post[];
  listings: Listing[];
  feedback: Track[];
}) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function run(action: string, id: string) {
    setError("");
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, id }),
    });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Could not update.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {error && <p className="text-sm" style={{ color: "var(--red)" }}>{error}</p>}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">reports</h2>
        {reports.length === 0 ? <p className="muted text-sm">nothing waiting on you.</p> : null}
        {reports.map((item) => (
          <Reported key={item.id} item={item} run={run} />
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">accounts</h2>
        {accounts.map((account) => (
          <article key={account.id} className="card flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">@{account.username}</p>
              <p className="muted text-xs">
                {account.isAdmin ? "admin" : account.disabled ? "disabled" : "active"}
                {account.hasEmail ? " · has an email" : ""} · <Ago at={account.createdAt} />
              </p>
            </div>
            {account.isAdmin || account.disabled ? null : <ResetLink id={account.id} username={account.username} />}
            {!account.isAdmin && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => run(account.disabled ? "enableAccount" : "disableAccount", account.id)}
              >
                {account.disabled ? "enable" : "disable"}
              </button>
            )}
          </article>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">posts</h2>
        {posts.map((post) => (
          <article key={post.id} className="card">
            <p className="muted text-xs">@{post.username} · {post.kind} · <Ago at={post.createdAt} /></p>
            <p className="mt-2 text-sm leading-6">{post.body}</p>
            <button type="button" className="btn btn-ghost mt-3" onClick={() => run("deletePost", post.id)}>
              delete
            </button>
          </article>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">listings</h2>
        {listings.map((item) => (
          <article key={item.id} className="card flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{item.title}</p>
              <p className="muted text-xs">@{item.username} · {item.kind}</p>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => run("deleteListing", item.id)}>
              delete
            </button>
          </article>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">feedback</h2>
        {feedback.map((item) => (
          <article key={item.id} className="card flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{item.title}</p>
              <p className="muted text-xs">@{item.username}</p>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => run("deleteFeedback", item.id)}>
              delete
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}

/** For somebody who's locked out. Whoever has the link gets the account, so it asks first. */
function ResetLink({ id, username }: { id: string; username: string }) {
  const [state, setState] = useState<"" | "sure" | "busy" | "copied">("");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");

  async function make() {
    if (state !== "sure") return setState("sure");
    setState("busy");
    setError("");
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "resetLink", id }),
      });
      const payload = await res.json();
      if (res.ok) setLink(payload.link);
      else setError(payload.error ?? "Could not make it.");
    } catch {
      setError("No connection. Try again.");
    }
    setState("");
  }

  async function copy() {
    await navigator.clipboard.writeText(link).then(() => setState("copied"), () => setError("Hold the link to copy it."));
  }

  return (
    <>
      {link ? (
        <button type="button" className="btn btn-yellow" onClick={() => void copy()}>
          {state === "copied" ? "copied" : "copy link"}
        </button>
      ) : (
        <button type="button" disabled={state === "busy"} className="btn btn-ghost" onClick={() => void make()}>
          {state === "sure" ? "sure it's them?" : "reset link"}
        </button>
      )}
      {link ? (
        <p className="order-last w-full text-xs leading-5 break-all" data-plain>
          <span className="muted">works once, for 24 hours. only send it to the real @{username}.</span>
          <br />
          {link}
        </p>
      ) : null}
      {error ? <p className="order-last w-full text-xs" style={{ color: "var(--red)" }}>{error}</p> : null}
    </>
  );
}

const WHAT: Record<AdminReport["kind"], string> = {
  post: "post",
  comment: "comment",
  listing: "listing",
  beat_note: "note on a beat",
  feedback: "feedback song",
  track_note: "note on a song",
  message: "message",
  person: "person",
  show: "show",
  contact: "wrote to you",
};

function Reported({ item, run }: { item: AdminReport; run: (action: string, id: string) => Promise<void> }) {
  const [sure, setSure] = useState("");
  const [busy, setBusy] = useState(false);
  const letter = item.kind === "contact";
  const inside = item.link.startsWith("/");

  // The first tap asks, the second one does it.
  async function act(action: string) {
    if (action !== "reportClose" && sure !== action) return setSure(action);
    setBusy(true);
    await run(action, item.id);
    setBusy(false);
    setSure("");
  }

  return (
    <article className="card">
      <p className="muted text-xs">
        {WHAT[item.kind]}
        {item.owner ? (
          <>
            {" by "}
            <Link href={`/profile/${item.owner}`} className="hit">
              @{item.owner}
            </Link>
            {item.ownerDisabled ? " (disabled)" : ""}
          </>
        ) : null}
        {" · "}
        <Ago at={item.createdAt} />
      </p>
      {item.snapshot ? <p className="mt-2 text-sm leading-6 break-words">{item.snapshot}</p> : null}
      {item.said.map((said, index) => (
        <p key={index} className="mt-2 text-sm break-words whitespace-pre-line">
          <b style={{ color: "var(--red)" }}>{said.reason}</b>
          {said.by ? <span className="muted"> from @{said.by}</span> : null}
          {said.note ? <span className="block">{said.note}</span> : null}
        </p>
      ))}
      {item.link && !inside ? <p className="mt-2 text-sm break-all">about: {item.link}</p> : null}
      {item.contact ? <p className="mt-2 text-sm break-all">reach them at: {item.contact}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {inside ? (
          <Link href={item.link} className="btn btn-ghost">
            look at it
          </Link>
        ) : null}
        {item.mediaUrl ? (
          <a href={item.mediaUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
            open the file
          </a>
        ) : null}
        {letter || item.kind === "person" ? null : (
          <button type="button" disabled={busy} className="btn btn-red" onClick={() => void act("reportTakeDown")}>
            {sure === "reportTakeDown" ? "sure? take it down" : "take it down"}
          </button>
        )}
        {item.canDisable && !item.ownerDisabled ? (
          <button type="button" disabled={busy} className="btn btn-ghost" onClick={() => void act("reportDisable")}>
            {sure === "reportDisable" ? "sure? disable them" : "disable account"}
          </button>
        ) : null}
        <button type="button" disabled={busy} className="btn btn-ghost" onClick={() => void act("reportClose")}>
          {letter ? "done" : "it's fine"}
        </button>
      </div>
    </article>
  );
}
