"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { X } from "lucide-react";
import { deleteDraft, listDrafts } from "@/lib/drafts";
import { turnOffPush } from "@/lib/push-client";
import { LowSheet } from "./LowSheet";
import { ErrorNote } from "./ui";

export function DeleteAccount({ username, profileId }: { username: string; profileId: string | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function go(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setError((await res.json()).error ?? "Could not delete it.");
        setBusy(false);
        return;
      }
    } catch {
      setError("No connection. Nothing was deleted.");
      setBusy(false);
      return;
    }
    // What's left on this phone.
    await turnOffPush().catch(() => undefined);
    if (profileId) {
      const drafts = await listDrafts(profileId).catch(() => []);
      await Promise.all(drafts.map((draft) => deleteDraft(draft.id).catch(() => undefined)));
    }
    router.push("/");
    router.refresh();
  }

  return (
    <>
      <button type="button" className="quiet-link" onClick={() => setOpen(true)}>
        <span>delete my account</span>
      </button>
      {open ? (
        <LowSheet label="Delete your account" onClose={() => (busy ? undefined : setOpen(false))}>
          <div className="low-sheet-top">
            <b>delete @{username}?</b>
            <button type="button" disabled={busy} onClick={() => setOpen(false)} aria-label="Close">
              <X size={20} />
            </button>
          </div>
          <p className="text-sm leading-6">
            this takes down your page, clips, beats, comments, messages and drafts. people who got beats from you won&apos;t be able to download them here anymore. nobody can bring it back.
          </p>
          <form onSubmit={go} className="mt-4">
            <input type="password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="your password" aria-label="Your password" />
            <ErrorNote>{error}</ErrorNote>
            <div className="mt-3 flex gap-2">
              <button disabled={busy || !password} className="btn btn-red">
                {busy ? "…" : "delete it all"}
              </button>
              <button type="button" disabled={busy} className="btn btn-ghost" onClick={() => setOpen(false)}>
                <span>never mind</span>
              </button>
            </div>
          </form>
        </LowSheet>
      ) : null}
    </>
  );
}
