"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { clock } from "@/lib/format";
import { hushAll } from "@/lib/voice";
import { waveMask } from "./Cover";

/** A voice note, song or beat inside a chat. `peaks` draws its real shape, otherwise the bars come from the seed. */
export function ChatSound({
  src,
  seed,
  peaks = "",
  start = 0,
  length = 0,
}: {
  src: string;
  seed: string;
  peaks?: string;
  start?: number;
  /** Seconds to play. 0 plays all of it. */
  length?: number;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [full, setFull] = useState(0);
  const [broken, setBroken] = useState(false);
  const total = full ? Math.min(length || full, Math.max(0.1, full - start)) : length;
  const mask = useMemo(() => (peaks ? undefined : waveMask(seed)), [peaks, seed]);
  const heard = total ? Math.min(1, at / total) : 0;

  useEffect(() => {
    const yieldTo = (event: Event) => {
      const other = event.target;
      if (other instanceof HTMLMediaElement && other !== ref.current && !other.muted) ref.current?.pause();
    };
    document.addEventListener("play", yieldTo, true);
    return () => document.removeEventListener("play", yieldTo, true);
  }, []);

  function play(from?: number) {
    const audio = ref.current;
    if (!audio) return;
    if (audio.error) audio.load();
    if (from !== undefined) audio.currentTime = start + from;
    else if (audio.ended || audio.currentTime < start || (total && audio.currentTime >= start + total - 0.05)) audio.currentTime = start;
    hushAll(audio);
    void audio.play().catch(() => undefined);
  }

  return (
    <div className="chat-sound">
      <audio
        ref={ref}
        src={src}
        preload="metadata"
        onLoadedMetadata={(event) => {
          const seconds = event.currentTarget.duration;
          if (Number.isFinite(seconds)) setFull(seconds);
          setBroken(false);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setAt(0);
        }}
        onError={() => setBroken(true)}
        onTimeUpdate={(event) => {
          const audio = event.currentTarget;
          if (length && audio.currentTime >= start + length) {
            audio.pause();
            setAt(0);
            return;
          }
          setAt(Math.max(0, audio.currentTime - start));
        }}
      />
      <button type="button" onClick={() => (playing ? ref.current?.pause() : play())} aria-label={playing ? "Pause" : "Play"}>
        {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
      </button>
      <span
        className="chat-bars"
        onClick={(event) => {
          if (!total) return;
          const box = event.currentTarget.getBoundingClientRect();
          play(Math.min(0.97, Math.max(0, (event.clientX - box.left) / box.width)) * total);
        }}
      >
        {peaks ? (
          [...peaks].map((peak, i) => (
            <i key={i} className={i / peaks.length < heard ? "on" : ""} style={{ height: `${14 + Number(peak) * 9.5}%` }} />
          ))
        ) : (
          <b style={mask}>
            <i style={{ width: `${heard * 100}%` }} />
          </b>
        )}
      </span>
      <small>{broken ? "won't load" : clock(playing || at ? at : total)}</small>
    </div>
  );
}
