"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { stem } from "@/lib/beat-name";
import { clock, filePath } from "@/lib/format";
import { stampWord } from "@/lib/paper";
import { setQueue } from "@/lib/player";
import type { Listing, Profile } from "@/lib/types";
import { ClipWindowPlayer, type ClipSeek } from "./ClipPicker";
import { coverStyle } from "./Cover";
import { FileDrop } from "./FileDrop";
import { Growing } from "./Growing";
import { Launcher } from "./Launcher";
import { ReportButton } from "./Report";
import { SaveForLater } from "./SaveForLater";
import { SendTo } from "./SendTo";
import { ShareButton } from "./ShareButton";
import { TimedNotes } from "./TimedNotes";
import { ErrorNote, NameLink, OwnerDelete } from "./ui";

const pageOf = (item: Listing) => `/songs/${item.id}`;

/** How long the song runs, read off the file before it's sent. 0 when the phone can't tell. */
function secondsOf(file: File): Promise<number> {
  return new Promise((done) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const finish = (seconds: number) => {
      window.clearTimeout(late);
      URL.revokeObjectURL(url);
      done(Number.isFinite(seconds) ? seconds : 0);
    };
    const late = window.setTimeout(() => finish(0), 8000);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    audio.src = url;
  });
}

export function SongComposer() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [title, setTitle] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [credits, setCredits] = useState("");
  const [download, setDownload] = useState(false);

  async function post(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/listings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "song", title, fileUrl, coverUrl, description: credits, seconds: Math.ceil(seconds), download }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Could not post.");
      stampWord("dropped");
      router.push(`/songs/${payload.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof TypeError ? "No connection. Try again." : err instanceof Error ? err.message : "Could not post.");
      setBusy(false);
    }
  }

  if (!open) return <Launcher title="drop a song" onOpen={() => setOpen(true)} />;
  return (
    <form onSubmit={post} className="post-form">
      <div className="post-form-top">
        <b>drop a song</b>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <input required maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="song name" aria-label="Song name" />
      <div className="mt-2">
        <FileDrop
          kind="audio"
          label="the song"
          hint="mp3 / wav / m4a"
          value={fileUrl}
          preview={false}
          onPick={(file) => {
            setFileUrl("");
            setSeconds(0);
            void secondsOf(file).then(setSeconds);
            if (!title) setTitle(stem(file.name));
          }}
          onChange={setFileUrl}
        />
      </div>
      <div className="mt-2">
        <FileDrop kind="image" label="cover art" hint="square looks best · jpg / png" value={coverUrl} previewShape="square" onChange={setCoverUrl} />
      </div>
      <input className="mt-2" maxLength={200} value={credits} onChange={(event) => setCredits(event.target.value)} placeholder="who's on it, who produced it (optional)" aria-label="Credits" />
      <button type="button" role="switch" aria-checked={download} className="flip-line mt-3" onClick={() => setDownload(!download)}>
        let people download it
        <i aria-hidden />
      </button>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button disabled={busy || !fileUrl} className="btn btn-yellow">
          {busy ? "…" : "drop it"}
        </button>
        <span className="muted text-xs">only songs you made or have the okay to use</span>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

function Art({ item, big = false }: { item: Listing; big?: boolean }) {
  return item.coverUrl ? (
    <img src={item.coverUrl} alt={big ? `Cover of ${item.title}` : ""} loading={big ? undefined : "lazy"} className="song-art" />
  ) : (
    <span className="song-art cover-wide" style={coverStyle(item.id)} aria-hidden />
  );
}

const trackOf = (item: Listing) => ({ id: item.id, title: item.title, artist: item.author.displayName, href: pageOf(item) });

/** One song in a list. It plays right there. */
export function SongRow({ item }: { item: Listing }) {
  const track = useMemo(() => trackOf(item), [item]);
  if (!item.fileUrl) return null;
  return (
    <article className="track-row song-row" id={`listing-${item.id}`}>
      <ClipWindowPlayer src={item.fileUrl} start={0} length={item.clipSeconds} track={track} seed={item.id} art={<Art item={item} />} end={item.clipSeconds < 3600 ? <span className="muted text-xs tabular-nums">{clock(item.clipSeconds)}</span> : null}>
        <h3>
          <Link href={pageOf(item)} className="row-open">
            {item.title}
          </Link>
        </h3>
        <p className="row-facts">
          <NameLink profile={item.author} />
        </p>
      </ClipWindowPlayer>
    </article>
  );
}

export function SongList({ items }: { items: Listing[] }) {
  // What the mini player moves on to after you leave this page.
  useEffect(() => {
    setQueue(items.flatMap((item) => (item.fileUrl ? { ...trackOf(item), src: item.fileUrl, from: 0, length: item.clipSeconds, seed: item.id } : [])));
  }, [items]);
  return (
    <div className="track-rows">
      <Growing name="songs" items={items}>
        {(item) => <SongRow item={item} />}
      </Growing>
    </div>
  );
}

/** The whole page for one song. */
export function SongPage({ item, me, children }: { item: Listing; me: Profile | null; children?: React.ReactNode }) {
  const router = useRouter();
  const [atSecond, setAtSecond] = useState(0);
  const [seekTo, setSeekTo] = useState<ClipSeek | null>(null);
  const track = useMemo(() => trackOf(item), [item]);
  const mine = me?.id === item.userId;
  const notes = item.comments;
  return (
    <article className="song-page">
      <Art item={item} big />
      {item.fileUrl ? (
        <ClipWindowPlayer
          src={item.fileUrl}
          start={0}
          length={item.clipSeconds}
          track={track}
          seed={item.id}
          show="always"
          seekTo={seekTo}
          onClock={setAtSecond}
          marks={notes.map((note) => note.atSecond)}
        >
          <h1>{item.title}</h1>
          <p className="row-facts">
            <NameLink profile={item.author} />
          </p>
        </ClipWindowPlayer>
      ) : null}
      {item.description ? <p className="row-say">{item.description}</p> : null}
      <div className="row-acts mt-4">
        {mine ? (
          <Link href={`/studio?song=${item.id}`} className="btn btn-yellow">
            record a video
          </Link>
        ) : item.canDownload ? (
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
        {me ? (
          <SendTo item={{ listingId: item.id }} link={pageOf(item)} title={`${item.title} on UDG`} meId={me.id} className="row-link">
            send
          </SendTo>
        ) : (
          <ShareButton path={pageOf(item)} title={`${item.title} on UDG`} label="share" className="row-link gap-2" />
        )}
        {me && !mine ? <SaveForLater kind="listing" id={item.id} saved={item.saved} className="row-link" /> : null}
        {mine ? (
          <Link href={`/stats/${item.id}`} className="row-link">
            stats
          </Link>
        ) : null}
        {mine ? (
          <OwnerDelete href={`/api/listings/${item.id}`} onGone={() => router.replace("/songs")} />
        ) : me ? (
          <ReportButton kind="listing" id={item.id} who={item.author} className="row-link" />
        ) : null}
      </div>
      {children}
      <TimedNotes comments={notes} me={me} atSecond={atSecond} kind="beat_note" endpoint={`/api/listings/${item.id}/comments`} onSeek={(seconds) => setSeekTo({ at: seconds })} />
    </article>
  );
}
