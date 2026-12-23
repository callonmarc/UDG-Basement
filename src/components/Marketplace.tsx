"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClipEmbed } from "./ClipEmbed";
import { Avatar, ErrorNote, NameLink } from "./ui";
import { money, payoutLabel } from "@/lib/format";
import type { Listing, Profile } from "@/lib/types";

export function ListingComposer({ kind, me }: { kind: "feature" | "beat"; me: Profile }) {
  const router = useRouter();
  const [paid, setPaid] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isBeat = kind === "beat";

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const res = await fetch("/api/listings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind,
        title: data.get("title"),
        project: data.get("project"),
        description: data.get("description"),
        genre: data.get("genre"),
        paid,
        price: data.get("price"),
        bpm: data.get("bpm"),
        musicalKey: data.get("musicalKey"),
        licenseType: data.get("licenseType"),
        previewUrl: data.get("previewUrl"),
        availability: data.get("availability"),
      }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not post.");
      return;
    }
    form.reset();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card mb-5">
      <p className="stamp">{isBeat ? "from the booth" : "open verse"}</p>
      <p className="mb-3 text-sm font-semibold">{isBeat ? "drop a beat" : "post a feature / open"}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <input name="title" required placeholder="title" />
        <input name="project" placeholder={isBeat ? "pack" : "song / project"} />
        <input name="genre" placeholder="genre" />
        <input name="availability" placeholder="this week, 2 slots…" />
      </div>
      <textarea name="description" rows={3} placeholder="what they get" className="mt-2" />
      {isBeat && (
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <input name="bpm" type="number" placeholder="bpm" />
          <input name="musicalKey" placeholder="key" />
          <input name="licenseType" placeholder="lease / exclusive / free" />
        </div>
      )}
      <input name="previewUrl" placeholder="preview url (optional)" className="mt-2" />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setPaid(true)} className={`btn btn-ghost ${paid ? "on-red" : ""}`}>
          paid
        </button>
        <button type="button" onClick={() => setPaid(false)} className={`btn btn-ghost ${!paid ? "on-green" : ""}`}>
          free
        </button>
        {paid && (
          <label className="row muted text-sm" style={{ width: "auto" }}>
            $
            <input name="price" type="number" min={1} defaultValue={50} style={{ width: "5.5rem", flex: "none" }} />
          </label>
        )}
        <p className="muted text-xs">
          {payoutLabel(me.payoutMethod)}
          {me.payoutHandle ? ` · ${me.payoutHandle}` : ""}
        </p>
        <button disabled={busy} className="btn btn-yellow ml-auto">
          {busy ? "…" : "post"}
        </button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

export function ListingCard({ item, me }: { item: Listing; me: Profile | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(item.inquired);
  const mine = me?.id === item.userId;
  const free = item.priceCents === null;

  async function send() {
    if (!me) return;
    const res = await fetch(`/api/listings/${item.id}/inquire`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ note }),
    });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Could not send.");
      return;
    }
    setDone(true);
    router.refresh();
  }

  return (
    <article className="card card-live flex min-h-full flex-col">
      <div className="flex items-center gap-2">
        <span className={`tag ${free ? "tag-green" : "tag-red"}`}>{free ? "free" : "paid"}</span>
        {item.availability && <span className="muted text-xs">{item.availability}</span>}
      </div>
      <h3 className="mt-2 text-lg font-semibold tracking-tight">{item.title}</h3>
      <p className="muted mt-1 text-sm">
        {item.project ? `${item.project} · ` : ""}
        {item.genre}
        {item.bpm ? ` · ${item.bpm} bpm` : ""}
        {item.musicalKey ? ` · ${item.musicalKey}` : ""}
      </p>
      <p className="mt-3 text-sm leading-6">{item.description}</p>
      {item.previewUrl && <ClipEmbed url={item.previewUrl} title={item.title} />}
      <div className="mt-auto flex items-end justify-between gap-3 border-t border-[var(--line)] pt-4">
        <div>
          <p className="text-lg font-semibold" style={{ color: free ? "var(--green)" : "var(--fg)" }}>
            {money(item.priceCents)}
          </p>
          <p className="muted mt-1 flex items-center gap-2 text-xs">
            <Avatar profile={item.author} size={18} />
            <NameLink profile={item.author} />
          </p>
        </div>
        {!mine && me && (
          <button onClick={() => setOpen((v) => !v)} className={`btn ${free ? "btn-green" : "btn-red"}`}>
            {done ? "how to pay" : free ? "i want this" : "book"}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-4 border border-[var(--line)] p-3">
          <p className="text-sm font-semibold">
            {payoutLabel(item.author.payoutMethod)}
            {item.author.payoutHandle ? ` · ${item.author.payoutHandle}` : " · dms"}
          </p>
          {done ? (
            <p className="muted mt-2 text-sm">sent. pay them with that handle.</p>
          ) : (
            <>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="note (optional)" className="mt-3" />
              <button onClick={send} className="btn btn-yellow mt-3">
                send
              </button>
            </>
          )}
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </article>
  );
}
