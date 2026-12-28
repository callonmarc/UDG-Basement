"use client";

import { Roll } from "./Roll";
import { ReportButton } from "./Report";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { X } from "lucide-react";
import { coverStyle } from "./Cover";
import { FileDrop } from "./FileDrop";
import { Launcher } from "./Launcher";
import { ErrorNote, NameLink, ShowDay, When } from "./ui";
import { stampWord } from "@/lib/paper";
import type { Profile, Show } from "@/lib/types";

export function ShowComposer({ me }: { me: Profile }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [city, setCity] = useState(me.location);
  const [venue, setVenue] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [flyerUrl, setFlyerUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/shows", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, city, venue, startsAt, flyerUrl }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not post.");
      return;
    }
    setTitle("");
    setVenue("");
    setStartsAt("");
    setFlyerUrl("");
    setOpen(false);
    stampWord("posted");
    router.refresh();
  }

  if (!open) return <Launcher title="post a show" onOpen={() => setOpen(true)} />;
  return (
    <form onSubmit={submit} className="post-form">
      <div className="post-form-top">
        <b>post a show</b>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <input value={title} onChange={(event) => setTitle(event.target.value)} required placeholder="show name" />
      <div className="mt-2">
        <FileDrop kind="image" label="flyer" hint="photo of the flyer" value={flyerUrl} previewShape="wide" onChange={setFlyerUrl} />
      </div>
      <div className="beat-meta-fields mt-2">
        <input
          value={city}
          onChange={(event) => setCity(event.target.value)}
          onFocus={(event) => event.currentTarget.select()}
          required
          placeholder="city"
        />
        <input value={venue} onChange={(event) => setVenue(event.target.value)} placeholder="venue" />
        <input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required aria-label="Show date" />
      </div>
      <button disabled={busy} className="btn btn-yellow mt-3">
        {busy ? "…" : "post show"}
      </button>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

export function ShowCard({ show, me }: { show: Show; me: Profile | null }) {
  const router = useRouter();
  const [going, setGoing] = useState(show.going);
  const [count, setCount] = useState(show.rsvpCount);

  async function rsvp() {
    if (!me) return;
    const res = await fetch(`/api/shows/${show.id}/rsvp`, { method: "POST" });
    const payload = await res.json();
    if (!res.ok) return;
    setGoing(Boolean(payload.going));
    setCount((n) => n + (payload.going ? 1 : -1));
    router.refresh();
  }

  return (
    <article className="show-card">
      <div className={`show-top ${show.flyerUrl ? "" : "cover-wide"}`} style={show.flyerUrl ? undefined : coverStyle(show.id)}>
        {show.flyerUrl ? <img src={show.flyerUrl} alt={`Flyer for ${show.title}`} loading="lazy" decoding="async" /> : null}
        <ShowDay at={show.startsAt} />
      </div>
      <h3>{show.title}</h3>
      <p>
        <When at={show.startsAt} />
        {" · "}
        {show.city}
        {show.venue ? ` · ${show.venue}` : ""}
        {show.miles != null ? ` · ${Math.round(show.miles)} mi` : ""}
      </p>
      <p>
        by <NameLink profile={show.author} />
      </p>
      <div className="mt-3 flex items-center gap-3">
        {me ? (
          <button type="button" className={`btn ${going ? "btn-ghost" : "btn-yellow"}`} onClick={() => void rsvp()}>
            <span>{going ? "going" : "i'm going"}</span>
          </button>
        ) : null}
        <p className="text-sm">
          <b>
            <Roll value={count} />
          </b> <span className="muted">going</span>
        </p>
        {me && me.id !== show.userId ? <ReportButton kind="show" id={show.id} who={show.author} className="row-link ml-auto" /> : null}
      </div>
    </article>
  );
}
