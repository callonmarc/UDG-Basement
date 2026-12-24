"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, SkipForward, X } from "lucide-react";
import { closePlayer, hasNext, nextTrack, setPlayerHost, useNowPlaying } from "@/lib/player";

/** Shows up when the beat that's playing is off screen or on another page. */
export function MiniPlayer() {
  const now = useNowPlaying();
  const film = ["/clips", "/studio"].includes(usePathname());
  const host = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(false);
  const [cardSeen, setCardSeen] = useState(true);
  const audio = now?.audio;
  const track = now?.track;
  const adopted = Boolean(now?.adopted);

  useEffect(() => {
    setPlayerHost(host.current);
    return () => setPlayerHost(null);
  }, []);

  // Clips have their own sound.
  useEffect(() => {
    if (film) closePlayer();
  }, [film, audio]);

  useEffect(() => {
    if (!audio || adopted) return;
    const card = audio.closest("article");
    if (!card) return;
    const watch = new IntersectionObserver(([entry]) => setCardSeen(entry.isIntersecting));
    watch.observe(card);
    return () => watch.disconnect();
  }, [audio, adopted]);

  useEffect(() => {
    if (!audio || !track) return;
    const sync = () => setPlaying(!audio.paused);
    const paint = () => {
      const heard = Math.min(1, Math.max(0, (audio.currentTime - track.from) / track.length));
      if (bar.current) bar.current.style.transform = `scaleX(${heard})`;
      if (adopted && !audio.paused && audio.currentTime >= track.from + track.length) nextTrack();
    };
    const ended = () => {
      if (adopted) nextTrack();
    };
    const yieldTo = (event: Event) => {
      const other = event.target;
      if (adopted && other instanceof HTMLMediaElement && other !== audio && !other.muted) closePlayer();
    };
    sync();
    paint();
    audio.addEventListener("play", sync);
    audio.addEventListener("pause", sync);
    audio.addEventListener("timeupdate", paint);
    audio.addEventListener("ended", ended);
    audio.addEventListener("error", ended);
    document.addEventListener("play", yieldTo, true);
    return () => {
      audio.removeEventListener("play", sync);
      audio.removeEventListener("pause", sync);
      audio.removeEventListener("timeupdate", paint);
      audio.removeEventListener("ended", ended);
      audio.removeEventListener("error", ended);
      document.removeEventListener("play", yieldTo, true);
    };
  }, [audio, track, adopted]);

  const shown = Boolean(track) && !film && (adopted || !cardSeen);
  return (
    <>
      <div ref={host} hidden />
      {shown && track && audio ? (
        <div className="mini-player" role="region" aria-label="Now playing">
          <button
            type="button"
            className="mini-play"
            aria-label={playing ? "Pause" : "Play"}
            onClick={() => (audio.paused ? void audio.play().catch(() => undefined) : audio.pause())}
          >
            {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
          </button>
          <Link href={track.href} className="mini-name">
            <b>{track.title}</b>
            <span>{track.artist}</span>
          </Link>
          {adopted && hasNext() ? (
            <button type="button" aria-label="Next beat" onClick={nextTrack}>
              <SkipForward size={19} />
            </button>
          ) : null}
          <button type="button" aria-label="Close player" onClick={closePlayer}>
            <X size={19} />
          </button>
          <i ref={bar} aria-hidden />
        </div>
      ) : null}
    </>
  );
}
