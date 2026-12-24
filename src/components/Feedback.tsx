"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AudioLines, Lock, MessageCircle, X } from "lucide-react";
import { ClipPicker, ClipWindowPlayer, useLocalClip, type ClipLength, type ClipSeek } from "./ClipPicker";
import { FileDrop } from "./FileDrop";
import { Launcher } from "./Launcher";
import { Ago, Avatar, ErrorNote, NameLink, OwnerDelete } from "./ui";
import { FEEDBACK_EMOJIS, type FeedbackCredit, type FeedbackTrack, type Profile } from "@/lib/types";
import { TimedNotes } from "./TimedNotes";

function stem(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
}

export function FeedbackComposer({ credit }: { me: Profile; credit: FeedbackCredit }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [audioUrl, setAudioUrl] = useState("");
  const [title, setTitle] = useState("");
  const [start, setStart] = useState(0);
  const [length, setLength] = useState<ClipLength>(20);
  const [open, setOpen] = useState(false);
  const local = useLocalClip();
  const clipSrc = local.src || audioUrl;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title,
        audioUrl,
        startSecond: start,
        clipSeconds: length,
        prompt: "",
      }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not post.");
      return;
    }
    setAudioUrl("");
    setTitle("");
    setStart(0);
    setLength(20);
    local.clear();
    setOpen(false);
    router.refresh();
  }

  if (!credit.canSubmit) {
    return <Launcher icon={Lock} title="play a song first" hint="hear someone out below, then you can drop yours" />;
  }
  if (!open) {
    return <Launcher icon={AudioLines} title="get feedback" hint="drop 20 or 30 seconds and see what people say" onOpen={() => setOpen(true)} />;
  }

  return (
    <form onSubmit={onSubmit} className="card post-form">
      <div className="post-form-top">
        <b>get feedback</b>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <FileDrop
        kind="audio"
        label="your song"
        hint="mp3 / wav / m4a · drag the 20 or 30s they hear"
        value={audioUrl}
        preview={false}
        onPick={(file) => {
          local.pick(file);
          setStart(0);
          if (!title) setTitle(stem(file.name));
        }}
        onChange={setAudioUrl}
      />
      {clipSrc ? (
        <ClipPicker key={clipSrc} src={clipSrc} start={start} length={length} onStart={setStart} onLength={setLength} />
      ) : null}
      <input
        className="mt-2"
        name="title"
        required
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="title"
      />
      <button disabled={busy || !audioUrl} className="btn btn-wide btn-yellow mt-3">
        {busy ? "…" : "post"}
      </button>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

export function FeedbackCard({ item, me }: { item: FeedbackTrack; me: Profile | null }) {
  const router = useRouter();
  const [unlocked, setUnlocked] = useState(item.reviewed);
  const [reaction, setReaction] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mine = me?.id === item.userId;
  const clip = item.clipSeconds === 30 ? 30 : 20;
  const [atSecond, setAtSecond] = useState(item.startSecond);
  const [seekTo, setSeekTo] = useState<ClipSeek | null>(null);
  const [open, setOpen] = useState(false);

  async function play() {
    if (!me || mine) return;
    await fetch(`/api/feedback/${item.id}/listen`, { method: "POST" });
  }

  async function send(next = reaction) {
    if (!me || (!next && !reaction)) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/feedback/${item.id}/review`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: "", reaction: next ?? reaction }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not send.");
      return;
    }
    setUnlocked(true);
    router.refresh();
  }

  const notes = item.comments ?? [];
  const tally = FEEDBACK_EMOJIS.map((emoji) => [emoji, item.reviews.filter((review) => review.reaction === emoji).length] as const).filter(
    ([, count]) => count > 0,
  );
  const said = item.responseCount;

  return (
    <article className="card track-card">
      <ClipWindowPlayer
        src={item.audioUrl}
        start={item.startSecond}
        length={clip}
        seekTo={seekTo}
        onClock={setAtSecond}
        onPlay={() => {
          void play();
          setTimeout(() => setUnlocked(true), Math.max(8, clip - 2) * 1000);
        }}
        seed={item.id}
        marks={notes.map((note) => note.atSecond)}
      >
        <h3>{item.title}</h3>
        <p className="muted track-by">
          <Avatar profile={item.author} size={18} />
          <NameLink profile={item.author} />
          <span>
            · <Ago at={item.createdAt} />
          </span>
        </p>
        <p className="muted track-said">{said ? `${said} ${said === 1 ? "person" : "people"} reacted` : "no reactions yet"}</p>
      </ClipWindowPlayer>
      {item.prompt ? <p className="mt-3 text-sm leading-6">{item.prompt}</p> : null}
      {mine ? (
        tally.length ? (
          <div className="react-tally" aria-label="Reactions">
            {tally.map(([emoji, count]) => (
              <span key={emoji}>
                {emoji} <b>{count}</b>
              </span>
            ))}
          </div>
        ) : null
      ) : item.reviewed ? null : (
        <div className={`react-row ${unlocked ? "" : "locked"}`} role="group" aria-label="React">
          {FEEDBACK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              disabled={busy || !unlocked || !me}
              className={reaction === emoji ? "on" : ""}
              onClick={() => {
                setReaction(emoji);
                void send(emoji);
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
      <div className="track-foot">
        <p className="muted track-hint">
          {mine ? (tally.length ? "what people think" : "waiting on people") : item.reviewed ? "you reacted to this" : unlocked ? "tap one" : "play it to react"}
        </p>
        <button type="button" className={`track-notes ${open ? "on" : ""}`} aria-expanded={open} onClick={() => setOpen(!open)}>
          <MessageCircle size={17} />
          {notes.length ? `${notes.length} ${notes.length === 1 ? "note" : "notes"}` : "note"}
        </button>
        {mine ? <OwnerDelete href={`/api/feedback/${item.id}`} /> : null}
      </div>
      <ErrorNote>{error}</ErrorNote>
      {open ? (
        <TimedNotes
          comments={notes}
          me={me}
          atSecond={atSecond}
          endpoint={`/api/feedback/${item.id}/comments`}
          onSeek={(seconds) => setSeekTo({ at: seconds })}
        />
      ) : null}
      {mine && open && item.reviews.length ? (
        <div className="react-who">
          {item.reviews.map((review) => (
            <p key={review.id} className="muted">
              <span>{review.reaction ?? ""}</span> <NameLink profile={review.author} /> <Ago at={review.createdAt} />
              {review.body ? <em>{review.body}</em> : null}
            </p>
          ))}
        </div>
      ) : null}
    </article>
  );
}
