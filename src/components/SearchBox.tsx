"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Profile } from "@/lib/types";

type Result = {
  people: Profile[];
  listings: { id: string; title: string; kind: string; genre: string }[];
  tracks: { id: string; title: string }[];
};

export function SearchBox() {
  const [q, setQ] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const handle = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q.trim())}`)
        .then((res) => res.json())
        .then(setResult)
        .catch(() => undefined);
    }, 200);
    return () => clearTimeout(handle);
  }, [q]);
  const shown = q.trim().length < 2 ? null : result;

  return (
    <section className="card mb-5">
      <label>
        find someone
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search"
          placeholder="people, genres, listings"
        />
      </label>
      {shown && (
        <div className="mt-3 space-y-2 text-sm">
          {shown.people.map((person) => (
            <Link key={person.id} href={`/profile/${person.username}`} className="hit block">
              {person.displayName}{" "}
              <span className="muted">
                @{person.username} · {person.role}
              </span>
            </Link>
          ))}
          {shown.listings.map((listing) => (
            <Link key={listing.id} href={listing.kind === "song" ? `/songs/${listing.id}` : listing.kind === "beat" ? "/beats" : "/features"} className="hit block">
              {listing.title}{" "}
              <span className="muted">
                {[listing.kind, listing.genre].filter(Boolean).join(" · ")}
              </span>
            </Link>
          ))}
          {shown.tracks.map((track) => (
            <Link key={track.id} href="/feedback" className="hit block">
              {track.title} <span className="muted">feedback</span>
            </Link>
          ))}
          {shown.people.length + shown.listings.length + shown.tracks.length === 0 && (
            <p className="muted">nothing matches</p>
          )}
        </div>
      )}
    </section>
  );
}
