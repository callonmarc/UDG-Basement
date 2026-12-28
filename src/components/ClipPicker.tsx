"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { clock } from "@/lib/format";
import { follow, scratch, tapePause, tapePlay, warm } from "@/lib/deck";
import { leavePage, startTrack, type Track } from "@/lib/player";
import { waveMask } from "./Cover";
import { ErrorNote } from "./ui";

export function useLocalClip() {
  const [src, setSrc] = useState("");
  function pick(file: File) {
    setSrc((prev) => {
      if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  }
  function clear() {
    setSrc((prev) => {
      if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return "";
    });
  }
  return { src, pick, clear };
}

export type ClipLength = 20 | 30;

function wave(seed: string, n = 56) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    out.push(0.2 + ((h >>> 0) % 1000) / 1000 * 0.8);
  }
  return out;
}

function clampStart(start: number, length: number, duration: number) {
  if (!duration) return 0;
  const max = Math.max(0, duration - Math.min(length, duration));
  return Math.min(Math.max(0, start), max);
}

function mediaSeconds(audio: HTMLAudioElement): number {
  const duration = audio.duration;
  if (Number.isFinite(duration) && duration > 0) return duration;
  if (audio.seekable.length > 0) {
    const end = audio.seekable.end(audio.seekable.length - 1);
    if (Number.isFinite(end) && end > 0) return end;
  }
  return 0;
}

function pauseOthers(current: HTMLMediaElement) {
  for (const media of document.querySelectorAll<HTMLMediaElement>("audio, video")) {
    if (media !== current && !media.paused && !media.muted) media.pause();
  }
}

function playFrom(audio: HTMLAudioElement, at: number) {
  if (audio.error) audio.load();
  if (audio.currentTime !== at) audio.currentTime = at;
  // Pause the rest right away: "play" events arrive late, so two quick taps could stop each other.
  pauseOthers(audio);
  void audio.play().catch(() => undefined);
}

export function ClipPicker({
  src,
  start,
  length,
  onStart,
  onLength,
}: {
  src: string;
  start: number;
  length: ClipLength;
  onStart: (n: number) => void;
  onLength: (n: ClipLength) => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const heights = wave(src);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const sync = () => {
      const seconds = mediaSeconds(audio);
      if (seconds) setDuration(seconds);
    };
    audio.addEventListener("loadedmetadata", sync);
    audio.addEventListener("durationchange", sync);
    audio.addEventListener("canplay", sync);
    audio.addEventListener("canplaythrough", sync);
    if (audio.readyState >= 1) sync();
    else audio.load();
    return () => {
      audio.removeEventListener("loadedmetadata", sync);
      audio.removeEventListener("durationchange", sync);
      audio.removeEventListener("canplay", sync);
      audio.removeEventListener("canplaythrough", sync);
    };
  }, [src]);

  useEffect(() => {
    if (!duration) return;
    const next = clampStart(start, length, duration);
    if (next !== start) onStart(next);
  }, [duration, length, start, onStart]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      const end = start + Math.min(length, duration || length);
      if (audio.currentTime < start) audio.currentTime = start;
      if (audio.currentTime >= end) {
        audio.pause();
        audio.currentTime = start;
        setPlaying(false);
      }
    };
    const stop = () => setPlaying(false);
    const go = () => setPlaying(true);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("ended", stop);
    audio.addEventListener("pause", stop);
    audio.addEventListener("play", go);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("ended", stop);
      audio.removeEventListener("pause", stop);
      audio.removeEventListener("play", go);
    };
  }, [start, length, duration]);

  function setFromClientX(clientX: number) {
    const track = trackRef.current;
    if (!track || !duration) return;
    const rect = track.getBoundingClientRect();
    const x = Math.min(Math.max(0, clientX - rect.left), rect.width);
    const window = Math.min(length, duration);
    const frac = duration <= window ? 0 : x / rect.width;
    onStart(clampStart(frac * duration - window / 2, length, duration));
  }

  function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    playFrom(audio, start);
  }

  const windowLen = duration ? Math.min(length, duration) : length;
  const left = duration ? (start / duration) * 100 : 0;
  const width = duration ? (windowLen / duration) * 100 : 100;
  const short = duration > 0 && duration < length;

  return (
    <div className="clip-picker">
      <audio ref={audioRef} src={src} preload="metadata" />
      <div className="clip-picker-top">
        <div className="seg clip-len" role="tablist" aria-label="Clip length">
          <button type="button" role="tab" aria-selected={length === 20} className={length === 20 ? "on on-yellow" : ""} onClick={() => onLength(20)}>
            <span>20s</span>
          </button>
          <button type="button" role="tab" aria-selected={length === 30} className={length === 30 ? "on on-yellow" : ""} onClick={() => onLength(30)}>
            <span>30s</span>
          </button>
        </div>
        <p className="muted text-xs">
          {duration ? `${clock(start)} – ${clock(start + windowLen)}` : "reading the file…"}
        </p>
      </div>
      <div
        ref={trackRef}
        className="clip-track"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setFromClientX(event.clientX);
        }}
        onPointerMove={(event) => {
          if (event.buttons) setFromClientX(event.clientX);
        }}
      >
        <div className="clip-wave" aria-hidden>
          {heights.map((h, i) => (
            <i key={i} style={{ height: `${h * 100}%` }} />
          ))}
        </div>
        <div className="clip-window" style={{ left: `${left}%`, width: `${Math.max(width, 4)}%` }} />
      </div>
      <div className="clip-picker-bottom">
        <button type="button" className="clip-play" onClick={togglePlay} aria-label={playing ? "Pause clip" : "Play clip"}>
          {playing ? "❚❚" : "▶"}
        </button>
        <p className="muted text-xs">
          {short ? "song is shorter than that — they'll hear all of it" : "drag the window · like a note"}
        </p>
      </div>
    </div>
  );
}

export type ClipSeek = { at: number };

function PlayButton({ playing, done, onPlay }: { playing: boolean; done: boolean; onPlay: () => void }) {
  return (
    <button
      type="button"
      className={`track-play ${playing ? "playing" : ""} ${done ? "done" : ""}`}
      onClick={onPlay}
      aria-label={playing ? "Pause clip" : "Play clip"}
    >
      {playing ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
    </button>
  );
}

export function ClipWindowPlayer({
  src,
  start,
  length,
  onPlay,
  onClock,
  seekTo,
  offset = 0,
  track,
  seed,
  marks = [],
  show = "played",
  end,
  art,
  onStop,
  children,
}: {
  /** Picks the shape of the bars. */
  seed: string;
  /** Seconds of the song that have a note on them. */
  marks?: number[];
  /** When the bars show: always, never, or once it has been played. */
  show?: "always" | "never" | "played";
  /** What stands at the far end of the row. */
  end?: React.ReactNode;
  /** A picture the play button sits on. */
  art?: React.ReactNode;
  /** The clip ran to its end, or was paused. */
  onStop?: (finished: boolean) => void;
  /** What stands next to the play button. */
  children?: React.ReactNode;
  src: string;
  start: number;
  length: number;
  onPlay?: () => void;
  onClock?: (seconds: number) => void;
  /** Pass a new object for every jump, so the same second can be asked for twice. */
  seekTo?: ClipSeek | null;
  /** Where in the song this file begins. A preview is cut from the middle, but its times should match the song. */
  offset?: number;
  /** Set this to let the mini player carry on when the card is off screen. */
  track?: Track | null;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [broken, setBroken] = useState(false);
  // A page full of songs that all load at once makes phones stutter, so a row waits for a finger.
  const [touched, setTouched] = useState(false);
  const wanted = Math.max(1, length);
  const clip = duration ? Math.min(wanted, duration) : wanted;
  const begin = Math.max(0, start - offset);
  const from = duration ? clampStart(begin, wanted, duration) : begin;
  const fromRef = useRef(from);
  const done = position >= clip - 0.25;
  const mask = useMemo(() => waveMask(seed), [seed]);
  const spots = [...new Set(marks)].filter((at) => at - offset >= from - 0.5 && at - offset <= from + clip);

  const trackRef = useRef<Track | null>(null);
  const partRef = useRef({ src, from, length: clip });
  // A finger on the bars. It becomes a scratch once it moves sideways.
  const hand = useRef<{ x: number; y: number; at: number; was: boolean; deck: ReturnType<typeof scratch> | null } | null>(null);
  const scratching = useRef(false);
  const scratched = useRef(0);
  const spotRef = useRef({ src, at: 0, playing: false });
  const stopRef = useRef(onStop);

  useEffect(() => {
    stopRef.current = onStop;
  }, [onStop]);

  // Switching to another version of the song carries on from the same second.
  useLayoutEffect(() => {
    const audio = audioRef.current;
    const before = spotRef.current;
    if (!audio || before.src === src) return;
    spotRef.current = { ...before, src };
    audio.currentTime = before.at;
    if (before.playing) void audio.play().catch(() => undefined);
  }, [src]);

  useEffect(() => {
    fromRef.current = from;
    partRef.current = { src, from, length: clip };
    trackRef.current = track ? { ...track, src, from, length: clip, seed } : null;
  }, [from, clip, src, track, seed]);

  // Runs right before the element leaves the page, in time to hand it over while it's still playing.
  useLayoutEffect(() => {
    const audio = audioRef.current;
    return () => {
      hand.current?.deck?.stop();
      if (audio) leavePage(audio);
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const ready = () => {
      const seconds = mediaSeconds(audio);
      if (seconds) setDuration(seconds);
      setBroken(false);
    };
    const fail = () => {
      setBroken(true);
      setPlaying(false);
    };
    const go = () => {
      setPlaying(!audio.paused);
      spotRef.current.playing = !audio.paused;
      if (audio.paused) return;
      follow(audio, partRef.current);
      if (trackRef.current) startTrack(trackRef.current, audio);
    };
    const stop = () => {
      // Late news from the version that was just swapped out.
      if (!audio.paused || scratching.current) return;
      setPlaying(false);
      spotRef.current.playing = false;
      stopRef.current?.(audio.ended);
    };
    const yieldTo = (event: Event) => {
      const other = event.target;
      if (other instanceof HTMLMediaElement && other !== audio && !other.paused && !other.muted) audio.pause();
    };
    audio.addEventListener("loadedmetadata", ready);
    audio.addEventListener("durationchange", ready);
    audio.addEventListener("error", fail);
    audio.addEventListener("play", go);
    audio.addEventListener("pause", stop);
    audio.addEventListener("ended", stop);
    document.addEventListener("play", yieldTo, true);
    // The file can load or fail before React attaches these listeners.
    if (audio.error) fail();
    else if (audio.readyState >= 1) ready();
    return () => {
      audio.removeEventListener("loadedmetadata", ready);
      audio.removeEventListener("durationchange", ready);
      audio.removeEventListener("error", fail);
      audio.removeEventListener("play", go);
      audio.removeEventListener("pause", stop);
      audio.removeEventListener("ended", stop);
      document.removeEventListener("play", yieldTo, true);
    };
  }, [src]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !seekTo) return;
    playFrom(audio, Math.max(fromRef.current, seekTo.at - offset));
  }, [seekTo, offset]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const end = from + clip;
    const showSpot = () => {
      if (scratching.current) return;
      if (!audio.seeking) spotRef.current.at = audio.currentTime;
      const atEnd = audio.ended || audio.currentTime >= end - 0.01;
      setPosition(atEnd ? clip : Math.max(0, audio.currentTime - from));
      onClock?.(audio.currentTime + offset);
    };
    const onTime = () => {
      if (scratching.current) return;
      if (audio.currentTime < from) audio.currentTime = from;
      if (audio.currentTime >= end && !audio.paused) {
        audio.pause();
        audio.currentTime = end;
        stopRef.current?.(true);
      }
      showSpot();
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("seeking", showSpot);
    audio.addEventListener("ended", showSpot);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("seeking", showSpot);
      audio.removeEventListener("ended", showSpot);
    };
  }, [from, clip, onClock, offset]);

  function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused && !audio.error) {
      tapePause(audio);
      return;
    }
    onPlay?.();
    const at = audio.currentTime;
    tapePlay(audio);
    playFrom(audio, audio.ended || at < from || at >= from + clip - 0.05 ? from : at);
  }

  function spotUnder(event: React.MouseEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return from + Math.min(0.97, Math.max(0, (event.clientX - box.left) / box.width)) * clip;
  }

  function touchBars(event: React.PointerEvent<HTMLElement>) {
    if (event.button !== 0 || !event.isPrimary || !duration) return;
    warm(partRef.current);
    hand.current = { x: event.clientX, y: event.clientY, at: spotUnder(event), was: false, deck: null };
  }

  function dragBars(event: React.PointerEvent<HTMLElement>) {
    const audio = audioRef.current;
    const held = hand.current;
    if (!audio || !held || !event.isPrimary) return;
    if (!held.deck) {
      const far = Math.abs(event.clientX - held.x);
      if (far < 7 || far < Math.abs(event.clientY - held.y)) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      held.was = !audio.paused;
      scratching.current = true;
      pauseOthers(audio);
      audio.pause();
      held.deck = scratch(partRef.current, held.at);
    }
    held.at = spotUnder(event);
    held.deck.move(held.at);
    setPosition(held.at - from);
  }

  function dropBars(event: React.PointerEvent<HTMLElement>) {
    const audio = audioRef.current;
    const held = hand.current;
    hand.current = null;
    if (!audio || !held?.deck) return;
    held.deck.stop();
    scratching.current = false;
    scratched.current = event.timeStamp;
    audio.currentTime = held.at;
    if (held.was) playFrom(audio, held.at);
  }

  function jump(event: React.MouseEvent<HTMLElement>) {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    // Letting go of a scratch counts as a click too.
    if (scratched.current && event.timeStamp - scratched.current < 80) return;
    const at = spotUnder(event);
    if (audio.paused) onPlay?.();
    playFrom(audio, at);
  }

  return (
    <>
      <audio ref={audioRef} src={src} preload={show === "always" || touched ? "metadata" : "none"} className="hidden" />
      <div className="track-top" onPointerDown={() => setTouched(true)}>
        {art ? (
          <span className="song-play">
            {art}
            <PlayButton playing={playing} done={done} onPlay={toggle} />
          </span>
        ) : (
          <PlayButton playing={playing} done={done} onPlay={toggle} />
        )}
        <div className="track-words">{children}</div>
        {end}
      </div>
      <div className="track-wave" hidden={show === "never" || (show === "played" && !playing && position === 0)}>
        <div className="track-bars" onClick={jump} onPointerDown={touchBars} onPointerMove={dragBars} onPointerUp={dropBars} onPointerCancel={dropBars}>
          <div className={`progress ${done ? "done" : ""} ${!playing && !done && position > 0 ? "sagging" : ""}`} style={mask}>
            <span style={{ width: `${(position / clip) * 100}%` }} />
          </div>
          <p className="muted">
            {clip > 60 ? `${clock(position)} / ${clock(clip)}` : `${clock(from + offset)} · ${position.toFixed(0)}s / ${clip.toFixed(0)}s`}
          </p>
          {spots.map((at) => (
            <i key={at} className="track-mark" style={{ left: `${Math.max(0, Math.min(1, (at - offset - from) / clip)) * 100}%` }} aria-hidden />
          ))}
        </div>
      </div>
      <ErrorNote>{broken ? "This clip won't load. Tap play to try again." : ""}</ErrorNote>
    </>
  );
}
