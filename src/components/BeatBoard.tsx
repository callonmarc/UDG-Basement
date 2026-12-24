"use client";

import { useEffect, useMemo, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { setQueue } from "@/lib/player";
import { ListingCard } from "./Marketplace";
import { moodColor } from "./Cover";
import { BEAT_MOODS, type Listing, type Profile } from "@/lib/types";

const SORTS = [
  ["new", "newest"],
  ["cheap", "cheapest"],
  ["slow", "slow to fast"],
  ["fast", "fast to slow"],
] as const;

export function BeatBoard({ items, me }: { items: Listing[]; me: Profile | null }) {
  const [price, setPrice] = useState<"all" | "free" | "lease">("all");
  const [mood, setMood] = useState("");
  const [keyName, setKeyName] = useState("");
  const [bpm, setBpm] = useState("");
  const [sort, setSort] = useState<(typeof SORTS)[number][0]>("new");
  const [open, setOpen] = useState(false);

  const keys = useMemo(
    () => [...new Set(items.map((item) => item.musicalKey).filter((value): value is string => Boolean(value)))],
    [items],
  );
  const extras = [keyName, bpm, sort !== "new"].filter(Boolean).length;

  const shown = useMemo(() => {
    const left = items.filter((item) => {
      const free = item.priceCents === null;
      if (price === "free" && !free) return false;
      if (price === "lease" && free) return false;
      if (mood && item.mood !== mood) return false;
      if (keyName && item.musicalKey !== keyName) return false;
      if (bpm) {
        const target = Number(bpm);
        if (!item.bpm || Math.abs(item.bpm - target) > 8) return false;
      }
      return true;
    });
    if (sort === "cheap") return left.sort((a, b) => (a.priceCents ?? 0) - (b.priceCents ?? 0));
    // Beats without a bpm go last either way.
    if (sort === "slow") return left.sort((a, b) => (a.bpm ?? 999) - (b.bpm ?? 999));
    if (sort === "fast") return left.sort((a, b) => (b.bpm ?? 0) - (a.bpm ?? 0));
    return left;
  }, [items, price, mood, keyName, bpm, sort]);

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
        };
      }),
    );
  }, [shown]);

  return (
    <>
      <div className="board-top">
        <div className="seg" role="group" aria-label="Price">
          {(["all", "free", "lease"] as const).map((item) => (
            <button key={item} type="button" aria-pressed={price === item} className={price === item ? "on on-yellow" : ""} onClick={() => setPrice(item)}>
              {item}
            </button>
          ))}
        </div>
        <button type="button" className={`board-more ${open || extras ? "on" : ""}`} aria-expanded={open} onClick={() => setOpen(!open)}>
          <SlidersHorizontal size={16} />
          filters{extras ? ` · ${extras}` : ""}
        </button>
      </div>
      <div className="chips" role="group" aria-label="Mood">
        <button type="button" aria-pressed={!mood} className={mood ? "" : "on"} onClick={() => setMood("")}>
          any mood
        </button>
        {BEAT_MOODS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={mood === item}
            className={mood === item ? "on" : ""}
            style={{ ["--chip" as string]: moodColor(item) }}
            onClick={() => setMood(mood === item ? "" : item)}
          >
            <i aria-hidden />
            {item}
          </button>
        ))}
      </div>
      {open ? (
        <div className="board-filters">
          <label>
            key
            <select value={keyName} onChange={(event) => setKeyName(event.target.value)} aria-label="Filter key">
              <option value="">any</option>
              {keys.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            bpm
            <input
              inputMode="numeric"
              value={bpm}
              onChange={(event) => setBpm(event.target.value.replace(/[^\d]/g, "").slice(0, 3))}
              placeholder="any"
              aria-label="Filter BPM"
            />
          </label>
          <label>
            sort
            <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} aria-label="Sort beats">
              {SORTS.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      <div className="track-list">
        {shown.map((item) => (
          <ListingCard key={item.id} item={item} me={me} />
        ))}
      </div>
      {shown.length === 0 ? <p className="muted mt-4 text-sm">no beats match those filters.</p> : null}
    </>
  );
}
