"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AudioLines, X } from "lucide-react";
import { ClipPicker, type ClipLength } from "./ClipPicker";
import { ErrorNote } from "./ui";
import { readName } from "@/lib/beat-name";
import { uploadMedia } from "@/lib/client-upload";
import { clock } from "@/lib/format";
import { AUDIO_ACCEPT, LIMITS } from "@/lib/media";
import { stampWord } from "@/lib/paper";
import { loudSpot, uploadPreview } from "@/lib/preview";
import { BEAT_KEYS, BEAT_MOODS, type Profile } from "@/lib/types";
import { useInApp } from "./InApp";

const MOST = 20;

type Beat = {
  key: string;
  file: File;
  src: string;
  title: string;
  bpm: string;
  musicalKey: string;
  mood: string;
  price: string;
  start: number;
  length: ClipLength;
  /** They picked the part themselves, so leave it alone. */
  picked: boolean;
  url: string;
  state: "waiting" | "uploading" | "ready" | "failed" | "posting";
  error: string;
};

const digits = (value: string, most: number) => value.replace(/[^\d]/g, "").slice(0, most);

/** A whole folder of beats at once. They upload while you fill in the rest. */
export function BeatPack({ me, onBusy }: { me: Profile; onBusy: (busy: boolean) => void }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const live = useRef<Beat[]>([]);
  const busy = useRef(0);
  const listening = useRef<Promise<unknown>>(Promise.resolve());
  const [beats, setBeats] = useState<Beat[]>([]);
  const [open, setOpen] = useState("");
  const [note, setNote] = useState("");
  const [posting, setPosting] = useState(false);
  const [posted, setPosted] = useState(0);

  function put(next: Beat[]) {
    live.current = next;
    setBeats(next);
  }

  function change(key: string, to: Partial<Beat>) {
    put(live.current.map((beat) => (beat.key === key ? { ...beat, ...to } : beat)));
  }

  const waiting = beats.length > 0;
  useEffect(() => {
    onBusy(posting);
  }, [posting, onBusy]);

  // Closing the tab halfway would lose them.
  useEffect(() => {
    if (!waiting) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [waiting]);

  useEffect(
    () => () => {
      for (const beat of live.current) URL.revokeObjectURL(beat.src);
      live.current = [];
    },
    [],
  );

  /** Two at a time, so a phone on bad signal isn't pushing twenty. */
  async function work() {
    if (busy.current >= 2) return;
    const beat = live.current.find((item) => item.state === "waiting");
    if (!beat) return;
    busy.current += 1;
    change(beat.key, { state: "uploading", error: "" });
    // One at a time: a whole song takes a lot of memory once it's opened up.
    listening.current = listening.current
      .then(() => (live.current.some((item) => item.key === beat.key && !item.picked && !item.start) ? loudSpot(beat.file, beat.length) : 0))
      .then((start) => {
        if (start && !live.current.find((item) => item.key === beat.key)?.picked) change(beat.key, { start });
      })
      .catch(() => undefined);
    try {
      const url = await uploadMedia(beat.file, "audio");
      change(beat.key, { url, state: "ready" });
    } catch (error) {
      change(beat.key, { state: "failed", error: error instanceof Error ? error.message : "It didn't upload." });
    }
    busy.current -= 1;
    void work();
  }

  function add(files: FileList | null) {
    if (!files?.length) return;
    const said: string[] = [];
    const fresh: Beat[] = [];
    for (const file of files) {
      if (!file.type.startsWith("audio/") && !/\.(mp3|wav|m4a|aac|flac|ogg)$/i.test(file.name)) said.push(`${file.name} isn't a beat.`);
      else if (file.size > LIMITS.audio) said.push(`${file.name} is over ${Math.round(LIMITS.audio / 1024 / 1024)}mb.`);
      else if ([...live.current, ...fresh].some((beat) => beat.file.name === file.name && beat.file.size === file.size)) continue;
      else if (live.current.length + fresh.length >= MOST) {
        said.push(`${MOST} at a time. post these, then do the rest.`);
        break;
      } else {
        fresh.push({ key: crypto.randomUUID(), file, src: URL.createObjectURL(file), ...readName(file.name), mood: "", price: "", start: 0, length: 20, picked: false, url: "", state: "waiting", error: "" });
      }
    }
    setNote(said.join(" "));
    if (!fresh.length) return;
    setPosted(0);
    put([...live.current, ...fresh]);
    void work();
    void work();
  }

  function drop(beat: Beat) {
    URL.revokeObjectURL(beat.src);
    put(live.current.filter((item) => item.key !== beat.key));
  }

  async function post(event: React.FormEvent) {
    event.preventDefault();
    if (posting) return;
    setPosting(true);
    setOpen("");
    setNote("");
    let done = 0;
    // Backwards, so the first one in the list ends up on top.
    for (const beat of live.current.filter((item) => item.state === "ready").reverse()) {
      change(beat.key, { state: "posting", error: "" });
      try {
        const previewUrl = Number(beat.price) > 0 ? await uploadPreview(beat.file, beat.start, beat.length) : "";
        const res = await fetch("/api/listings", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ kind: "beat", title: beat.title, fileUrl: beat.url, previewUrl, price: beat.price, bpm: beat.bpm, musicalKey: beat.musicalKey, mood: beat.mood, previewStart: beat.start, clipSeconds: beat.length }),
        });
        if (!res.ok) throw new Error((await res.json()).error ?? "It didn't post.");
        done += 1;
        drop(beat);
      } catch (error) {
        change(beat.key, { state: "ready", error: error instanceof TypeError ? "No connection. Try again." : error instanceof Error ? error.message : "It didn't post." });
      }
    }
    setPosting(false);
    if (!done) return;
    setPosted((before) => before + done);
    stampWord("posted");
    router.refresh();
  }

  const uploading = beats.filter((beat) => beat.state === "waiting" || beat.state === "uploading").length;
  const ready = beats.filter((beat) => beat.state === "ready" || beat.state === "posting").length;
  const nameless = beats.some((beat) => beat.state === "ready" && !beat.title.trim());
  const app = useInApp();
  const selling = beats.some((beat) => Number(beat.price) > 0);
  const payable = Boolean(me.payoutHandle);

  return (
    <form onSubmit={post} className="pack">
      <button
        type="button"
        className={`dropzone ${waiting ? "has-file" : ""}`}
        disabled={posting}
        onClick={() => input.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          if (!posting) add(event.dataTransfer.files);
        }}
      >
        <AudioLines size={18} strokeWidth={1.8} className="dropzone-icon" />
        <span className="dropzone-copy">
          <span className="dropzone-kicker">{waiting ? "add more" : "pick your beats"}</span>
          <span className="muted text-sm">up to {MOST} at once · mp3 / wav / m4a</span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept={AUDIO_ACCEPT}
        className="hidden"
        aria-label="Pick your beats"
        onChange={(event) => {
          add(event.target.files);
          event.target.value = "";
        }}
      />
      <ErrorNote>{note}</ErrorNote>
      {posted ? (
        <div className="mt-3" role="status">
          <p className="text-sm font-semibold">
            {posted} {posted === 1 ? "beat is" : "beats are"} up.
          </p>
          <div className="row-acts">
            <Link href={`/profile/${me.username}`} className="row-link">
              <span>your page</span>
            </Link>
            <Link href="/stats" className="row-link">
              <span>your stats</span>
            </Link>
            {payable || app ? null : (
              <Link href="/setup" className="row-link">
                <span>set how you get paid</span>
              </Link>
            )}
          </div>
        </div>
      ) : null}
      {beats.length > 1 && !app ? (
        <label className="pack-all">
          <span>price for all of them</span>
          <span>
            $
            <input
              inputMode="numeric"
              placeholder="free"
              disabled={posting}
              aria-label="Price for all of them"
              onChange={(event) => {
                const price = digits(event.target.value, 5);
                event.target.value = price;
                put(live.current.map((beat) => ({ ...beat, price })));
              }}
            />
          </span>
        </label>
      ) : null}
      {beats.map((beat) => (
        <fieldset key={beat.key} className="pack-beat" disabled={posting}>
          <div className="pack-name">
            <input value={beat.title} maxLength={80} aria-label="Beat name" placeholder="beat name" onChange={(event) => change(beat.key, { title: event.target.value })} />
            <button type="button" onClick={() => drop(beat)} aria-label={`Take out ${beat.title || "this one"}`}>
              <X size={18} />
            </button>
          </div>
          <div className="pack-facts">
            <input inputMode="numeric" value={beat.bpm} placeholder="bpm" aria-label="BPM" onChange={(event) => change(beat.key, { bpm: digits(event.target.value, 3) })} />
            <select value={beat.musicalKey} aria-label="Key" onChange={(event) => change(beat.key, { musicalKey: event.target.value })}>
              <option value="">key</option>
              {BEAT_KEYS.map((key) => (
                <option key={key}>{key}</option>
              ))}
            </select>
            <select value={beat.mood} aria-label="Mood" onChange={(event) => change(beat.key, { mood: event.target.value })}>
              <option value="">mood</option>
              {BEAT_MOODS.map((mood) => (
                <option key={mood}>{mood}</option>
              ))}
            </select>
            {app ? null : <span className="pack-price">
              <i aria-hidden>$</i>
              <input inputMode="numeric" value={beat.price} placeholder="free" aria-label="Price in dollars" onChange={(event) => change(beat.key, { price: digits(event.target.value, 5) })} />
            </span>}
          </div>
          <p className="pack-state">
            <button type="button" onClick={() => setOpen(open === beat.key ? "" : beat.key)} aria-expanded={open === beat.key}>
              <span>plays from {clock(beat.start)}</span>
            </button>
            {beat.state === "failed" ? (
              <button type="button" style={{ color: "var(--red)" }} onClick={() => { change(beat.key, { state: "waiting" }); void work(); }}>
                <span>didn&apos;t upload. try again</span>
              </button>
            ) : (
              <span>{beat.state === "ready" ? "ready" : beat.state === "posting" ? "posting…" : beat.state === "uploading" ? "uploading…" : "up next"}</span>
            )}
          </p>
          {open === beat.key ? (
            <ClipPicker
              src={beat.src}
              start={beat.start}
              length={beat.length}
              onStart={(start) => change(beat.key, { start, picked: true })}
              onLength={(length) => change(beat.key, { length })}
            />
          ) : null}
          <ErrorNote>{beat.error}</ErrorNote>
        </fieldset>
      ))}
      {waiting ? (
        <>
          <p className="muted mt-3 text-xs">
            free ones can be downloaded by anybody with an account.
            {selling ? " the ones for sale stay locked until you mark them paid." : ""}
            {selling && !payable ? " you haven't set how you get paid, so buyers will have to ask you." : ""}
          </p>
          <button disabled={posting || uploading > 0 || !ready || nameless} className="btn btn-yellow btn-wide mt-3">
            {posting ? "posting…" : uploading ? `uploading, ${uploading} to go` : nameless ? "one still needs a name" : `post ${ready} ${ready === 1 ? "beat" : "beats"}`}
          </button>
        </>
      ) : null}
    </form>
  );
}
