"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { X } from "lucide-react";
import { ClipPicker, ClipWindowPlayer, useLocalClip, type ClipLength, type ClipSeek } from "./ClipPicker";
import { Dropoff } from "./Dropoff";
import { FileDrop } from "./FileDrop";
import { Growing } from "./Growing";
import { Roll } from "./Roll";
import { ReportButton } from "./Report";
import { Launcher } from "./Launcher";
import { Ago, ErrorNote, NameLink, OwnerDelete } from "./ui";
import { stampWord } from "@/lib/paper";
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
  const [secondUrl, setSecondUrl] = useState("");
  const [versus, setVersus] = useState(false);
  const [ask, setAsk] = useState("");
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
        secondUrl: versus ? secondUrl : "",
        prompt: ask,
      }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not post.");
      return;
    }
    setAudioUrl("");
    setSecondUrl("");
    setVersus(false);
    setAsk("");
    setTitle("");
    setStart(0);
    setLength(20);
    local.clear();
    setOpen(false);
    stampWord("posted");
    router.refresh();
  }

  if (!credit.canSubmit) {
    return <p className="room-rule">hear somebody out and you can drop yours next.</p>;
  }
  if (!open) return <Launcher title="drop your song" onOpen={() => setOpen(true)} />;

  return (
    <form onSubmit={onSubmit} className="post-form">
      <div className="post-form-top">
        <b>drop your song</b>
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
      <input
        className="mt-2"
        value={ask}
        maxLength={140}
        onChange={(event) => setAsk(event.target.value)}
        placeholder="ask them something (optional). is the hook too long?"
        aria-label="Question for listeners"
      />
      {versus ? (
        <div className="mt-2">
          <FileDrop
            kind="audio"
            label="version 2"
            hint="same song, other mix or hook. they hear the same part of both and pick one"
            value={secondUrl}
            preview={false}
            onChange={setSecondUrl}
          />
          <button type="button" className="row-link" onClick={() => setVersus(false)}>
            <span>just one version</span>
          </button>
        </div>
      ) : (
        <button type="button" className="row-link" onClick={() => setVersus(true)}>
          <span>+ got two versions? let them pick</span>
        </button>
      )}
      <button disabled={busy || !audioUrl || (versus && !secondUrl)} className="btn btn-wide btn-yellow mt-3">
        {busy ? "…" : "post"}
      </button>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

/** Songs to hear one at a time, then your own with what people did. */
export function FeedbackRoom({ tracks, me, tab }: { tracks: FeedbackTrack[]; me: Profile | null; tab: "hear" | "yours" | "heard" }) {
  const [side, setSide] = useState(tab);
  const [first, setFirst] = useState("");
  const mine = tracks.filter((item) => item.userId === me?.id);
  const heard = tracks.filter((item) => item.reviewed);
  const waiting = tracks.filter((item) => item.userId !== me?.id && !item.reviewed);
  const now = waiting.find((item) => item.id === first) ?? waiting[0];
  const rest = waiting.filter((item) => item !== now);

  function skip() {
    const at = waiting.indexOf(now);
    setFirst(waiting[(at + 1) % waiting.length].id);
  }

  function choose(id: string) {
    setFirst(id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <>
      {me ? (
        <div className="work-tabs" role="tablist" aria-label="Feedback">
          {(
            [
              ["hear", "up next", waiting.length],
              ["yours", "yours", mine.length],
              ["heard", "heard", heard.length],
            ] as const
          ).map(([id, label, count]) => (
            <button key={id} type="button" role="tab" aria-selected={side === id} className={side === id ? "on" : ""} onClick={() => setSide(id)}>
              <span>{label}</span> {count ? <small>{count}</small> : null}
            </button>
          ))}
        </div>
      ) : null}
      {side === "hear" ? (
        now ? (
          <>
            <Hear key={now.id} item={now} me={me} onSkip={rest.length ? skip : undefined} />
            {rest.length ? (
              <div className="room-rest">
                <h2>after that</h2>
                {rest.map((item) => (
                  <button key={item.id} type="button" onClick={() => choose(item.id)}>
                    <b>{item.title}</b>
                    <span>
                      {item.author.displayName}
                      {item.secondUrl ? " · 2 versions" : ""}
                      {item.responseCount ? "" : " · nobody's heard it yet"}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </>
        ) : (
          <p className="room-empty">{tracks.length ? "you heard everything. drop something." : "no songs in the pile. drop the first one."}</p>
        )
      ) : (
        <div className="room-list">
          <Growing key={side} name={side} items={side === "yours" ? mine : heard}>
            {(item) => <Result item={item} me={me} />}
          </Growing>
          {(side === "yours" ? mine : heard).length ? null : (
            <p className="room-empty">{side === "yours" ? "nothing up yet. drop a song and see where people stop listening." : "songs you react to end up here."}</p>
          )}
        </div>
      )}
    </>
  );
}

function VersionSwitch({ second, onPick }: { second: boolean; onPick: (second: boolean) => void }) {
  return (
    <div className="versions" role="group" aria-label="Version">
      {[false, true].map((side) => (
        <button key={String(side)} type="button" aria-pressed={second === side} className={second === side ? "on" : ""} onClick={() => onPick(side)}>
          <span>version {side ? 2 : 1}</span>
        </button>
      ))}
    </div>
  );
}

function Hear({ item, me, onSkip }: { item: FeedbackTrack; me: Profile | null; onSkip?: () => void }) {
  const router = useRouter();
  const clip = item.clipSeconds === 30 ? 30 : 20;
  const [longEnough, setLongEnough] = useState(false);
  const [second, setSecond] = useState(false);
  const [heardBoth, setHeardBoth] = useState(!item.secondUrl);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [atSecond, setAtSecond] = useState(item.startSecond);
  const [seekTo, setSeekTo] = useState<ClipSeek | null>(null);
  const [open, setOpen] = useState(false);
  const timer = useRef(0);
  // How far they got without skipping ahead, and how much of that the server knows.
  const far = useRef({ at: 0, told: 0 });
  const canTell = Boolean(me);
  const unlocked = longEnough && heardBoth;

  function tell() {
    const heard = Math.round(far.current.at);
    if (!canTell || heard <= far.current.told) return;
    far.current.told = heard;
    void fetch(`/api/feedback/${item.id}/listen`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ heard }),
      keepalive: true,
    }).catch(() => undefined);
  }
  const tellRef = useRef(tell);
  useEffect(() => {
    tellRef.current = tell;
  });

  useEffect(() => {
    const leave = () => {
      if (document.visibilityState === "hidden") tellRef.current();
    };
    document.addEventListener("visibilitychange", leave);
    return () => {
      document.removeEventListener("visibilitychange", leave);
      window.clearTimeout(timer.current);
      tellRef.current();
    };
  }, []);

  function follow(seconds: number) {
    setAtSecond(seconds);
    const at = seconds - item.startSecond;
    if (at > far.current.at && at - far.current.at < 1.5) far.current.at = Math.min(clip, at);
  }

  function play() {
    if (second) setHeardBoth(true);
    if (!me || timer.current) return;
    void fetch(`/api/feedback/${item.id}/listen`, { method: "POST" }).catch(() => undefined);
    timer.current = window.setTimeout(() => setLongEnough(true), (Math.max(8, clip - 2) + 0.4) * 1000);
  }

  async function send(answer: { reaction?: string; pick?: "first" | "second" }) {
    setBusy(true);
    setError("");
    tell();
    const res = await fetch(`/api/feedback/${item.id}/review`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: "", ...answer }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not send.");
      return;
    }
    // The next song takes its place.
    router.refresh();
  }

  const notes = item.comments ?? [];
  return (
    <article className="hear">
      <ClipWindowPlayer
        src={second ? item.secondUrl : item.audioUrl}
        start={item.startSecond}
        length={clip}
        seekTo={seekTo}
        onClock={follow}
        onPlay={play}
        onStop={(finished) => {
          if (finished) tell();
        }}
        seed={item.id}
        marks={notes.map((note) => note.atSecond)}
        show="always"
      >
        <h2>{item.title}</h2>
        <p className="row-facts">
          <NameLink profile={item.author} />
          <span>
            <Ago at={item.createdAt} />
          </span>
        </p>
      </ClipWindowPlayer>
      {item.prompt ? <p className="hear-ask">&ldquo;{item.prompt}&rdquo;</p> : null}
      {item.secondUrl ? (
        <VersionSwitch
          second={second}
          onPick={(next) => {
            setSecond(next);
            if (next && timer.current) setHeardBoth(true);
          }}
        />
      ) : null}
      {me ? (
        <>
          <p className="hear-hint">
            {unlocked ? (item.secondUrl ? "which one hits?" : "what's it do for you?") : longEnough ? "now play version 2" : "play it through, then say what you think"}
          </p>
          {item.secondUrl ? (
            <div className="hear-vote" role="group" aria-label="Vote">
              <button type="button" disabled={busy || !unlocked} onClick={() => void send({ pick: "first" })}>
                <span>version 1</span>
              </button>
              <button type="button" disabled={busy || !unlocked} onClick={() => void send({ pick: "second" })}>
                <span>version 2</span>
              </button>
            </div>
          ) : (
            <div className={`react-row ${unlocked ? "" : "locked"}`} role="group" aria-label="React">
              {FEEDBACK_EMOJIS.map((emoji) => (
                <button key={emoji} type="button" disabled={busy || !unlocked} onClick={() => void send({ reaction: emoji })}>
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="hear-hint">
          <Link href="/join">join</Link> to say what you think
        </p>
      )}
      <ErrorNote>{error}</ErrorNote>
      <div className="row-acts">
        <button type="button" className="track-notes" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span>{notes.length ? `${notes.length} ${notes.length === 1 ? "note" : "notes"}` : "leave a note"}</span>
        </button>
        {me && me.id !== item.userId ? <ReportButton kind="feedback" id={item.id} who={item.author} className="row-link" /> : null}
        {onSkip ? (
          <button type="button" className="hear-skip" onClick={onSkip}>
            <span>skip</span>
          </button>
        ) : null}
      </div>
      {open ? (
        <TimedNotes
          comments={notes}
          me={me}
          atSecond={atSecond}
          kind="track_note"
          endpoint={`/api/feedback/${item.id}/comments`}
          onSeek={(seconds) => setSeekTo({ at: seconds })}
        />
      ) : null}
    </article>
  );
}

function Result({ item, me }: { item: FeedbackTrack; me: Profile | null }) {
  const mine = me?.id === item.userId;
  const clip = item.clipSeconds === 30 ? 30 : 20;
  const [atSecond, setAtSecond] = useState(item.startSecond);
  const [seekTo, setSeekTo] = useState<ClipSeek | null>(null);
  const [second, setSecond] = useState(false);
  const [open, setOpen] = useState(false);
  const notes = item.comments ?? [];
  const tally = FEEDBACK_EMOJIS.map((emoji) => [emoji, item.reviews.filter((review) => review.reaction === emoji).length] as const).filter(
    ([, count]) => count > 0,
  );
  const votes = [item.reviews.filter((review) => review.pick === "first").length, item.reviews.filter((review) => review.pick === "second").length];
  const cast = votes[0] + votes[1];

  return (
    <article className="result">
      <ClipWindowPlayer
        src={second ? item.secondUrl : item.audioUrl}
        start={item.startSecond}
        length={clip}
        seekTo={seekTo}
        onClock={setAtSecond}
        seed={item.id}
        marks={notes.map((note) => note.atSecond)}
      >
        <h3>{item.title}</h3>
        <p className="row-facts">
          {mine ? null : <NameLink profile={item.author} />}
          <span>
            <Ago at={item.createdAt} />
          </span>
          <span>{item.responseCount ? `${item.responseCount} ${item.responseCount === 1 ? "person" : "people"} answered` : "waiting on people"}</span>
        </p>
      </ClipWindowPlayer>
      {item.secondUrl ? <VersionSwitch second={second} onPick={setSecond} /> : null}
      {cast ? (
        <div className="votes">
          {votes.map((count, index) => (
            <p key={index} className={count > votes[1 - index] ? "ahead" : ""}>
              <span>version {index + 1}</span>
              <i>
                <u style={{ width: `${(count / cast) * 100}%` }} />
              </i>
              <b>
                <Roll value={count} />
              </b>
            </p>
          ))}
        </div>
      ) : null}
      {mine && item.heard.length ? <Dropoff heard={item.heard} start={item.startSecond} length={clip} /> : null}
      {tally.length ? (
        <div className="react-tally" aria-label="Reactions">
          {tally.map(([emoji, count]) => (
            <span key={emoji}>
              {emoji} <b>{count}</b>
            </span>
          ))}
        </div>
      ) : null}
      <div className="row-acts">
        <button type="button" className="track-notes" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span>{notes.length ? `${notes.length} ${notes.length === 1 ? "note" : "notes"}` : mine ? "who answered" : "leave a note"}</span>
        </button>
        {mine ? <OwnerDelete href={`/api/feedback/${item.id}`} /> : me ? <ReportButton kind="feedback" id={item.id} who={item.author} className="row-link" /> : null}
      </div>
      {open ? (
        <>
          <TimedNotes
            comments={notes}
            me={me}
            atSecond={atSecond}
            kind="track_note"
            endpoint={`/api/feedback/${item.id}/comments`}
            onSeek={(seconds) => setSeekTo({ at: seconds })}
          />
          {mine && item.reviews.length ? (
            <div className="react-who">
              {item.reviews.map((review) => (
                <p key={review.id} className="muted">
                  <span>{review.pick ? `version ${review.pick === "first" ? 1 : 2}` : (review.reaction ?? "")}</span> <NameLink profile={review.author} />{" "}
                  <Ago at={review.createdAt} />
                  {review.body ? <em>{review.body}</em> : null}
                </p>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
    </article>
  );
}
