"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar, ErrorNote, NameLink } from "./ui";
import { timeAgo } from "@/lib/format";
import { FEEDBACK_EMOJIS, type FeedbackCredit, type FeedbackTrack, type Profile } from "@/lib/types";

const CLIP = 20;

export function FeedbackComposer({
  me,
  credit,
}: {
  me: Profile;
  credit: FeedbackCredit;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
        audioUrl: data.get("audioUrl"),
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
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className={`surface mb-6 p-5 ${credit.canSubmit ? "" : "opacity-70"}`}>
      <p className="eyebrow text-neon">Put a song in the pile</p>
      <p className="mt-2 text-sm leading-6 text-zinc-400">
        First song is free. After that you listen to 20 seconds someone else picked, then leave a comment or emoji
        before you can drop another.
      </p>
      <p className="mt-2 text-xs font-bold uppercase tracking-wide text-zinc-500">
        Posted {credit.submissions} · reviews given {credit.reviews} ·{" "}
        {credit.canSubmit ? "you can post" : "give a review to unlock the next one"}
      </p>
      <fieldset disabled={!credit.canSubmit} className="mt-4 space-y-3">
        <input name="title" required placeholder="Song title" className="w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm" />
        <input
          name="audioUrl"
          required
          placeholder="Direct audio URL (mp3 / wav)"
          className="w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm"
        />
        <label className="block text-xs font-bold uppercase tracking-wide text-zinc-500">
          Start of the 20 seconds you want people to hear
          <input
            name="startSecond"
            type="number"
            min={0}
            defaultValue={0}
            className="mt-1 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm"
          />
        </label>
        <textarea
          name="prompt"
          rows={2}
          placeholder="What do you want to know? Be specific."
          className="w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm"
        />
        <button disabled={busy} className="accent-button min-h-11 px-5 text-sm font-black uppercase">
          {busy ? "Posting…" : "Post to feedback"}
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
    <article className="surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow text-neon">
            Listen {CLIP}s from {start}s
          </p>
          <h3 className="mt-1 truncate text-xl font-black">{item.title}</h3>
          <p className="mt-1 flex items-center gap-2 text-sm text-zinc-500">
            <Avatar profile={item.author} size={22} />
            <NameLink profile={item.author} /> · {timeAgo(item.createdAt)} · {item.responseCount} takes
          </p>
        </div>
      </div>
      <p className="mt-4 text-sm leading-6 text-zinc-200">{item.prompt}</p>
      <audio ref={audioRef} src={item.audioUrl} preload="metadata" className="hidden" />
      <div className="mt-4 muted-surface border-l-2 border-l-neon p-3">
        <div className="flex items-center gap-3">
          <button onClick={play} className="grid h-10 w-10 place-items-center bg-neon text-black" aria-label="Play clip">
            ▶
          </button>
          <div className="min-w-0 flex-1">
            <div className="h-1.5 overflow-hidden bg-[#303239]">
              <div className="h-full bg-neon" style={{ width: `${(heard / CLIP) * 100}%` }} />
            </div>
            <p className="mt-1 text-[11px] tabular-nums text-zinc-500">
              {heard.toFixed(0)}s / {CLIP}s they picked
            </p>
          </div>
        </div>
      </div>
      {mine ? (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">Takes on your clip</p>
          {item.reviews.length === 0 && <p className="text-sm text-zinc-500">Nothing yet. Sit tight.</p>}
          {item.reviews.map((review) => (
            <div key={review.id} className="border border-[#34352f] p-3">
              <p className="text-xs text-zinc-500">
                {review.reaction ?? ""} <NameLink profile={review.author} /> · {timeAgo(review.createdAt)}
              </p>
              {review.body && <p className="mt-1 text-sm text-zinc-200">{review.body}</p>}
            </div>
          ))}
        </div>
      ) : item.reviewed ? (
        <p className="mt-4 text-sm text-zinc-400">You already left something on this one.</p>
      ) : (
        <div className="mt-4">
          {!unlocked && (
            <p className="rounded-none border border-dashed border-[#3b3d45] bg-[#0e0f12] p-3.5 text-sm text-zinc-500">
              Hit play. Feedback unlocks after the 20 seconds they selected.
            </p>
          )}
          {unlocked && (
            <>
              <div className="flex flex-wrap gap-2">
                {FEEDBACK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setReaction(emoji)}
                    className={`grid h-10 w-10 place-items-center border text-lg ${
                      reaction === emoji ? "border-neon bg-[#1b1d16]" : "border-[#3a3b35]"
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={2}
                placeholder="Or write it. Honest is the point."
                className="mt-3 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm"
              />
              <button
                disabled={busy}
                onClick={send}
                className="accent-button mt-3 min-h-10 px-4 text-sm font-black uppercase"
              >
                {busy ? "Sending…" : "Leave it"}
              </button>
              <ErrorNote>{error}</ErrorNote>
            </>
          )}
        </div>
      )}
    </article>
  );
}
