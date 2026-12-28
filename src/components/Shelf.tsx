"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Pause, Play } from "lucide-react";
import { tapePause, tapePlay } from "@/lib/deck";
import { money } from "@/lib/format";
import { current, playTrack, tracksOf, useIsPlaying, type Track } from "@/lib/player";
import type { Listing } from "@/lib/types";
import { Art } from "./Cover";
import { Rail } from "./Rail";

/** Covers you swipe through sideways. They play right there, one after the other. */
export function Shelf({ title, href, items, children }: { title: string; href: string; items: Listing[]; /** What stands in front of the covers. */ children?: React.ReactNode }) {
  const tracks = useMemo(() => tracksOf(items), [items]);
  return (
    <Rail title={title} href={href}>
      {children}
      {tracks.map((track) => (
        <Tile key={track.id} track={track} list={tracks} item={items.find((item) => item.id === track.id)!} />
      ))}
    </Rail>
  );
}

function Tile({ track, list, item }: { track: Track; list: Track[]; item: Listing }) {
  const playing = useIsPlaying(track.id);
  const beat = item.kind === "beat";

  function press() {
    const now = current();
    if (now?.track.id !== track.id) return playTrack(track, list);
    if (!now.audio.paused) return tapePause(now.audio);
    tapePlay(now.audio);
    void now.audio.play().catch(() => undefined);
  }

  return (
    <article className={`shelf-tile ${playing ? "playing" : ""}`}>
      <button type="button" className="shelf-art" onClick={press} aria-label={`${playing ? "Pause" : "Play"} ${track.title}`}>
        <Art src={track.cover} seed={track.seed} />
        <i className="shelf-play" aria-hidden>
          {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
        </i>
      </button>
      <Link href={beat ? `/beats#listing-${track.id}` : track.href} className="shelf-name">
        <b>{track.title}</b>
        <span>
          {track.artist}
          {beat ? ` · ${item.priceCents === null ? "free" : money(item.priceCents)}` : ""}
        </span>
      </Link>
    </article>
  );
}
