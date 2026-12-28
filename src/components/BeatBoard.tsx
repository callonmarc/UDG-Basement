"use client";

import { useEffect, useMemo, useState } from "react";
import { setQueue } from "@/lib/player";
import { Growing } from "./Growing";
import { ListingCard } from "./Marketplace";
import { BEAT_MOODS, type Listing, type Profile } from "@/lib/types";
import { useInApp } from "./InApp";

const TEMPOS = [
  ["", "any speed"],
  ["0-99", "under 100"],
  ["100-129", "100 to 129"],
  ["130-149", "130 to 149"],
  ["150-999", "150 and up"],
] as const;

const SORTS = [
  ["new", "newest"],
  ["cheap", "cheapest"],
  ["slow", "slow to fast"],
  ["fast", "fast to slow"],
] as const;

export function BeatBoard({ items: all, me, at }: { items: Listing[]; me: Profile | null; /** The one a link was for. It goes first. */ at?: string }) {
  const app = useInApp();
  const items = useMemo(() => [...all.filter((item) => item.id === at), ...all.filter((item) => item.id !== at)], [all, at]);
  const [price, setPrice] = useState<"all" | "free" | "lease">("all");
  const [mood, setMood] = useState("");
  const [keyName, setKeyName] = useState("");
  const [speed, setSpeed] = useState("");
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>("new");

  const keys = useMemo(
    () => [...new Set(items.map((item) => item.musicalKey).filter((value): value is string => Boolean(value)))],
    [items],
  );

  const shown = useMemo(() => {
    const left = items.filter((item) => {
      const free = item.priceCents === null;
      if (price === "free" && !free) return false;
      if (price === "lease" && free) return false;
      if (mood && item.mood !== mood) return false;
      if (keyName && item.musicalKey !== keyName) return false;
      if (speed) {
        const [low, high] = speed.split("-").map(Number);
        if (!item.bpm || item.bpm < low || item.bpm > high) return false;
      }
      return true;
    });
    if (sort === "cheap") return left.sort((a, b) => (a.priceCents ?? 0) - (b.priceCents ?? 0));
    // Beats without a bpm go last either way.
    if (sort === "slow") return left.sort((a, b) => (a.bpm ?? 999) - (b.bpm ?? 999));
    if (sort === "fast") return left.sort((a, b) => (b.bpm ?? 0) - (a.bpm ?? 0));
    return left;
  }, [items, price, mood, keyName, speed, sort]);

  // What the mini player moves on to after you leave this page.
  useEffect(() => {
    setQueue(
      shown.flatMap((item) => {
        const src = item.fileUrl || item.previewUrl;
        if (!src) return [];
        return {
          id: item.id,
          src,
          title: item.title,
          artist: item.author.displayName,
          href: "/beats",
          from: item.fileUrl ? item.previewStart : 0,
          length: item.clipSeconds,
          seed: item.id,
        };
      }),
    );
  }, [shown]);

  return (
    <>
      <div className="board-line">
        {app ? null : (
        <select value={price} onChange={(event) => setPrice(event.target.value as typeof price)} aria-label="Price" className={price === "all" ? "" : "on"}>
          <option value="all">any price</option>
          <option value="free">free</option>
          <option value="lease">for sale</option>
        </select>
        )}
        <select value={mood} onChange={(event) => setMood(event.target.value)} aria-label="Mood" className={mood ? "on" : ""}>
          <option value="">any mood</option>
          {BEAT_MOODS.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select value={speed} onChange={(event) => setSpeed(event.target.value)} aria-label="Speed" className={speed ? "on" : ""}>
          {TEMPOS.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        {keys.length > 1 ? (
          <select value={keyName} onChange={(event) => setKeyName(event.target.value)} aria-label="Key" className={keyName ? "on" : ""}>
            <option value="">any key</option>
            {keys.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        ) : null}
        <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} aria-label="Sort beats" className={sort === "new" ? "" : "on"}>
          {SORTS.filter(([id]) => !app || id !== "cheap").map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="track-rows">
        <Growing name="beats" items={shown}>
          {(item) => <ListingCard item={item} me={me} lead={item.id === at} />}
        </Growing>
      </div>
      {shown.length === 0 ? <p className="muted mt-4 text-sm">no beats match those filters.</p> : null}
    </>
  );
}
