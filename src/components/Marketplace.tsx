"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { BeatPack } from "./BeatPack";
import { ClipPicker, ClipWindowPlayer, useLocalClip, type ClipLength, type ClipSeek } from "./ClipPicker";
import { moodColor } from "./Cover";
import { FileDrop } from "./FileDrop";
import { Launcher } from "./Launcher";
import { Ago, ErrorNote, NameLink, OwnerDelete } from "./ui";
import { stem } from "@/lib/beat-name";
import { filePath, money, payoutLabel } from "@/lib/format";
import { stampWord } from "@/lib/paper";
import { uploadPreview } from "@/lib/preview";
import { BEAT_KEYS, BEAT_MOODS, FEATURE_SIDES, FEATURE_SLOTS, type FeatureSide, type FeatureSlot, type Listing, type Profile } from "@/lib/types";
import { ReportButton } from "./Report";
import { SaveForLater } from "./SaveForLater";
import { SendTo } from "./SendTo";
import { ShareButton } from "./ShareButton";
import { TimedNotes } from "./TimedNotes";
import { useInApp } from "./InApp";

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
  const app = useInApp();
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
  const [pack, setPack] = useState(false);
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
    stampWord("posted");
    router.refresh();
  }

  if (!open) {
    return <Launcher title={isBeat ? "post a beat" : "post a feature"} onOpen={() => {
      setPack(isBeat && new URLSearchParams(window.location.search).get("new") === "pack");
      setOpen(true);
    }} />;
  }

  if (pack) {
    return (
      <div className="post-form">
        <div className="post-form-top">
          <b>post a bunch</b>
          <button type="button" disabled={busy} onClick={() => setOpen(false)} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <BeatPack me={me} onBusy={setBusy} />
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="post-form">
      <div className="post-form-top">
        <b>{isBeat ? "post a beat" : "post a feature"}</b>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      {isBeat ? (
        <>
          <button type="button" className="row-link mb-2 underline" onClick={() => setPack(true)}>
            got more than one? drop them all in at once
          </button>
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
        {app ? null : <PriceField value={price} onChange={setPrice} />}
        {isBeat && Number(price) > 0 ? <span className="muted text-xs">the full beat stays locked until you mark it paid</span> : null}
        {isBeat && fileUrl && !Number(price) ? <span className="muted text-xs">free means anybody with an account can download the whole beat</span> : null}
        <button disabled={busy} className="btn btn-yellow">
          {busy ? "…" : "post"}
        </button>
      </div>
      {me.payoutHandle && !app ? (
        <p className="muted mt-2 text-xs">
          {payoutLabel(me.payoutMethod)} · {me.payoutHandle}
        </p>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

export function ListingCard({ item, me, lead = false }: { item: Listing; me: Profile | null; /** Somebody followed a link to this one, so it starts open. */ lead?: boolean }) {
  const router = useRouter();
  const app = useInApp();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState(lead);
  const [note, setNote] = useState("");
  const [refreshing, startRefresh] = useTransition();
  const waiting = busy || refreshing;
  const [atSecond, setAtSecond] = useState(item.previewStart);
  const [seekTo, setSeekTo] = useState<ClipSeek | null>(null);
  const mine = me?.id === item.userId;
  const free = item.priceCents === null;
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
  const beat = item.kind === "beat";
  // Free beats don't wait on anybody.
  const grab = beat && free && !mine && Boolean(item.fileUrl);
  const link = `/${beat ? "beats" : "features"}?at=${item.id}`;
  const words = (
    <>
      <h3>
        <button type="button" className="row-open" aria-expanded={open} onClick={() => setOpen(!open)}>
          {item.title}
        </button>
      </h3>
      <p className="row-facts">
        {beat ? null : <span className={item.project === "offer" ? "offering" : "needing"}>{item.project === "offer" ? "offering" : "looking for"}</span>}
        <NameLink profile={item.author} />
        {item.bpm ? <span>{item.bpm} bpm</span> : null}
        {item.musicalKey ? <span>{item.musicalKey}</span> : null}
        {item.mood ? <span style={{ color: moodColor(item.mood) }}>{item.mood}</span> : null}
        {beat ? null : (
          <span>
            <Ago at={item.createdAt} />
          </span>
        )}
      </p>
    </>
  );
  const price = <Price item={item} />;

  return (
    <article className={`track-row ${open ? "open" : ""}`} id={`listing-${item.id}`}>
      {listenUrl ? (
        <ClipWindowPlayer
          src={listenUrl}
          start={item.previewStart}
          length={item.clipSeconds}
          offset={item.fileUrl ? 0 : item.previewStart}
          seekTo={seekTo}
          onClock={setAtSecond}
          onPlay={() => setOpen(true)}
          track={track}
          seed={item.id}
          marks={notes.map((note) => note.atSecond)}
          show={open ? "always" : "played"}
          end={price}
        >
          {words}
        </ClipWindowPlayer>
      ) : (
        <div className="track-top">
          <div className="track-words">{words}</div>
          {price}
        </div>
      )}
      {!listenUrl && item.locked ? <p className="muted text-xs">preview on the way</p> : null}
      {item.description && (open || !beat) ? <p className={`row-say ${open ? "" : "short"}`}>{item.description}</p> : null}
      {open ? (
        <div className="row-more">
          {asking && !item.inquired ? (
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
            <div className="row-acts">
              {grab ? (
                me ? (
                  <a href={filePath(item.id, item.title)} download className="btn btn-green">
                    download
                  </a>
                ) : (
                  <Link href="/join" className="btn btn-green">
                    download
                  </Link>
                )
              ) : null}
              {!me && !grab ? (
                <Link href="/join" className={`btn ${free ? "btn-green" : "btn-red"}`}>
                  {beat ? "book" : "hit them up"}
                </Link>
              ) : null}
              {!mine && me ? (
                item.inquired ? (
                  <Link href={`/inbox#${item.requestId}`} className="btn btn-ghost">
                    {item.requestStatus === "new" ? "messages" : `${item.requestStatus} · messages`}
                  </Link>
                ) : grab ? null : (
                  <button type="button" onClick={() => setAsking(true)} className={`btn ${free ? "btn-green" : "btn-red"}`}>
                    {beat ? "book" : "hit them up"}
                  </button>
                )
              ) : null}
              {grab && me && !item.inquired ? (
                <button type="button" onClick={() => setAsking(true)} className="row-link">
                  hit them up
                </button>
              ) : null}
              {me ? (
                <SendTo item={{ listingId: item.id }} link={link} title={`${item.title} on UDG`} meId={me.id} className="row-link">
                  send
                </SendTo>
              ) : (
                <ShareButton path={link} title={`${item.title} on UDG`} label="share" className="row-link" />
              )}
              {me && !mine ? <SaveForLater kind="listing" id={item.id} saved={item.saved} className="row-link" /> : null}
              {mine && beat ? (
                <Link href={`/stats/${item.id}`} className="row-link">
                  stats
                </Link>
              ) : null}
              {item.clipCount ? (
                <Link href={`/clips?beat=${item.id}`} className="row-link">
                  {item.clipCount} {item.clipCount === 1 ? "clip" : "clips"} on it
                </Link>
              ) : null}
              {mine ? <OwnerDelete href={`/api/listings/${item.id}`} /> : me ? <ReportButton kind="listing" id={item.id} who={item.author} className="row-link" /> : null}
            </div>
          )}
          {grab || item.downloads ? (
            <p className="muted mt-2 text-xs">
              {item.downloads ? `${item.downloads} ${item.downloads === 1 ? "download" : "downloads"}. ` : ""}
              {grab ? "ask the producer before you put a song out on it." : ""}
            </p>
          ) : null}
          {!mine && me && item.inquired && !app ? (
            <p className="track-pay">
              {payoutLabel(item.author.payoutMethod)}
              {item.author.payoutHandle ? ` · ${item.author.payoutHandle}` : ""}
            </p>
          ) : null}
          <ErrorNote>{error}</ErrorNote>
          {beat ? (
            <TimedNotes
              comments={notes}
              me={me}
              atSecond={atSecond}
              kind="beat_note"
              endpoint={`/api/listings/${item.id}/comments`}
              onSeek={(seconds) => setSeekTo({ at: seconds })}
            />
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function Price({ item }: { item: Listing }) {
  const free = item.priceCents === null;
  return <b className={`row-price ${free ? "free" : ""}`}>{free ? "free" : money(item.priceCents)}</b>;
}

/** One line for the home page. It plays right there. */
export function BeatLine({ item }: { item: Listing }) {
  const listenUrl = item.fileUrl || item.previewUrl;
  const track = useMemo(
    () => ({ id: item.id, title: item.title, artist: item.author.displayName, href: "/beats" }),
    [item.id, item.title, item.author.displayName],
  );
  if (!listenUrl) return null;
  return (
    <article className="track-row beat-line">
      <ClipWindowPlayer
        src={listenUrl}
        start={item.previewStart}
        length={item.clipSeconds}
        offset={item.fileUrl ? 0 : item.previewStart}
        track={track}
        seed={item.id}
        end={<Price item={item} />}
      >
        <h3>
          <Link href={`/beats#listing-${item.id}`} className="row-open">
            {item.title}
          </Link>
        </h3>
        <p className="row-facts">
          <span>{item.author.displayName}</span>
          {item.bpm ? <span>{item.bpm} bpm</span> : null}
          {item.mood ? <span style={{ color: moodColor(item.mood) }}>{item.mood}</span> : null}
        </p>
      </ClipWindowPlayer>
    </article>
  );
}

/** Someone looking for a sound, in one line. */
export function FeatureLine({ item }: { item: Listing }) {
  return (
    <article className="track-row">
      <div className="track-top">
        <div className="track-words">
          <h3>
            <Link href={`/features#listing-${item.id}`} className="row-open">
              {item.title}
            </Link>
          </h3>
          <p className="row-facts">
            <span>{item.author.displayName}</span>
            {item.genre ? <span>{item.genre}</span> : null}
          </p>
        </div>
        <Price item={item} />
      </div>
    </article>
  );
}
