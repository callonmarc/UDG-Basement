"use client";

import { rip } from "@/lib/paper";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowUp, Bell, BellOff, Copy, Ellipsis, Flag, Mic, Plus, Reply, Trash2, UserRound, UserX, X } from "lucide-react";
import { uploadMedia } from "@/lib/client-upload";
import { clock, messageWords } from "@/lib/format";
import { AUDIO_ACCEPT, AUDIO_TYPES, guessType, IMAGE_ACCEPT, LIMITS, VIDEO_ACCEPT, VIDEO_TYPES, type UploadKind } from "@/lib/media";
import { CHAT_EMOJIS, type ChatPerson, type ChatView, type DirectMessage, type MessageKind } from "@/lib/types";
import { finishVoice, hushAll, shrinkPicture, startVoice, VOICE_MOST, type VoiceTake } from "@/lib/voice";
import { ChatBubble } from "./ChatBubble";
import { LowSheet } from "./LowSheet";
import { MarkSeen } from "./MarkSeen";
import { ReportSheet } from "./Report";
import { Avatar } from "./ui";

type Going = DirectMessage & { state: "sending" | "failed" | "sent"; problem?: string };
/** What it takes to send a message, kept so a failed one can go again. */
type Outgoing = { kind: MessageKind; body: string; replyTo: string; seconds: number; peaks: string; file?: File; mediaUrl?: string };
type Feed = { older: DirectMessage[]; view: ChatView };

const EMPTY = { reply: null, reactions: [], shared: null, mediaUrl: null, seconds: 0, peaks: "", mine: true } as const;
const still = () => () => undefined;

/** Adds what just came in. Whatever slid out of the newest page moves to the older ones. */
function merge(feed: Feed, view: ChatView): Feed {
  const from = feed.view.messages.findIndex((message) => message.id === view.messages[0]?.id);
  if (!view.more || from === 0) return { older: view.more ? feed.older : [], view };
  if (from < 0) return { older: [], view };
  return { older: [...feed.older, ...feed.view.messages.slice(0, from)], view };
}

export function Chat({ person, start, blocked: startBlocked, muted: startMuted }: { person: ChatPerson; start: ChatView; blocked: boolean; muted: boolean }) {
  const name = person.displayName;
  const base = `/api/messages/${person.username}`;
  const [feed, setFeed] = useState<Feed>({ older: [], view: start });
  const [going, setGoing] = useState<Going[]>([]);
  const [olderDone, setOlderDone] = useState(!start.more);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<DirectMessage | null>(null);
  const [menu, setMenu] = useState("");
  const [options, setOptions] = useState(false);
  const [picture, setPicture] = useState("");
  const [reporting, setReporting] = useState<{ kind: "message" | "person"; id: string } | null>(null);
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(startBlocked);
  const [muted, setMuted] = useState(startMuted);
  const [talking, setTalking] = useState(false);
  const here = useSyncExternalStore(still, () => true, () => false);

  const shell = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const outbox = useRef(new Map<string, Outgoing>());
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const changes = useRef(0);
  const typedAt = useRef(0);
  const fetching = useRef(false);
  /** Files sent from this phone keep showing from here, so they don't blink when the upload is done. */
  const [local, setLocal] = useState<Record<string, string>>({});
  const made = useRef<string[]>([]);

  const load = useCallback(async () => {
    const turn = changes.current;
    try {
      const res = await fetch(base);
      if (!res.ok) return false;
      const view = (await res.json()) as ChatView;
      // Something changed here while this was on its way, so it's already old.
      if (turn !== changes.current) return false;
      setFeed((now) => merge(now, view));
      const there = new Set(view.messages.map((message) => message.id));
      setGoing((now) => (now.some((item) => there.has(item.id)) ? now.filter((item) => !there.has(item.id)) : now));
      return `${view.messages.at(-1)?.id}${view.seenId}${view.typing}`;
    } catch {
      return false;
    }
  }, [base]);

  // Checks often while people are talking and slows down when it goes quiet.
  useEffect(() => {
    let dead = false;
    let timer = 0;
    let quiet = 0;
    let before: string | false = false;
    const round = async () => {
      window.clearTimeout(timer);
      if (document.visibilityState === "visible") {
        const now = await load();
        quiet = now === before ? quiet + 1 : 0;
        before = now;
      }
      if (!dead) {
        window.clearTimeout(timer);
        timer = window.setTimeout(round, quiet > 40 ? 9000 : 2500);
      }
    };
    const back = () => {
      if (document.visibilityState !== "visible") return;
      quiet = 0;
      void round();
    };
    timer = window.setTimeout(round, 1200);
    document.addEventListener("visibilitychange", back);
    return () => {
      dead = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [load]);

  // iPhones slide the keyboard over the page without telling it. This keeps the text field right above it.
  useEffect(() => {
    const view = window.visualViewport;
    const box = shell.current;
    if (!view || !box) return;
    const fit = () => {
      box.style.setProperty("--chat-h", `${view.height}px`);
      box.style.setProperty("--chat-y", `${view.offsetTop}px`);
      box.classList.toggle("keys-up", window.innerHeight - view.height > 120);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, []);

  useEffect(() => {
    const box = field.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 132)}px`;
  }, [body, talking]);

  useEffect(() => {
    const urls = made.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function toBottom() {
    scroller.current?.scrollTo({ top: 0 });
  }

  async function ask(path: string, method: string, data?: object): Promise<string> {
    try {
      const res = await fetch(base + path, {
        method,
        headers: { "content-type": "application/json" },
        body: data ? JSON.stringify(data) : undefined,
      });
      if (res.ok) return "";
      return (await res.json().catch(() => ({}))).error ?? "That didn't work. Try again.";
    } catch {
      return "No connection. Try again.";
    }
  }

  async function deliver(id: string) {
    const out = outbox.current.get(id);
    if (!out) return;
    const settle = (change: Partial<Going>) => setGoing((now) => now.map((item) => (item.id === id ? { ...item, ...change } : item)));
    settle({ state: "sending", problem: undefined });
    let problem = "";
    if (out.file && !out.mediaUrl) {
      try {
        out.mediaUrl = await uploadMedia(out.file, out.kind === "voice" ? "audio" : (out.kind as UploadKind));
      } catch (reason) {
        problem = reason instanceof Error ? reason.message : "Upload failed.";
      }
    }
    if (!problem) {
      // One at a time, so they land in the order they were sent.
      const turn = line.current.then(() =>
        ask("", "POST", { id, kind: out.kind, body: out.body, replyTo: out.replyTo, mediaUrl: out.mediaUrl, seconds: out.seconds, peaks: out.peaks }),
      );
      line.current = turn;
      problem = await turn;
    }
    if (problem) {
      settle({ state: "failed", problem });
      return;
    }
    outbox.current.delete(id);
    changes.current += 1;
    settle({ state: "sent" });
    void load();
  }

  function post(out: Outgoing) {
    const id = crypto.randomUUID();
    let mediaUrl: string | null = null;
    if (out.file) {
      mediaUrl = URL.createObjectURL(out.file);
      made.current.push(mediaUrl);
      const url = mediaUrl;
      setLocal((now) => ({ ...now, [id]: url }));
    }
    outbox.current.set(id, out);
    const reply = replyTo ? { mine: replyTo.mine, kind: replyTo.kind, body: replyTo.body } : null;
    setGoing((now) => [
      ...now,
      { ...EMPTY, id, reactions: [], kind: out.kind, body: out.body, seconds: out.seconds, peaks: out.peaks, mediaUrl, reply, createdAt: new Date().toISOString(), state: "sending" },
    ]);
    setReplyTo(null);
    setError("");
    toBottom();
    void deliver(id);
  }

  function sendText() {
    const text = body.trim();
    if (!text) return;
    setBody("");
    typedAt.current = 0;
    post({ kind: "text", body: text, replyTo: replyTo?.id ?? "", seconds: 0, peaks: "" });
    field.current?.focus();
  }

  async function sendFiles(files: File[]) {
    for (const file of files.slice(0, 10)) {
      const type = file.type || guessType(file.name);
      const kind = VIDEO_TYPES.includes(type) ? "video" : AUDIO_TYPES.includes(type) ? "audio" : type.startsWith("image/") ? "image" : null;
      if (!kind) {
        setError("Only photos, videos and songs.");
        continue;
      }
      try {
        const ready = kind === "image" ? await shrinkPicture(file) : file;
        if (ready.size > LIMITS[kind]) throw new Error(`That ${kind === "audio" ? "song" : kind} is too big. ${LIMITS[kind] / 1024 / 1024}MB is the most.`);
        post({ kind, body: kind === "audio" ? file.name.replace(/\.[^.]+$/, "") : "", replyTo: replyTo?.id ?? "", seconds: 0, peaks: "", file: ready });
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : "Can't send that.");
      }
    }
  }

  function type(value: string) {
    setBody(value);
    const now = Date.now();
    if (!value.trim() || now - typedAt.current < 3500) return;
    typedAt.current = now;
    void ask("", "PATCH", { typing: true });
  }

  /** Shows the change right away and puts it back if it didn't go through. */
  async function change(id: string, next: (message: DirectMessage) => DirectMessage | null, path: string, method: string, data?: object) {
    const before = feed;
    const apply = (list: DirectMessage[]) => list.map((item) => (item.id === id ? next(item) : item)).filter((item) => item !== null);
    changes.current += 1;
    setFeed((now) => ({ older: apply(now.older), view: { ...now.view, messages: apply(now.view.messages) } }));
    const problem = await ask(path, method, data);
    changes.current += 1;
    if (problem) {
      setError(problem);
      setFeed(before);
    }
    void load();
  }

  function react(message: DirectMessage, emoji: string) {
    setMenu("");
    const now = message.reactions.find((item) => item.mine)?.emoji;
    const pick = now === emoji ? "" : emoji;
    void change(
      message.id,
      (item) => ({ ...item, reactions: [...item.reactions.filter((one) => !one.mine), ...(pick ? [{ emoji: pick, mine: true }] : [])] }),
      `/${message.id}`,
      "PUT",
      { emoji: pick },
    );
  }

  function unsend(message: DirectMessage) {
    const row = document.querySelector<HTMLElement>(`[data-message="${message.id}"]`);
    rip(row, false, row?.querySelector(".chat-bubble"));
    setMenu("");
    if (replyTo?.id === message.id) setReplyTo(null);
    setGoing((now) => now.filter((item) => item.id !== message.id));
    void change(message.id, () => null, `/${message.id}`, "DELETE");
  }

  function answer(message: DirectMessage) {
    setMenu("");
    setReplyTo(message);
    field.current?.focus();
  }

  async function copy(message: DirectMessage) {
    setMenu("");
    try {
      await navigator.clipboard.writeText(message.body);
    } catch {
      setError("Couldn't copy that.");
    }
  }

  async function mute() {
    setOptions(false);
    const problem = await ask("", "PATCH", { muted: !muted });
    if (problem) setError(problem);
    else setMuted(!muted);
  }

  async function block() {
    setOptions(false);
    if (!blocked && !window.confirm(`Block ${name}? You won't see each other's stuff or be able to message.`)) return;
    const problem = await ask("/block", "POST", { on: !blocked });
    if (problem) setError(problem);
    else setBlocked(!blocked);
  }

  async function loadOlder() {
    const oldest = (feed.older[0] ?? feed.view.messages[0])?.id;
    if (fetching.current || olderDone || !oldest) return;
    fetching.current = true;
    try {
      const res = await fetch(`${base}?before=${oldest}`);
      if (res.ok) {
        const page = (await res.json()) as ChatView;
        setFeed((now) => ((now.older[0] ?? now.view.messages[0])?.id === oldest ? { ...now, older: [...page.messages, ...now.older] } : now));
        setOlderDone(!page.more);
      }
    } catch {
      /* the next scroll tries again */
    } finally {
      fetching.current = false;
    }
  }

  const there = new Set(feed.view.messages.map((message) => message.id));
  const list: (DirectMessage & Partial<Pick<Going, "state" | "problem">>)[] = [...feed.older, ...feed.view.messages, ...going.filter((item) => !there.has(item.id))].map((item) =>
    local[item.id] ? { ...item, mediaUrl: local[item.id] } : item,
  );
  const newest = list.at(-1);
  const heard = list.findLast((message) => !message.mine)?.id ?? "";
  const chosen = list.find((message) => message.id === menu && !message.state) ?? null;

  return (
    <div ref={shell} className="chat-page">
      <MarkSeen path={base} method="PATCH" stamp={heard} />
      <header className="chat-top">
        <Link href="/inbox?tab=messages" className="chat-icon" aria-label="All messages" data-back>
          <ArrowLeft size={22} />
        </Link>
        <Link href={`/profile/${person.username}`} className="chat-who">
          <Avatar profile={person} size={38} />
          <span>
            <b>
              {name}
              {muted ? <BellOff size={13} aria-label="muted" /> : null}
            </b>
            <small>{feed.view.typing ? "typing…" : `@${person.username}`}</small>
          </span>
        </Link>
        <button type="button" className="chat-icon" onClick={() => setOptions(true)} aria-label="Chat options">
          <Ellipsis size={22} />
        </button>
      </header>

      <div
        ref={scroller}
        className="chat-scroll"
        onScroll={(event) => {
          const box = event.currentTarget;
          // It's upside down: zero is the bottom.
          if (box.scrollHeight - box.clientHeight + box.scrollTop < 500) void loadOlder();
        }}
      >
        <div className="chat-lines">
          {olderDone ? (
            <div className="chat-start">
              <Avatar profile={person} size={72} />
              <b>{name}</b>
              <p>{list.length ? `this is where you and ${name} started.` : `say what's up to ${name}.`}</p>
            </div>
          ) : (
            <button type="button" className="chat-older" onClick={() => void loadOlder()}>
              older messages
            </button>
          )}
          {list.map((message, i) => {
            const before = list[i - 1];
            const after = list[i + 1];
            const gap = !before || Date.parse(message.createdAt) - Date.parse(before.createdAt) > 60 * 60 * 1000;
            const nextGap = !after || Date.parse(after.createdAt) - Date.parse(message.createdAt) > 60 * 60 * 1000;
            return (
              <div key={message.id} className="chat-item" data-message={message.id}>
                {gap ? <p className="chat-time">{chatTime(message.createdAt, here)}</p> : null}
                <ChatBubble
                  message={message}
                  name={name}
                  first={gap || before?.mine !== message.mine}
                  last={nextGap || after?.mine !== message.mine}
                  onMenu={() => !message.state && setMenu(message.id)}
                  onReply={() => !message.state && !blocked && answer(message)}
                  onHeart={() => !message.state && react(message, CHAT_EMOJIS[0])}
                  onPicture={setPicture}
                />
                {message.state === "failed" ? (
                  <p className="chat-failed">
                    {message.problem}{" "}
                    <button type="button" onClick={() => void deliver(message.id)}>
                      try again
                    </button>{" "}
                    <button
                      type="button"
                      onClick={() => {
                        outbox.current.delete(message.id);
                        setGoing((now) => now.filter((item) => item.id !== message.id));
                      }}
                    >
                      delete
                    </button>
                  </p>
                ) : message === newest && message.mine ? (
                  <p className="chat-seen">{message.state === "sending" ? "sending…" : feed.view.seenId === message.id ? "seen" : "sent"}</p>
                ) : null}
              </div>
            );
          })}
          {feed.view.typing ? (
            <p className="chat-typing" aria-label={`${name} is typing`}>
              <i />
              <i />
              <i />
            </p>
          ) : null}
        </div>
      </div>

      <div className="chat-foot">
        {error ? (
          <p className="chat-error" role="alert">
            {error}
            <button type="button" onClick={() => setError("")} aria-label="Dismiss">
              <X size={15} />
            </button>
          </p>
        ) : null}
        {blocked ? (
          <p className="chat-blocked">
            you blocked {name}.{" "}
            <button type="button" onClick={() => void block()}>
              unblock
            </button>
          </p>
        ) : talking ? (
          <VoiceBar
            onCancel={(problem) => {
              setTalking(false);
              if (problem) setError(problem);
            }}
            onDone={(note) => {
              setTalking(false);
              post({ kind: "voice", body: "", replyTo: replyTo?.id ?? "", ...note });
            }}
          />
        ) : (
          <>
            {replyTo ? (
              <p className="chat-replying">
                <Reply size={16} aria-hidden />
                <span>
                  <b>{replyTo.mine ? "you" : name}</b> {messageWords(replyTo)}
                </span>
                <button type="button" onClick={() => setReplyTo(null)} aria-label="Don't reply">
                  <X size={17} />
                </button>
              </p>
            ) : null}
            <form
              className="chat-form"
              onSubmit={(event) => {
                event.preventDefault();
                sendText();
              }}
            >
              <label className="chat-icon" aria-label="Send a photo, video or song">
                <Plus size={24} />
                <input
                  type="file"
                  multiple
                  accept={`${IMAGE_ACCEPT},${VIDEO_ACCEPT},${AUDIO_ACCEPT}`}
                  onChange={(event) => {
                    void sendFiles([...(event.target.files ?? [])]);
                    event.target.value = "";
                  }}
                />
              </label>
              <textarea
                ref={field}
                rows={1}
                value={body}
                maxLength={2000}
                enterKeyHint="send"
                placeholder={`message ${name}`}
                aria-label={`Message ${name}`}
                onChange={(event) => type(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  sendText();
                }}
                onPaste={(event) => {
                  const files = [...event.clipboardData.files];
                  if (!files.length) return;
                  event.preventDefault();
                  void sendFiles(files);
                }}
              />
              {body.trim() ? (
                <button type="submit" className="chat-send" aria-label="Send" onPointerDown={(event) => event.preventDefault()}>
                  <ArrowUp size={21} strokeWidth={2.6} />
                </button>
              ) : (
                <button type="button" className="chat-icon" aria-label="Record a voice note" onClick={() => setTalking(true)}>
                  <Mic size={22} />
                </button>
              )}
            </form>
          </>
        )}
      </div>

      {chosen ? (
        <LowSheet label="Message options" onClose={() => setMenu("")}>
          {blocked ? null : (
            <div className="chat-pick">
              {CHAT_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`React ${emoji}`}
                  aria-pressed={chosen.reactions.some((item) => item.mine && item.emoji === emoji)}
                  onClick={() => react(chosen, emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
          {blocked ? null : (
            <button type="button" className="sheet-line" onClick={() => answer(chosen)}>
              <Reply size={19} /> reply
            </button>
          )}
          {chosen.kind === "text" ? (
            <button type="button" className="sheet-line" onClick={() => void copy(chosen)}>
              <Copy size={19} /> copy
            </button>
          ) : null}
          {chosen.mine ? (
            <button type="button" className="sheet-line red" onClick={() => unsend(chosen)}>
              <Trash2 size={19} /> unsend
            </button>
          ) : (
            <button
              type="button"
              className="sheet-line red"
              onClick={() => {
                setMenu("");
                setReporting({ kind: "message", id: chosen.id });
              }}
            >
              <Flag size={19} /> report
            </button>
          )}
          <p className="muted text-xs">{fullTime(chosen.createdAt)}</p>
        </LowSheet>
      ) : null}
      {options ? (
        <LowSheet label="Chat options" onClose={() => setOptions(false)}>
          <Link href={`/profile/${person.username}`} className="sheet-line">
            <UserRound size={19} /> see their page
          </Link>
          <button type="button" className="sheet-line" onClick={() => void mute()}>
            {muted ? <Bell size={19} /> : <BellOff size={19} />} {muted ? "unmute" : "mute notifications"}
          </button>
          <button type="button" className="sheet-line red" onClick={() => void block()}>
            <UserX size={19} /> {blocked ? "unblock" : "block"}
          </button>
          <button
            type="button"
            className="sheet-line red"
            onClick={() => {
              setOptions(false);
              setReporting({ kind: "person", id: person.id });
            }}
          >
            <Flag size={19} /> report
          </button>
        </LowSheet>
      ) : null}
      {reporting ? <ReportSheet kind={reporting.kind} id={reporting.id} onClose={() => setReporting(null)} /> : null}
      {picture
        ? createPortal(
            <button type="button" className="chat-picture" onClick={() => setPicture("")} aria-label="Close photo">
              <img src={picture} alt="" />
            </button>,
            document.body,
          )
        : null}
    </div>
  );
}

/** Takes the text field's place while you talk. */
function VoiceBar({ onCancel, onDone }: { onCancel: (problem?: string) => void; onDone: (note: { file: File; seconds: number; peaks: string }) => void }) {
  const take = useRef<VoiceTake | null>(null);
  const cancel = useRef(onCancel);
  const [levels, setLevels] = useState<number[]>([]);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const full = levels.length >= VOICE_MOST * 10;

  useEffect(() => {
    cancel.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    let dead = false;
    let timer = 0;
    hushAll();
    startVoice()
      .then((started) => {
        if (dead) return started.cancel();
        take.current = started;
        setOn(true);
        timer = window.setInterval(() => setLevels((now) => (now.length >= VOICE_MOST * 10 ? now : [...now, started.level()])), 100);
      })
      .catch((reason) => !dead && cancel.current(reason instanceof Error ? reason.message : "Can't record."));
    return () => {
      dead = true;
      window.clearInterval(timer);
      take.current?.cancel();
    };
  }, []);

  async function send() {
    const now = take.current;
    if (!now || busy) return;
    setBusy(true);
    take.current = null;
    try {
      onDone(await finishVoice(await now.stop()));
    } catch (reason) {
      onCancel(reason instanceof Error ? reason.message : "Didn't catch that.");
    }
  }

  return (
    <div className="chat-form chat-voice">
      <button type="button" className="chat-icon" onClick={() => onCancel()} disabled={busy} aria-label="Throw it away">
        <Trash2 size={21} />
      </button>
      <span className="chat-voice-live">
        <b className={on && !busy && !full ? "on" : ""}>{busy ? "…" : full ? "that's the most" : on ? clock(levels.length / 10) : "allow the mic"}</b>
        <span aria-hidden>
          {levels.slice(-34).map((level, i) => (
            <i key={i} style={{ height: `${10 + level * 90}%` }} />
          ))}
        </span>
      </span>
      <button type="button" className="chat-send" onClick={() => void send()} disabled={!on || busy} aria-label="Send voice note">
        <ArrowUp size={21} strokeWidth={2.6} />
      </button>
    </div>
  );
}

/** "today 3:42 PM". The server doesn't know the reader's time zone, so it leaves the day out. */
function chatTime(at: string, here: boolean) {
  if (!here) return "\u00a0";
  const date = new Date(at);
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  const days = Math.ceil((midnight.getTime() - date.getTime()) / 86_400_000);
  if (days <= 0) return `today ${time}`;
  if (days === 1) return `yesterday ${time}`;
  if (days < 7) return `${date.toLocaleDateString("en-US", { weekday: "long" }).toLowerCase()} ${time}`;
  return `${date.toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase()}, ${time}`;
}

function fullTime(at: string) {
  return new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
