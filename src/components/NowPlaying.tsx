"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Pause, Play, Send, SkipBack, SkipForward, Video } from "lucide-react";
import { tapePause, tapePlay } from "@/lib/deck";
import { clock } from "@/lib/format";
import { buzz } from "@/lib/native";
import { hasNext, lastTrack, nextTrack, seekTrack, type NowPlaying as Now } from "@/lib/player";
import { Art, coverStyle, waveMask } from "./Cover";
import { LowSheet } from "./LowSheet";
import { SaveForLater } from "./SaveForLater";
import { SendTo } from "./SendTo";
import { ShareButton } from "./ShareButton";

/** The mini player, opened up to the whole screen. Pull it down to put it away. */
export function NowPlaying({ now, playing, meId, onClose }: { now: Now; playing: boolean; meId: string | null; onClose: () => void }) {
  const { track, audio } = now;
  const song = track.href.startsWith("/songs/");
  const page = song ? track.href : `${track.href}#listing-${track.id}`;
  const link = song ? track.href : `${track.href}?at=${track.id}`;
  const mine = meId === track.userId;
  const fill = useRef<HTMLElement>(null);
  const spent = useRef<HTMLSpanElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const hold = useRef<number | null>(null);
  const [held, setHeld] = useState(false);

  // Moves by itself, so a ticking clock doesn't redraw the whole screen.
  useEffect(() => {
    const show = () => {
      const at = hold.current ?? Math.min(track.length, Math.max(0, audio.currentTime - track.from));
      if (fill.current) fill.current.style.transform = `scaleX(${at / track.length})`;
      if (spent.current) spent.current.textContent = clock(at);
      bars.current?.setAttribute("aria-valuenow", String(Math.round(at)));
    };
    show();
    let raf = 0;
    const run = () => {
      show();
      raf = audio.paused && hold.current === null ? 0 : window.requestAnimationFrame(run);
    };
    const go = () => {
      raf ||= window.requestAnimationFrame(run);
    };
    go();
    const events = ["play", "seeking", "timeupdate"] as const;
    events.forEach((name) => audio.addEventListener(name, go));
    return () => {
      events.forEach((name) => audio.removeEventListener(name, go));
      window.cancelAnimationFrame(raf);
    };
  }, [audio, track, held]);

  function spot(event: React.PointerEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    return Math.min(0.995, Math.max(0, (event.clientX - box.left) / box.width)) * track.length;
  }
  function letGo(jump: boolean) {
    if (hold.current === null) return;
    if (jump) seekTrack(hold.current);
    hold.current = null;
    setHeld(false);
  }
  function nudge(event: React.KeyboardEvent) {
    const by = event.key === "ArrowRight" ? 5 : event.key === "ArrowLeft" ? -5 : 0;
    if (!by) return;
    event.preventDefault();
    seekTrack(audio.currentTime - track.from + by);
  }

  return (
    <LowSheet label="Now playing" className="big-player" onClose={onClose}>
      <div className="big-glow" style={coverStyle(track.seed)} aria-hidden>
        {track.cover ? <img src={track.cover} alt="" /> : null}
      </div>
      <div className="big-top">
        <button type="button" data-close aria-label="Put the player away">
          <ChevronDown size={26} />
        </button>
        <Link href={page} data-close aria-label={song ? "Open the song's page" : "Open it on the board"}>
          <ArrowUpRight size={23} />
        </Link>
      </div>
      <div className={`big-art ${playing ? "on" : ""}`}>
        <Art key={track.id} src={track.cover} seed={track.seed} eager />
      </div>
      <div className="big-words">
        <h2>{track.title}</h2>
        <p>{track.artist}</p>
      </div>
      <div
        ref={bars}
        className={`big-bars ${held ? "held" : ""}`}
        role="slider"
        tabIndex={0}
        aria-label="Where in the song"
        aria-valuemin={0}
        aria-valuemax={Math.round(track.length)}
        aria-valuenow={0}
        // Dragging along the bars isn't pulling the sheet down.
        onTouchStart={(event) => event.stopPropagation()}
        onKeyDown={nudge}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          hold.current = spot(event);
          setHeld(true);
          buzz();
        }}
        onPointerMove={(event) => {
          if (hold.current !== null) hold.current = spot(event);
        }}
        onPointerUp={() => letGo(true)}
        onPointerCancel={() => letGo(false)}
      >
        <span style={waveMask(track.seed)}>
          <i ref={fill} />
        </span>
      </div>
      <p className="big-times">
        <span ref={spent}>0:00</span>
        <span>{clock(track.length)}</span>
      </p>
      <div className="big-keys">
        <button type="button" aria-label="Back" onClick={lastTrack}>
          <SkipBack size={30} fill="currentColor" />
        </button>
        <button
          type="button"
          className="big-play"
          aria-label={playing ? "Pause song" : "Play song"}
          onClick={() => {
            buzz();
            if (!audio.paused) return tapePause(audio);
            tapePlay(audio);
            void audio.play().catch(() => undefined);
          }}
        >
          {playing ? <Pause size={34} fill="currentColor" /> : <Play size={34} fill="currentColor" />}
        </button>
        <button type="button" aria-label="Next song" disabled={!hasNext()} onClick={() => nextTrack(true)}>
          <SkipForward size={30} fill="currentColor" />
        </button>
      </div>
      <div className="big-acts">
        {mine && song ? (
          <Link href={`/studio?song=${track.id}`} className="big-film" data-close>
            <Video size={19} aria-hidden /> record a video
          </Link>
        ) : meId && !mine ? (
          <SaveForLater key={track.id} kind="listing" id={track.id} saved={track.saved} size={21} />
        ) : null}
        {meId ? (
          <SendTo item={{ listingId: track.id }} link={link} title={`${track.title} on UDG`} meId={meId}>
            <Send size={20} aria-hidden /> send
          </SendTo>
        ) : (
          <ShareButton path={link} title={`${track.title} on UDG`} label="share" />
        )}
      </div>
    </LowSheet>
  );
}
