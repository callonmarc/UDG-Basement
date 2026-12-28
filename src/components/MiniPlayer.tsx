"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Pause, Play, SkipForward, X } from "lucide-react";
import { follow, tapePause, tapePlay } from "@/lib/deck";
import { countHeard } from "@/lib/heard";
import { calm } from "@/lib/motion";
import { closePlayer, current, hasNext, lastTrack, nextTrack, setPlayerHost, useNowPlaying } from "@/lib/player";
import { Art, waveMask } from "./Cover";
import { NowPlaying } from "./NowPlaying";

/** The bars of the card shrink and drop into the player, so you see where the song went. */
function fly(from: Element, to: HTMLElement, seed: string) {
  const start = from.getBoundingClientRect();
  const end = to.getBoundingClientRect();
  if (!start.width || start.bottom < 0 || start.top > window.innerHeight) return;
  // The player is still sliding up. This is where it ends.
  const box = to.closest(".mini-player");
  const slide = box ? new DOMMatrix(getComputedStyle(box).transform).m42 : 0;
  const node = document.createElement("i");
  node.className = "wave-flight";
  node.setAttribute("aria-hidden", "true");
  const mask = waveMask(seed).maskImage as string;
  node.style.cssText = `left:${end.left}px;top:${end.top - slide}px;width:${end.width}px;height:${end.height}px`;
  node.style.maskImage = mask;
  node.style.webkitMaskImage = mask;
  document.body.append(node);
  const x = start.left - end.left;
  const y = start.top - (end.top - slide);
  const wide = start.width / end.width;
  const tall = start.height / end.height;
  to.style.opacity = "0";
  const run = node.animate(
    [
      { transform: `translate(${x}px, ${y}px) scale(${wide}, ${tall})` },
      { transform: `translate(${x * 0.55}px, ${y * 0.8}px) scale(${1 + (wide - 1) * 0.35}, ${1 + (tall - 1) * 0.5})`, offset: 0.55 },
      { transform: "none" },
    ],
    { duration: 400, easing: "cubic-bezier(.45,0,.3,1)" },
  );
  const land = () => {
    node.remove();
    to.style.opacity = "";
  };
  run.onfinish = land;
  run.oncancel = land;
}

/** What's playing, on every page. */
export function MiniPlayer({ meId }: { meId: string | null }) {
  const now = useNowPlaying();
  const film = ["/clips", "/studio"].includes(usePathname());
  const host = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLElement>(null);
  const wave = useRef<HTMLSpanElement>(null);
  const [playing, setPlaying] = useState(false);
  const audio = now?.audio;
  const track = now?.track;
  const adopted = Boolean(now?.adopted);
  const [big, setBig] = useState(false);
  const shrink = useCallback(() => setBig(false), []);
  if (big && !now) setBig(false);

  useEffect(() => {
    setPlayerHost(host.current);
    return () => setPlayerHost(null);
  }, []);

  // Clips have their own sound.
  useEffect(() => {
    if (film) closePlayer();
  }, [film, audio]);

  const id = track?.id;
  useLayoutEffect(() => {
    const bars = audio?.parentElement?.querySelector(".track-bars");
    if (!id || adopted || film || !bars || !wave.current) return;
    if (!calm()) fly(bars.querySelector(".progress") ?? bars, wave.current, id);
    // A song near the bottom opens its bars right where the player goes, so move it up out of the way.
    const box = bars.getBoundingClientRect();
    const player = wave.current.closest<HTMLElement>(".mini-player");
    const under = player ? box.bottom + 24 - (window.innerHeight - parseFloat(getComputedStyle(player).bottom) - player.offsetHeight) : 0;
    if (box.width && box.top < window.innerHeight && under > 0) window.scrollBy({ top: under, behavior: calm() ? "auto" : "smooth" });
    // Only when a song starts from a card, not when that card goes away.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audio, id]);

  // The next beat in line starts without a card.
  useEffect(() => {
    if (adopted && audio && track) follow(audio, track);
  }, [adopted, audio, track]);

  useEffect(() => {
    if (!audio || !track) return;
    const sync = () => setPlaying(!audio.paused);
    const paint = () => {
      if (!audio.paused && (track.href === "/beats" || track.href.startsWith("/songs/"))) countHeard(track.id);
      const heard = Math.min(1, Math.max(0, (audio.currentTime - track.from) / track.length));
      if (bar.current) bar.current.style.width = `${heard * 100}%`;
      if (!audio.paused && audio.currentTime >= track.from + track.length) over();
    };
    // A card stops at its own end. With the big player open, it goes on to the next one instead.
    const over = () => {
      if ((adopted || big) && current()?.audio === audio) nextTrack(big);
    };
    const yieldTo = (event: Event) => {
      const other = event.target;
      if (adopted && other instanceof HTMLMediaElement && other !== audio && !other.muted) closePlayer();
    };
    const stopped = () => {
      sync();
      if (!adopted && audio.currentTime >= track.from + track.length - 0.05) over();
    };
    sync();
    paint();
    audio.addEventListener("play", sync);
    audio.addEventListener("pause", stopped);
    audio.addEventListener("timeupdate", paint);
    audio.addEventListener("ended", over);
    audio.addEventListener("error", over);
    document.addEventListener("play", yieldTo, true);
    return () => {
      audio.removeEventListener("play", sync);
      audio.removeEventListener("pause", stopped);
      audio.removeEventListener("timeupdate", paint);
      audio.removeEventListener("ended", over);
      audio.removeEventListener("error", over);
      document.removeEventListener("play", yieldTo, true);
    };
  }, [audio, track, adopted, big]);

  // The lock screen shows the song, with buttons that work.
  useEffect(() => {
    const phone = typeof navigator !== "undefined" ? navigator.mediaSession : undefined;
    if (!phone || !audio || !track || film) return;
    const picture = new URL(track.cover || "/icon-512.png", window.location.origin).href;
    phone.metadata = new MediaMetadata({ title: track.title, artist: track.artist, album: "UDG", artwork: [{ src: picture, sizes: "512x512" }] });
    const buttons: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ["play", () => void audio.play().catch(() => undefined)],
      ["pause", () => audio.pause()],
      ["previoustrack", lastTrack],
      ["nexttrack", hasNext() ? () => nextTrack() : null],
    ];
    const press = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        phone.setActionHandler(action, handler);
      } catch {
        /* this phone doesn't have that button */
      }
    };
    buttons.forEach(([action, handler]) => press(action, handler));
    return () => {
      buttons.forEach(([action]) => press(action, null));
      phone.metadata = null;
    };
  }, [audio, track, film]);

  const shown = Boolean(track) && !film;
  return (
    <>
      <div ref={host} hidden />
      {shown && track && audio ? (
        <div className="mini-player" role="region" aria-label="Now playing">
          <button type="button" className="mini-name" aria-label={`Open the player: ${track.title} by ${track.artist}`} aria-haspopup="dialog" onClick={() => setBig(true)}>
            <Art key={track.id} src={track.cover} seed={track.seed} eager />
            <span>
              <b>{track.title}</b>
              <small>{track.artist}</small>
            </span>
          </button>
          <span ref={wave} className="mini-wave" style={waveMask(track.seed)} aria-hidden>
            <i ref={bar} />
          </span>
          <button
            type="button"
            className="mini-play"
            aria-label={playing ? "Pause" : "Play"}
            onClick={() => {
              if (!audio.paused) {
                tapePause(audio);
                return;
              }
              tapePlay(audio);
              void audio.play().catch(() => undefined);
            }}
          >
            {playing ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
          </button>
          {adopted && hasNext() ? (
            <button type="button" aria-label="Next" onClick={() => nextTrack()}>
              <SkipForward size={20} fill="currentColor" />
            </button>
          ) : null}
          <button type="button" className="mini-shut" aria-label="Close player" onClick={closePlayer}>
            <X size={19} />
          </button>
        </div>
      ) : null}
      {shown && big && now ? <NowPlaying now={now} playing={playing} meId={meId} onClose={shrink} /> : null}
    </>
  );
}
