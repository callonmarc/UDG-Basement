"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ClipPicker, ClipWindowPlayer, useLocalClip, type ClipLength, type ClipSeek } from "./ClipPicker";
import { FileDrop } from "./FileDrop";
import { Avatar, ErrorNote, NameLink, OwnerDelete } from "./ui";
import { timeAgo } from "@/lib/format";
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
    router.refresh();
  }

  if (!credit.canSubmit) {
    return (
      <p className="muted mb-5 text-sm">play a clip below, then you can drop yours.</p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card mb-5">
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

  return (
    <article className="card">
      <h3 className="truncate text-lg font-semibold">{item.title}</h3>
      <p className="muted mt-1 flex items-center gap-2 text-sm">
        <Avatar profile={item.author} size={20} />
        <NameLink profile={item.author} /> · {timeAgo(item.createdAt)} · {clip}s
        {mine ? <OwnerDelete href={`/api/feedback/${item.id}`} /> : null}
      </p>
      {item.prompt ? <p className="mt-3 text-sm leading-6">{item.prompt}</p> : null}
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
      />
      <TimedNotes
        comments={item.comments ?? []}
        me={me}
        atSecond={atSecond}
        endpoint={`/api/feedback/${item.id}/comments`}
        onSeek={(seconds) => setSeekTo({ at: seconds })}
      />
      {mine ? (
        <div className="mt-4 space-y-2">
          {item.reviews.length === 0 && <p className="muted text-sm">no takes yet</p>}
          {item.reviews.map((review) => (
            <div key={review.id} className="border border-[var(--line)] p-3">
              <p className="muted text-xs">
                {review.reaction ?? ""} <NameLink profile={review.author} /> · {timeAgo(review.createdAt)}
              </p>
              {review.body ? <p className="mt-1 text-sm">{review.body}</p> : null}
            </div>
          ))}
        </div>
      ) : item.reviewed ? (
        <p className="muted mt-4 text-sm">you already left something</p>
      ) : unlocked ? (
        <div className="mt-4">
          <div className="flex flex-wrap gap-2">
            {FEEDBACK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                disabled={busy}
                onClick={() => {
                  setReaction(emoji);
                  void send(emoji);
                }}
                className="grid h-10 w-10 place-items-center border text-lg"
                style={{
                  borderRadius: "50%",
                  borderColor: reaction === emoji ? "var(--yellow)" : "var(--line)",
                  background: reaction === emoji ? "#161200" : "transparent",
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
          <ErrorNote>{error}</ErrorNote>
        </div>
      ) : (
        <p className="muted mt-4 text-sm">play it. tap an emoji after.</p>
      )}
    </article>
  );
}
