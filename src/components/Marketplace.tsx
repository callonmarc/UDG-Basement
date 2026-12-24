"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { Drum, MessageCircle, Mic, X } from "lucide-react";
import { ClipPicker, ClipWindowPlayer, TrackCover, useLocalClip, type ClipLength, type ClipSeek } from "./ClipPicker";
import { moodColor } from "./Cover";
import { FileDrop } from "./FileDrop";
import { Launcher } from "./Launcher";
import { Ago, Avatar, ErrorNote, NameLink, OwnerDelete } from "./ui";
import { money, payoutLabel } from "@/lib/format";
import { uploadPreview } from "@/lib/preview";
import { BEAT_KEYS, BEAT_MOODS, FEATURE_SIDES, FEATURE_SLOTS, type FeatureSide, type FeatureSlot, type Listing, type Profile } from "@/lib/types";
import { TimedNotes } from "./TimedNotes";

function stem(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
}

function PriceField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const free = value === "" || value === "0";
  return (
    <div className="price-box">
      <span aria-hidden>$</span>
      <input
        name="price"
        inputMode="numeric"
        min={0}
        value={value}
        placeholder="0"
        aria-label="Price in dollars"
        onChange={(event) => onChange(event.target.value.replace(/[^\d]/g, ""))}
      />
      <button type="button" className={`price-free ${free ? "on" : ""}`} onClick={() => onChange("")}>
        free
      </button>
    </div>
  );
}

export function ListingComposer({ kind, me }: { kind: "feature" | "beat"; me: Profile }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [price, setPrice] = useState("");
  const [bpm, setBpm] = useState("");
  const [musicalKey, setMusicalKey] = useState("");
  const [mood, setMood] = useState("");
  const [side, setSide] = useState<FeatureSide>("need");
  const [slot, setSlot] = useState<FeatureSlot>("verse");
  const [start, setStart] = useState(0);
  const [length, setLength] = useState<ClipLength>(20);
  const local = useLocalClip();
  const beatFile = useRef<File | null>(null);
  const isBeat = kind === "beat";
  const [open, setOpen] = useState(false);
  const clipSrc = local.src || fileUrl;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    let previewUrl = "";
    if (isBeat && Number(price) > 0 && fileUrl && beatFile.current) {
      try {
        previewUrl = await uploadPreview(beatFile.current, start, length);
      } catch (err) {
        setBusy(false);
        setError(err instanceof Error ? err.message : "Could not make the preview.");
        return;
      }
    }
    const res = await fetch("/api/listings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind,
        title,
        fileUrl,
        previewUrl,
        price,
        bpm,
        musicalKey,
        mood,
        side,
        slot,
        previewStart: start,
        clipSeconds: length,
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
    setPrice("");
    setStart(0);
    setLength(20);
    setSide("need");
    setSlot("verse");
    local.clear();
    beatFile.current = null;
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return isBeat ? (
      <Launcher icon={Drum} title="post a beat" hint="upload it, then pick the 20 or 30 seconds they hear" onOpen={() => setOpen(true)} />
    ) : (
      <Launcher icon={Mic} title="post a feature" hint="say what you need, or what you can do for someone" onOpen={() => setOpen(true)} />
    );
  }

  return (
    <form onSubmit={onSubmit} className="card post-form">
      <div className="post-form-top">
        <b>{isBeat ? "post a beat" : "post a feature"}</b>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      {isBeat ? (
        <>
          <input
            name="title"
            required
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="beat name"
          />
          <div className="mt-2">
            <FileDrop
              kind="audio"
              label="full beat"
              hint="they hear the window you pick · mp3 / wav / m4a"
              value={fileUrl}
              preview={false}
              onPick={(file) => {
                local.pick(file);
                beatFile.current = file;
                setFileUrl("");
                setStart(0);
                if (!title) setTitle(stem(file.name));
              }}
              onChange={setFileUrl}
            />
          </div>
          {clipSrc ? (
            <ClipPicker key={clipSrc} src={clipSrc} start={start} length={length} onStart={setStart} onLength={setLength} />
          ) : null}
          <div className="beat-meta-fields">
            <input inputMode="numeric" value={bpm} onChange={(event) => setBpm(event.target.value.replace(/[^\d]/g, "").slice(0, 3))} placeholder="bpm" aria-label="BPM" />
            <select value={musicalKey} onChange={(event) => setMusicalKey(event.target.value)} aria-label="Key">
              <option value="">key</option>
              {BEAT_KEYS.map((key) => (
                <option key={key}>{key}</option>
              ))}
            </select>
            <select value={mood} onChange={(event) => setMood(event.target.value)} aria-label="Mood">
              <option value="">mood</option>
              {BEAT_MOODS.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
        </>
      ) : (
        <>
          <div className="seg" role="group" aria-label="Need or offering">
            {FEATURE_SIDES.map((item) => (
              <button key={item.id} type="button" aria-pressed={side === item.id} className={side === item.id ? "on on-yellow" : ""} onClick={() => setSide(item.id)}>
                {item.label}
              </button>
            ))}
          </div>
          <div className="chips mt-3" role="group" aria-label="What kind of feature">
            {FEATURE_SLOTS.map((item) => (
              <button key={item} type="button" aria-pressed={slot === item} className={slot === item ? "on" : ""} onClick={() => setSlot(item)}>
                {item}
              </button>
            ))}
          </div>
          <div className="mt-2">
            <FileDrop
              kind="audio"
              label="demo (optional)"
              hint="a hook, verse, or ref · mp3 / wav / m4a"
              value={fileUrl}
              preview={false}
              onChange={setFileUrl}
            />
          </div>
        </>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <PriceField value={price} onChange={setPrice} />
        {isBeat && Number(price) > 0 ? <span className="muted text-xs">the full beat stays locked until you mark it paid</span> : null}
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
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [refreshing, startRefresh] = useTransition();
  const waiting = busy || refreshing;
  const [atSecond, setAtSecond] = useState(item.previewStart);
  const [seekTo, setSeekTo] = useState<ClipSeek | null>(null);
  const mine = me?.id === item.userId;
  const free = item.priceCents === null;
  const lease = item.kind === "beat" && !free;
  const listenUrl = item.fileUrl || item.previewUrl;
  const track = useMemo(
    () => ({ id: item.id, title: item.title, artist: item.author.displayName, href: item.kind === "beat" ? "/beats" : "/features" }),
    [item.id, item.title, item.author.displayName, item.kind],
  );

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!me || waiting) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/listings/${item.id}/inquire`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ note }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not send.");
      return;
    }
    // The seller's payout details only arrive with the refreshed listing.
    startRefresh(() => router.refresh());
  }

  const notes = item.comments ?? [];
  const words = (
    <>
      {item.kind === "feature" ? <FeatureTag item={item} /> : null}
      <h3>{item.title}</h3>
      <p className="muted track-by">
        <Avatar profile={item.author} size={18} />
        <NameLink profile={item.author} />
        <span>
          · <Ago at={item.createdAt} />
        </span>
      </p>
      {item.kind === "beat" && (item.bpm || item.musicalKey || item.mood) ? (
        <p className="beat-tags">
          {item.mood ? <span style={{ color: moodColor(item.mood) }}>{item.mood}</span> : null}
          {item.bpm ? <span>{item.bpm} bpm</span> : null}
          {item.musicalKey ? <span>{item.musicalKey}</span> : null}
        </p>
      ) : null}
    </>
  );

  return (
    <article className="card track-card" id={`listing-${item.id}`}>
      {listenUrl ? (
        <ClipWindowPlayer
          src={listenUrl}
          start={item.previewStart}
          length={item.clipSeconds}
          offset={item.fileUrl ? 0 : item.previewStart}
          seekTo={seekTo}
          onClock={setAtSecond}
          track={track}
          seed={item.id}
          mood={item.mood}
          marks={notes.map((note) => note.atSecond)}
        >
          {words}
        </ClipWindowPlayer>
      ) : (
        <div className="track-top">
          {item.kind === "beat" ? <TrackCover seed={item.id} mood={item.mood} /> : null}
          <div className="track-words">{words}</div>
        </div>
      )}
      {!listenUrl && item.locked ? <p className="muted mt-3 text-xs">preview on the way</p> : null}
      {item.description ? <p className="mt-3 text-sm leading-6">{item.description}</p> : null}
      {asking && !item.inquired ? (
        <form onSubmit={send} className="row mt-3">
          <input
            autoFocus
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={400}
            placeholder="say what you need (optional)"
            aria-label="Note to the seller"
          />
          <button disabled={waiting} className={`btn ${free ? "btn-green" : "btn-red"}`}>
            {waiting ? "…" : "send"}
          </button>
        </form>
      ) : (
        <div className="track-foot">
          <p className={`price-tag ${free ? "free" : ""}`}>
            {free ? "free" : money(item.priceCents)}
            {lease ? <small>lease</small> : null}
          </p>
          {item.kind === "beat" ? (
            <button type="button" className={`track-notes ${open ? "on" : ""}`} aria-expanded={open} onClick={() => setOpen(!open)}>
              <MessageCircle size={17} />
              {notes.length ? `${notes.length} ${notes.length === 1 ? "note" : "notes"}` : "note"}
            </button>
          ) : null}
          {mine ? <OwnerDelete href={`/api/listings/${item.id}`} /> : null}
          {!mine && me ? (
            item.inquired ? (
              <Link href={`/inbox#${item.requestId}`} className="btn btn-ghost">
                {item.requestStatus === "new" ? "messages" : `${item.requestStatus} · messages`}
              </Link>
            ) : (
              <button type="button" onClick={() => setAsking(true)} className={`btn ${free ? "btn-green" : "btn-red"}`}>
                {item.kind === "feature" ? "hit them up" : free ? "want it" : "book"}
              </button>
            )
          ) : null}
        </div>
      )}
      {!mine && me && item.inquired ? (
        <p className="track-pay">
          {payoutLabel(item.author.payoutMethod)}
          {item.author.payoutHandle ? ` · ${item.author.payoutHandle}` : ""}
        </p>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
      {open ? (
        <TimedNotes
          comments={notes}
          me={me}
          atSecond={atSecond}
          endpoint={`/api/listings/${item.id}/comments`}
          onSeek={(seconds) => setSeekTo({ at: seconds })}
        />
      ) : null}
    </article>
  );
}

function FeatureTag({ item }: { item: Listing }) {
  const offer = item.project === "offer";
  return <span className={`feature-tag ${offer ? "offer" : ""}`}>{offer ? "offering" : "looking for"}</span>;
}

/** A track small enough to sit in a row you swipe. It plays right there. */
export function BeatTile({ item }: { item: Listing }) {
  const listenUrl = item.fileUrl || item.previewUrl;
  const track = useMemo(
    () => ({ id: item.id, title: item.title, artist: item.author.displayName, href: "/beats" }),
    [item.id, item.title, item.author.displayName],
  );
  if (!listenUrl) return null;
  return (
    <article className="beat-tile">
      <ClipWindowPlayer
        tile
        src={listenUrl}
        start={item.previewStart}
        length={item.clipSeconds}
        offset={item.fileUrl ? 0 : item.previewStart}
        track={track}
        seed={item.id}
        mood={item.mood}
      >
        <Link href={`/beats#listing-${item.id}`}>
          <h3>{item.title}</h3>
          <p className="muted">{item.author.displayName}</p>
        </Link>
        <b className={item.priceCents === null ? "free" : ""}>{item.priceCents === null ? "free" : money(item.priceCents)}</b>
      </ClipWindowPlayer>
    </article>
  );
}

/** Someone looking for a sound, or offering one, for the same kind of row. */
export function FeatureTile({ item }: { item: Listing }) {
  return (
    <Link href={`/features#listing-${item.id}`} className="feature-tile">
      <FeatureTag item={item} />
      <h3>{item.title}</h3>
      <p className="muted track-by">
        <Avatar profile={item.author} size={18} />
        <span>{item.author.displayName}</span>
      </p>
      <b className={item.priceCents === null ? "free" : ""}>{item.priceCents === null ? "free" : money(item.priceCents)}</b>
    </Link>
  );
}
