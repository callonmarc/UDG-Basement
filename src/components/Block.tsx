"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Ellipsis, Flag, UserX } from "lucide-react";
import type { BlockedPerson } from "@/lib/blocks";
import { forgetTouched } from "@/lib/touched";
import { LowSheet } from "./LowSheet";
import { ReportSheet } from "./Report";
import { Avatar, ErrorNote } from "./ui";

export type Who = { username: string; displayName: string };

/** Says what went wrong, or nothing. */
async function putBlock(username: string, on: boolean): Promise<string> {
  try {
    const res = await fetch(`/api/messages/${encodeURIComponent(username)}/block`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ on }),
    });
    return res.ok ? "" : ((await res.json()).error ?? "That didn't work. Try again.");
  } catch {
    return "No connection. Try again.";
  }
}

export function BlockButton({ who, on, className, onDone, children }: { who: Who; on: boolean; className: string; onDone?: () => void; children: React.ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function go() {
    setBusy(true);
    setError("");
    const problem = await putBlock(who.username, on);
    setBusy(false);
    if (problem) return setError(problem);
    forgetTouched();
    onDone?.();
    router.refresh();
  }
  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={() => void go()}>
        {busy ? "…" : children}
      </button>
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}

/** The dots on somebody's page. */
export function PersonMenu({ id, who }: { id: string; who: Who }) {
  const [step, setStep] = useState<"" | "menu" | "block" | "report">("");
  const close = () => setStep("");
  return (
    <>
      <button type="button" className="you-round" onClick={() => setStep("menu")} aria-label="More">
        <Ellipsis size={18} aria-hidden />
      </button>
      {step === "menu" ? (
        <LowSheet label={`More about ${who.displayName}`} onClose={close}>
          <button type="button" className="sheet-line red" onClick={() => setStep("block")}>
            <UserX size={19} /> <span>block</span>
          </button>
          <button type="button" className="sheet-line red" onClick={() => setStep("report")}>
            <Flag size={19} /> <span>report</span>
          </button>
        </LowSheet>
      ) : null}
      {step === "block" ? (
        <LowSheet label={`Block ${who.displayName}`} onClose={close}>
          <div className="low-sheet-top">
            <b>block {who.displayName}?</b>
          </div>
          <p className="muted text-sm">you won&apos;t see each other&apos;s posts, clips, beats or comments, and you can&apos;t message each other. they don&apos;t get told.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <BlockButton who={who} on className="btn btn-red" onDone={close}>
              block
            </BlockButton>
            <button type="button" className="btn btn-ghost" onClick={close}>
              <span>never mind</span>
            </button>
          </div>
        </LowSheet>
      ) : null}
      {step === "report" ? <ReportSheet kind="person" id={id} who={who} onClose={close} /> : null}
    </>
  );
}

/** In settings, since somebody you blocked won't show up in search. */
export function BlockedList({ people }: { people: BlockedPerson[] }) {
  if (!people.length) return null;
  return (
    <section className="card mb-4">
      <h2 className="text-sm font-semibold">blocked</h2>
      {people.map((person) => (
        <div key={person.username} className="mt-3 flex items-center gap-3">
          <Avatar profile={person} size={36} />
          <p className="min-w-0 flex-1 truncate text-sm">
            <b>{person.displayName}</b> <span className="muted">@{person.username}</span>
          </p>
          <BlockButton who={person} on={false} className="btn btn-ghost">
            <span>unblock</span>
          </BlockButton>
        </div>
      ))}
    </section>
  );
}
