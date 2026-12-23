"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClipEmbed } from "./ClipEmbed";
import { FileDrop } from "./FileDrop";
import { Avatar, ErrorNote, NameLink } from "./ui";
import { money, payoutLabel } from "@/lib/format";
import type { Listing, Profile } from "@/lib/types";

function stem(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
}

export function ListingComposer({ kind, me }: { kind: "feature" | "beat"; me: Profile }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const isBeat = kind === "beat";

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    const data = new FormData(form);
    const res = await fetch("/api/listings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind,
        title,
        fileUrl,
        previewUrl,
        price: data.get("price"),
      }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not post.");
      return;
    }
    setTitle("");
    setFileUrl("");
    setPreviewUrl("");
    form.reset();
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card mb-5">
      <input
        name="title"
        required
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder={isBeat ? "beat name" : "verse, hook, open…"}
      />
      {isBeat ? (
        <div className="mt-2 space-y-2">
          <FileDrop
            kind="audio"
            label="full beat"
            hint="the file they get · mp3 / wav / m4a"
            value={fileUrl}
            preview={false}
            onChange={(url, fileName) => {
              setFileUrl(url);
              if (fileName && !title) setTitle(stem(fileName));
            }}
          />
          <FileDrop
            kind="audio"
            label="snippet"
            hint="what they hear here · optional"
            value={previewUrl}
            preview={false}
            onChange={setPreviewUrl}
          />
        </div>
      ) : (
        <div className="mt-2">
          <FileDrop
            kind="audio"
            label="demo (optional)"
            hint="a hook, verse, or ref · mp3 / wav / m4a"
            value={fileUrl}
            preview={false}
            onChange={(url, fileName) => {
              setFileUrl(url);
              if (fileName && !title) setTitle(stem(fileName));
            }}
          />
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="row grow" style={{ width: "auto", flex: "1 1 8rem" }}>
          <span className="muted">$</span>
          <input name="price" type="number" min={0} placeholder="free if empty" />
        </div>
        <button disabled={busy} className="btn btn-yellow">
          {busy ? "…" : "post"}
        </button>
      </div>
      {me.payoutHandle ? (
        <p className="muted mt-2 text-xs">
          {payoutLabel(me.payoutMethod)} · {me.payoutHandle}
        </p>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

export function ListingCard({ item, me }: { item: Listing; me: Profile | null }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [done, setDone] = useState(item.inquired);
  const [busy, setBusy] = useState(false);
  const mine = me?.id === item.userId;
  const free = item.priceCents === null;
  const listenUrl = item.previewUrl || item.fileUrl;

  async function send() {
    if (!me || busy) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/listings/${item.id}/inquire`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ note: "" }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not send.");
      return;
    }
    setDone(true);
    router.refresh();
  }

  return (
    <article className="card card-live">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate text-lg font-semibold tracking-tight">{item.title}</h3>
        <p className="shrink-0 text-sm font-semibold" style={{ color: free ? "var(--green)" : "var(--fg)" }}>
          {money(item.priceCents)}
        </p>
      </div>
      <p className="muted mt-1 flex items-center gap-2 text-xs">
        <Avatar profile={item.author} size={18} />
        <NameLink profile={item.author} />
        {item.previewUrl && item.fileUrl ? <span>· snippet</span> : null}
      </p>
      {listenUrl && <ClipEmbed url={listenUrl} title={item.title} as="audio" />}
      {mine && item.fileUrl && item.previewUrl && (
        <p className="muted mt-2 text-xs">full beat is on file. you send it after they pay.</p>
      )}
      {!mine && me && (
        <div className="mt-4">
          {done ? (
            <p className="text-sm">
              {payoutLabel(item.author.payoutMethod)}
              {item.author.payoutHandle ? ` · ${item.author.payoutHandle}` : " · dms"}
            </p>
          ) : (
            <button onClick={send} disabled={busy} className={`btn ${free ? "btn-green" : "btn-red"}`}>
              {busy ? "…" : free ? "want it" : "book"}
            </button>
          )}
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </article>
  );
}
