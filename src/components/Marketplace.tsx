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
    <form onSubmit={onSubmit} className="surface mb-6 p-5">
      <p className="eyebrow text-neon">{isBeat ? "Drop a beat" : "Post a feature / open"}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <input name="title" required placeholder="Title" className="border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm" />
        <input
          name="project"
          placeholder={isBeat ? "Pack / project" : "Song / project"}
          className="border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm"
        />
        <input name="genre" placeholder="Genre" className="border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm" />
        <input
          name="availability"
          placeholder="Availability (this week, 2 slots…)"
          className="border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm"
        />
      </div>
      <textarea
        name="description"
        rows={3}
        placeholder="What you need, what they get, any rules."
        className="mt-3 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm"
      />
      {isBeat && (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <input name="bpm" type="number" placeholder="BPM" className="border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm" />
          <input name="musicalKey" placeholder="Key" className="border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm" />
          <input
            name="licenseType"
            placeholder="Lease / exclusive / free"
            className="border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm"
          />
        </div>
      )}
      <input
        name="previewUrl"
        placeholder="Optional preview URL (mp3 or video)"
        className="mt-3 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setPaid(true)} className={`action-button ${paid ? "border-neon text-neon" : ""}`}>
          Paid
        </button>
        <button type="button" onClick={() => setPaid(false)} className={`action-button ${!paid ? "border-neon text-neon" : ""}`}>
          Free
        </button>
        {paid && (
          <label className="flex items-center gap-2 text-sm text-zinc-400">
            $
            <input
              name="price"
              type="number"
              min={1}
              defaultValue={50}
              className="w-24 border border-[#3a3b35] bg-[#0c0d0c] px-2 py-1.5 text-sm text-zinc-100"
            />
          </label>
        )}
        <p className="text-xs text-zinc-500">
          Pays to your {payoutLabel(me.payoutMethod)}
          {me.payoutHandle ? ` · ${me.payoutHandle}` : ""}
        </p>
        <button disabled={busy} className="accent-button ml-auto min-h-10 px-4 text-sm font-black uppercase">
          {busy ? "Posting…" : "Post listing"}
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
    setOpen(false);
    router.refresh();
  }

  return (
    <article className="surface flex min-h-full flex-col p-5">
      <p className="eyebrow text-neon">{item.availability || "Open"}</p>
      <h3 className="mt-2 text-xl font-black tracking-tight">{item.title}</h3>
      <p className="mt-1 text-sm text-zinc-500">
        {item.project ? `${item.project} · ` : ""}
        {item.genre}
        {item.bpm ? ` · ${item.bpm} BPM` : ""}
        {item.musicalKey ? ` · ${item.musicalKey}` : ""}
      </p>
      <p className="mt-4 text-sm leading-6 text-zinc-300">{item.description}</p>
      {item.previewUrl && <ClipEmbed url={item.previewUrl} title={item.title} />}
      <div className="mt-auto flex items-end justify-between gap-3 border-t border-[#282a30] pt-4">
        <div>
          <p className="text-lg font-black text-zinc-100">{money(item.priceCents)}</p>
          <p className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
            <Avatar profile={item.author} size={20} />
            <NameLink profile={item.author} />
            {item.licenseType ? ` · ${item.licenseType}` : ""}
          </p>
        </div>
        {!mine && me && (
          <button onClick={() => setOpen((v) => !v)} className="action-button">
            {done ? "How to pay" : item.priceCents ? "Book / pay" : "I want this"}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-4 border border-[#3a3b35] bg-[#0c0d0c] p-3">
          <p className="text-sm font-bold text-zinc-100">
            Pay {item.author.displayName} via {payoutLabel(item.author.payoutMethod)}
          </p>
          {item.author.payoutHandle ? (
            <p className="mt-1 font-mono text-sm text-neon">{item.author.payoutHandle}</p>
          ) : (
            <p className="mt-1 text-sm text-zinc-400">They want you to hit them in DMs after you send this.</p>
          )}
          {done ? (
            <p className="mt-3 text-sm text-zinc-400">Request sent. Pay them with the handle above, then they&apos;ll see you in Requests.</p>
          ) : (
            <>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder="Note to the artist (optional)"
                className="mt-3 w-full border border-[#3a3b35] bg-[#121311] px-3 py-2 text-sm"
              />
              <button onClick={send} className="accent-button mt-3 min-h-10 px-4 text-sm font-black uppercase">
                Send request
              </button>
            </>
          )}
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </article>
  );
}
