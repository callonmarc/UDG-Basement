"use client";

import { useEffect, useMemo, useState } from "react";
import { setQueue } from "@/lib/player";
import { ListingCard } from "./Marketplace";
import { BEAT_MOODS, type Listing, type Profile } from "@/lib/types";

export function BeatBoard({ items, me }: { items: Listing[]; me: Profile | null }) {
  const [price, setPrice] = useState<"all" | "free" | "lease">("all");
  const [mood, setMood] = useState("");
  const [keyName, setKeyName] = useState("");
  const [bpm, setBpm] = useState("");

  const keys = useMemo(
    () => [...new Set(items.map((item) => item.musicalKey).filter((value): value is string => Boolean(value)))],
    [items],
  );

  const shown = items.filter((item) => {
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
      <div className="beat-filters">
        <div className="seg" role="tablist" aria-label="Price">
          {(["all", "free", "lease"] as const).map((item) => (
            <button key={item} type="button" className={price === item ? "on on-yellow" : ""} onClick={() => setPrice(item)}>
              {item}
            </button>
          ))}
        </div>
        <select value={mood} onChange={(event) => setMood(event.target.value)} aria-label="Filter mood">
          <option value="">any mood</option>
          {BEAT_MOODS.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <select value={keyName} onChange={(event) => setKeyName(event.target.value)} aria-label="Filter key">
          <option value="">any key</option>
          {keys.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
        <input
          inputMode="numeric"
          value={bpm}
          onChange={(event) => setBpm(event.target.value.replace(/[^\d]/g, "").slice(0, 3))}
          placeholder="bpm"
          aria-label="Filter BPM"
        />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        {shown.map((item) => (
          <ListingCard key={item.id} item={item} me={me} />
        ))}
      </div>
      {shown.length === 0 ? <p className="muted mt-4 text-sm">no beats match those filters.</p> : null}
    </>
  );
}
