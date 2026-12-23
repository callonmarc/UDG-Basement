"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileDrop } from "./FileDrop";
import { Avatar, ErrorNote, NameLink } from "./ui";
import { timeAgo } from "@/lib/format";
import { FEEDBACK_EMOJIS, type FeedbackCredit, type FeedbackTrack, type Profile } from "@/lib/types";

const CLIP = 20;

export function FeedbackComposer({ me, credit }: { me: Profile; credit: FeedbackCredit }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [audioUrl, setAudioUrl] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: data.get("title"),
        audioUrl: audioUrl || data.get("audioUrl"),
        startSecond: data.get("startSecond"),
        prompt: data.get("prompt"),
      }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not post.");
      return;
    }
    form.reset();
    setAudioUrl("");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card mb-5">
      <p className="stamp">20 seconds</p>
      <p className="text-sm font-semibold">your song</p>
      <p className="muted mt-1 text-sm">
        first one&apos;s free. then listen to 20 seconds someone else picked, react, then post again.
      </p>
      <p className="muted mt-2 font-mono text-xs">
        posted {credit.submissions} · reviews {credit.reviews} ·{" "}
        {credit.canSubmit ? "open" : "listen to someone else first"}
      </p>
      <fieldset disabled={!credit.canSubmit} className="mt-3 space-y-2">
        <input name="title" required placeholder="song title" />
        <FileDrop kind="audio" label="upload mp3 / wav / m4a" value={audioUrl} onChange={setAudioUrl} />
        <input
          name="audioUrl"
          placeholder="or paste a direct audio url"
          value={audioUrl}
          onChange={(event) => setAudioUrl(event.target.value)}
        />
        <label className="muted block text-xs">
          start of the 20 seconds they hear
          <input name="startSecond" type="number" min={0} defaultValue={0} className="mt-1" />
        </label>
        <textarea name="prompt" rows={2} placeholder="what do you want to know" />
        <button disabled={busy} className={`btn ${credit.canSubmit ? "btn-yellow" : "btn-ghost"}`}>
          {busy ? "…" : credit.canSubmit ? "post" : "give a review first"}
        </button>
      </fieldset>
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
  const [comment, setComment] = useState("");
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

  async function send() {
    if (!me) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/feedback/${item.id}/review`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: comment, reaction }),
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
      <p className="font-mono text-xs" style={{ color: "var(--yellow)" }}>
        {CLIP}s from {start}s
      </p>
      <h3 className="mt-1 truncate text-lg font-semibold">{item.title}</h3>
      <p className="muted mt-1 flex items-center gap-2 text-sm">
        <Avatar profile={item.author} size={20} />
        <NameLink profile={item.author} /> · {timeAgo(item.createdAt)} · {item.responseCount} takes
      </p>
      {item.prompt && <p className="mt-3 text-sm leading-6">{item.prompt}</p>}
      <audio ref={audioRef} src={item.audioUrl} preload="metadata" className="hidden" />
      {mine && <audio src={item.audioUrl} controls preload="metadata" className="mt-4 w-full" />}
      {!mine && (
        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={play}
            className={`grid h-10 w-10 place-items-center text-black ${done ? "btn-green" : "btn-yellow"}`}
            style={{ background: done ? "var(--green)" : "var(--yellow)" }}
            aria-label="Play clip"
          >
            ▶
          </button>
          <div className="min-w-0 flex-1">
            <div className={`progress ${done ? "done" : ""}`}>
              <span style={{ width: `${(heard / CLIP) * 100}%` }} />
            </div>
            <p className="muted mt-1 font-mono text-[11px]">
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
              {review.body && <p className="mt-1 text-sm">{review.body}</p>}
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
                onClick={() => setReaction(emoji)}
                className="grid h-10 w-10 place-items-center border text-lg"
                style={{
                  borderColor: reaction === emoji ? "var(--yellow)" : "var(--line)",
                  background: reaction === emoji ? "#161200" : "transparent",
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={2}
            placeholder="or write it"
            className="mt-3"
          />
          <button disabled={busy} onClick={send} className="btn btn-green mt-3">
            {busy ? "…" : "leave it"}
          </button>
          <ErrorNote>{error}</ErrorNote>
        </div>
      ) : (
        <p className="muted mt-4 text-sm">play the 20s they picked. then you can talk.</p>
      )}
    </article>
  );
}
