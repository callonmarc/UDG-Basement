"use client";

import { useEffect, useRef, useState } from "react";
import { clock } from "@/lib/format";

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

  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    audio.currentTime = start;
    await audio.play().catch(() => undefined);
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
            20s
          </button>
          <button type="button" role="tab" aria-selected={length === 30} className={length === 30 ? "on on-yellow" : ""} onClick={() => onLength(30)}>
            30s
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

export function ClipWindowPlayer({
  src,
  start,
  length,
  onPlay,
  onClock,
  seekTo,
}: {
  src: string;
  start: number;
  length: number;
  onPlay?: () => void;
  onClock?: (seconds: number) => void;
  seekTo?: number | null;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [heard, setHeard] = useState(0);
  const maxHeard = useRef(0);
  const clip = Math.max(1, length);
  const done = heard >= clip - 0.25;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || seekTo == null) return;
    audio.currentTime = Math.max(start, seekTo);
    void audio.play().catch(() => undefined);
  }, [seekTo, start]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      if (audio.currentTime < start) audio.currentTime = start;
      const end = start + clip;
      if (audio.currentTime > end) {
        audio.pause();
        audio.currentTime = end;
      }
      const seconds = Math.min(clip, Math.max(0, audio.currentTime - start));
      if (seconds > maxHeard.current) maxHeard.current = seconds;
      setHeard(maxHeard.current);
      onClock?.(audio.currentTime);
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("seeking", onTime);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("seeking", onTime);
    };
  }, [start, clip, onClock]);

  async function play() {
    onPlay?.();
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = start;
    await audio.play().catch(() => undefined);
  }

  return (
    <div className="mt-4 flex items-center gap-3">
      <audio ref={audioRef} src={src} preload="metadata" className="hidden" />
      <button
        type="button"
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
          <span style={{ width: `${(heard / clip) * 100}%` }} />
        </div>
        <p className="muted mt-1 text-[11px]">
          {clock(start)} · {heard.toFixed(0)}s / {clip}s
        </p>
      </div>
    </div>
  );
}
