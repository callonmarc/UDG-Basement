"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileDrop } from "./FileDrop";
import { Avatar, ErrorNote, NameLink } from "./ui";
import { timeAgo } from "@/lib/format";
import { FEEDBACK_EMOJIS, type FeedbackCredit, type FeedbackTrack, type Profile } from "@/lib/types";

const CLIP = 20;

function stem(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
}

export function FeedbackComposer({ credit }: { me: Profile; credit: FeedbackCredit }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [audioUrl, setAudioUrl] = useState("");
  const [title, setTitle] = useState("");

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
        startSecond: 0,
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
    router.refresh();
  }

  if (!credit.canSubmit) {
    return (
      <p className="muted mb-5 text-sm">play 20 seconds on a song below, then you can drop yours.</p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="card mb-5">
      <FileDrop
        kind="audio"
        label="your song"
        hint="mp3 / wav / m4a · they hear the first 20s"
        value={audioUrl}
        preview={false}
        onChange={(url, fileName) => {
          setAudioUrl(url);
          if (fileName && !title) setTitle(stem(fileName));
        }}
      />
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
  const audioRef = useRef<HTMLAudioElement>(null);
  const [heard, setHeard] = useState(0);
  const [unlocked, setUnlocked] = useState(item.reviewed);
  const [reaction, setReaction] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const mine = me?.id === item.userId;
  const start = item.startSecond;
  const maxHeard = useRef(0);
  const done = heard >= CLIP - 0.25;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      if (audio.currentTime < start) audio.currentTime = start;
      const end = start + CLIP;
      if (audio.currentTime > end) {
        audio.pause();
        audio.currentTime = end;
      }
      const seconds = Math.min(CLIP, Math.max(0, audio.currentTime - start));
      if (seconds > maxHeard.current) maxHeard.current = seconds;
      setHeard(maxHeard.current);
      if (maxHeard.current >= CLIP - 0.25) setUnlocked(true);
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("seeking", onTime);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("seeking", onTime);
    };
  }, [start]);

  async function play() {
    if (!me || mine) return;
    await fetch(`/api/feedback/${item.id}/listen`, { method: "POST" });
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = start;
    await audio.play().catch(() => undefined);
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
    router.refresh();
  }

  return (
    <article className="card">
      <h3 className="truncate text-lg font-semibold">{item.title}</h3>
      <p className="muted mt-1 flex items-center gap-2 text-sm">
        <Avatar profile={item.author} size={20} />
        <NameLink profile={item.author} /> · {timeAgo(item.createdAt)}
      </p>
      {item.prompt ? <p className="mt-3 text-sm leading-6">{item.prompt}</p> : null}
      <audio ref={audioRef} src={item.audioUrl} preload="metadata" className="hidden" />
      {mine && <audio src={item.audioUrl} controls preload="metadata" className="mt-4 w-full" />}
      {!mine && (
        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={play}
            className="grid h-11 w-11 place-items-center text-black"
            style={{
              background: done ? "var(--green)" : "var(--yellow)",
              borderRadius: "50%",
            }}
            aria-label="Play clip"
          >
            ▶
          </button>
          <div className="min-w-0 flex-1">
            <div className={`progress ${done ? "done" : ""}`}>
              <span style={{ width: `${(heard / CLIP) * 100}%` }} />
            </div>
            <p className="muted mt-1 text-[11px]">
              {heard.toFixed(0)}s / {CLIP}s
            </p>
          </div>
        </div>
      )}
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
