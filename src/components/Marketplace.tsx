"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { ClipPicker, ClipWindowPlayer, useLocalClip, type ClipLength, type ClipSeek } from "./ClipPicker";
import { FileDrop } from "./FileDrop";
import { Avatar, ErrorNote, NameLink, OwnerDelete } from "./ui";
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
  const [open, setOpen] = useState(!isBeat);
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
    setOpen(!isBeat);
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-yellow mb-5" data-compose onClick={() => setOpen(true)}>
        post a beat
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card mb-5">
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
          <div className="split-selects">
            <select value={side} aria-label="Need or offering" onChange={(event) => setSide(event.target.value as FeatureSide)}>
              {FEATURE_SIDES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
            <select value={slot} aria-label="What kind of feature" onChange={(event) => setSlot(event.target.value as FeatureSlot)}>
              {FEATURE_SLOTS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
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
        {isBeat ? (
          <button type="button" disabled={busy} className="btn btn-ghost" onClick={() => setOpen(false)}>
            close
          </button>
        ) : null}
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
  const [note, setNote] = useState("");
  const [refreshing, startRefresh] = useTransition();
  const waiting = busy || refreshing;
  const [atSecond, setAtSecond] = useState(item.previewStart);
  const [seekTo, setSeekTo] = useState<ClipSeek | null>(null);
  const mine = me?.id === item.userId;
  const free = item.priceCents === null;
  const lease = item.licenseType === "lease" || (!free && item.kind === "beat");
  const listenUrl = item.fileUrl || item.previewUrl;
  const useWindow = Boolean(listenUrl);
  const track = useMemo(
    () => ({ id: item.id, title: item.title, artist: item.author.displayName, href: item.kind === "beat" ? "/beats" : "/features" }),
    [item.id, item.title, item.author.displayName, item.kind],
  );
  const sideLabel = item.project === "offer" ? "offering" : item.project === "need" ? "need" : "";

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

  return (
    <article className="card card-live">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 truncate text-lg font-semibold tracking-tight">{item.title}</h3>
        <p className="shrink-0 text-sm font-semibold" style={{ color: free ? "var(--green)" : "var(--fg)" }}>
          {free ? "Free" : `${money(item.priceCents)}${lease ? " lease" : ""}`}
        </p>
      </div>
      <p className="muted mt-1 flex items-center gap-2 text-xs">
        <Avatar profile={item.author} size={18} />
        <NameLink profile={item.author} />
        {sideLabel && item.genre ? <span>· {sideLabel} · {item.genre}</span> : null}
        {useWindow ? <span>· {item.clipSeconds}s</span> : null}
        {mine ? <OwnerDelete href={`/api/listings/${item.id}`} /> : null}
      </p>
      {item.kind === "beat" ? (
        <p className="beat-tags">
          {item.bpm ? <span>{item.bpm} bpm</span> : null}
          {item.musicalKey ? <span>{item.musicalKey}</span> : null}
          {item.mood ? <span>{item.mood}</span> : null}
          <span>{free ? "free" : "lease"}</span>
        </p>
      ) : null}
      {listenUrl && useWindow ? (
        <ClipWindowPlayer
          src={listenUrl}
          start={item.previewStart}
          length={item.clipSeconds}
          offset={item.fileUrl ? 0 : item.previewStart}
          seekTo={seekTo}
          onClock={setAtSecond}
          track={track}
        />
      ) : listenUrl ? (
        <audio className="mt-4 w-full" src={listenUrl} controls preload="metadata" />
      ) : item.locked ? (
        <p className="muted mt-4 text-xs">preview on the way</p>
      ) : null}
      {item.kind === "beat" ? (
        <TimedNotes
          comments={item.comments ?? []}
          me={me}
          atSecond={atSecond}
          endpoint={`/api/listings/${item.id}/comments`}
          onSeek={(seconds) => setSeekTo({ at: seconds })}
        />
      ) : null}
      {!mine && me && (
        <div className="mt-4">
          {item.inquired ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm">
                {payoutLabel(item.author.payoutMethod)}
                {item.author.payoutHandle ? ` · ${item.author.payoutHandle}` : ""}
              </p>
              <Link href={`/inbox#${item.requestId}`} className="btn btn-ghost">
                {item.requestStatus === "new" ? "messages" : `${item.requestStatus} · messages`}
              </Link>
            </div>
          ) : asking ? (
            <form onSubmit={send} className="row">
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
            <button type="button" onClick={() => setAsking(true)} className={`btn ${free ? "btn-green" : "btn-red"}`}>
              {free ? "want it" : "book"}
            </button>
          )}
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </article>
  );
}
