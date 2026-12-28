"use client";

import { useMemo, useState } from "react";
import { Growing } from "./Growing";
import { ListingCard } from "./Marketplace";
import { FEATURE_SLOTS, type Listing, type Profile } from "@/lib/types";

const SIDES = [
  ["all", "everyone"],
  ["need", "looking for"],
  ["offer", "offering"],
] as const;

export function FeatureBoard({ items: all, me, at }: { items: Listing[]; me: Profile | null; /** The one a link was for. It goes first. */ at?: string }) {
  const items = useMemo(() => [...all.filter((item) => item.id === at), ...all.filter((item) => item.id !== at)], [all, at]);
  const [side, setSide] = useState<(typeof SIDES)[number][0]>("all");
  const [slot, setSlot] = useState("");
  const slots = FEATURE_SLOTS.filter((name) => items.some((item) => item.genre === name));
  const shown = items.filter((item) => (side === "all" || item.project === side) && (!slot || item.genre === slot));

  return (
    <>
      <div className="board-line">
        <select value={side} onChange={(event) => setSide(event.target.value as typeof side)} aria-label="Looking for or offering" className={side === "all" ? "" : "on"}>
          {SIDES.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        {slots.length > 1 ? (
          <select value={slot} onChange={(event) => setSlot(event.target.value)} aria-label="What kind of feature" className={slot ? "on" : ""}>
            <option value="">anything</option>
            {slots.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        ) : null}
      </div>
      <div className="track-rows">
        <Growing name="features" items={shown}>
          {(item) => <ListingCard item={item} me={me} lead={item.id === at} />}
        </Growing>
      </div>
      {shown.length === 0 ? <p className="muted mt-4 text-sm">nothing like that right now.</p> : null}
    </>
  );
}
