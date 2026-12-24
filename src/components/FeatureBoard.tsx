"use client";

import { useState } from "react";
import { ListingCard } from "./Marketplace";
import { FEATURE_SLOTS, type Listing, type Profile } from "@/lib/types";

const SIDES = [
  ["all", "all"],
  ["need", "looking for"],
  ["offer", "offering"],
] as const;

export function FeatureBoard({ items, me }: { items: Listing[]; me: Profile | null }) {
  const [side, setSide] = useState<(typeof SIDES)[number][0]>("all");
  const [slot, setSlot] = useState("");
  const slots = FEATURE_SLOTS.filter((name) => items.some((item) => item.genre === name));
  const shown = items.filter((item) => (side === "all" || item.project === side) && (!slot || item.genre === slot));

  return (
    <>
      <div className="board-top">
        <div className="seg" role="group" aria-label="Looking for or offering">
          {SIDES.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={side === id} className={side === id ? "on on-yellow" : ""} onClick={() => setSide(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {slots.length > 1 ? (
        <div className="chips" role="group" aria-label="What kind of feature">
          <button type="button" aria-pressed={!slot} className={slot ? "" : "on"} onClick={() => setSlot("")}>
            anything
          </button>
          {slots.map((name) => (
            <button key={name} type="button" aria-pressed={slot === name} className={slot === name ? "on" : ""} onClick={() => setSlot(slot === name ? "" : name)}>
              {name}
            </button>
          ))}
        </div>
      ) : null}
      <div className="track-list">
        {shown.map((item) => (
          <ListingCard key={item.id} item={item} me={me} />
        ))}
      </div>
      {shown.length === 0 ? <p className="muted mt-4 text-sm">nothing like that right now.</p> : null}
    </>
  );
}
