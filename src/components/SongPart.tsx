"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { clock } from "@/lib/format";
import { decodeSong } from "@/lib/record";

/** The yellow box, as a share of the strip's width. */
const BOX = 0.62;
const TALL = 64;
/** Bars are this many pixels apart. */
const GAP = 4;

/** How loud each slice of the song is, from 0 to 1. */
function shape(buffer: AudioBuffer, bars: number) {
  const data = buffer.getChannelData(0);
  const step = data.length / bars;
  const skip = Math.max(1, Math.floor(step / 60));
  const loud = Array.from({ length: bars }, (_, bar) => {
    let top = 0;
    const end = Math.min(data.length, Math.floor((bar + 1) * step));
    for (let i = Math.floor(bar * step); i < end; i += skip) top = Math.max(top, Math.abs(data[i]));
    return top;
  });
  const most = Math.max(0.01, ...loud);
  return loud.map((value) => value / most);
}

/**
 * Picks the part of the song. The song slides under a box that stays put, and the phone does the sliding itself,
 * so it's as smooth as scrolling a page. Nothing else hears about it until the finger lets go.
 */
export function SongPart({
  url,
  start,
  length,
  duration,
  audio,
  onStart,
}: {
  url: string;
  start: number;
  length: number;
  duration: number;
  audio: React.RefObject<HTMLAudioElement | null>;
  onStart: (start: number) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLElement>(null);
  const label = useRef<HTMLParagraphElement>(null);
  const settle = useRef(0);
  const moving = useRef(false);
  const held = useRef(false);
  const [wide, setWide] = useState(0);
  const [song, setSong] = useState<{ url: string; buffer: AudioBuffer } | null>(null);
  const buffer = song?.url === url ? song.buffer : null;
  const total = Math.max(length, duration || buffer?.duration || 0);
  const box = wide * BOX;
  const perSecond = box / length;
  const most = Math.max(0, total - length);
  const at = Math.min(start, most);
  const long = Math.round(total * perSecond);

  useEffect(() => {
    const node = strip.current;
    if (!node) return;
    const watch = new ResizeObserver(() => setWide(node.clientWidth));
    watch.observe(node);
    return () => {
      watch.disconnect();
      window.clearTimeout(settle.current);
    };
  }, []);

  useEffect(() => {
    let gone = false;
    void decodeSong(url).then((found) => {
      if (found && !gone) setSong({ url, buffer: found });
    });
    return () => {
      gone = true;
    };
  }, [url]);

  useEffect(() => {
    const canvas = bars.current;
    const ink = canvas?.getContext("2d");
    if (!canvas || !ink || !long) return;
    // Phones refuse pictures much wider than this.
    const sharp = Math.min(2, window.devicePixelRatio || 1, 8000 / long);
    canvas.width = Math.round(long * sharp);
    canvas.height = TALL * sharp;
    ink.scale(sharp, sharp);
    const count = Math.max(1, Math.floor(long / GAP));
    const loud = buffer ? shape(buffer, count) : null;
    ink.fillStyle = loud ? "#fff" : "#3a3a3a";
    for (let bar = 0; bar < count; bar += 1) {
      const tall = loud ? Math.max(3, loud[bar] ** 1.4 * (TALL - 10)) : 6;
      ink.fillRect(bar * GAP + 1, (TALL - tall) / 2, GAP - 1.5, tall);
    }
  }, [long, buffer]);

  // Lines the strip up when the part changes some other way, like picking another song.
  useLayoutEffect(() => {
    const node = strip.current;
    if (!node || !perSecond || moving.current) return;
    if (Math.abs(node.scrollLeft - at * perSecond) > 1) node.scrollLeft = at * perSecond;
  }, [at, perSecond, long]);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const node = head.current;
      const sound = audio.current;
      if (node && sound) {
        const heard = (sound.currentTime - at) / length;
        const shown = !moving.current && heard >= 0 && heard <= 1;
        node.style.opacity = shown ? "1" : "0";
        if (shown) node.style.transform = `translateX(${heard * box}px)`;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [audio, at, length, box]);

  const spot = () => Math.min(most, Math.max(0, Math.round(((strip.current?.scrollLeft ?? 0) / perSecond) * 20) / 20));

  function slide() {
    if (!perSecond) return;
    const now = spot();
    if (!moving.current) {
      // Lining the strip up from code scrolls it too.
      if (Math.abs(now - at) < 0.06) return;
      moving.current = true;
      audio.current?.pause();
    }
    if (label.current) label.current.textContent = `${clock(now)} – ${clock(now + length)}`;
    rest();
  }

  /** The song plays once the strip has stopped and the finger is off it. */
  function rest() {
    window.clearTimeout(settle.current);
    if (held.current || !moving.current) return;
    settle.current = window.setTimeout(() => {
      moving.current = false;
      const landed = spot();
      if (landed === start) void audio.current?.play().catch(() => undefined);
      else onStart(landed);
    }, 140);
  }

  return (
    <div className="song-part">
      <p ref={label} className="song-part-time">
        {`${clock(at)} – ${clock(at + length)}`}
      </p>
      <div className="song-part-strip">
        <div
          ref={strip}
          className="song-part-scroll"
          onScroll={slide}
          onTouchStart={() => {
            held.current = true;
            window.clearTimeout(settle.current);
          }}
          onTouchEnd={() => {
            held.current = false;
            rest();
          }}
          onTouchCancel={() => {
            held.current = false;
            rest();
          }}
        >
          <div style={{ width: long + (wide - box), paddingInline: (wide - box) / 2 }}>
            <canvas ref={bars} style={{ width: long, height: TALL }} />
          </div>
        </div>
        <div className="song-part-box" style={{ width: box }} aria-hidden>
          <i ref={head} />
        </div>
      </div>
      <p className="muted text-xs">{most > 0 ? "slide the song to pick your part" : "the whole song fits"}</p>
      <input
        type="range"
        className="sr-only"
        min={0}
        max={most}
        step={0.1}
        value={at}
        onChange={(event) => onStart(Number(event.target.value))}
        aria-label="Song start"
        aria-valuetext={`${clock(at)} to ${clock(at + length)}`}
      />
    </div>
  );
}
