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
    <section className="surface mb-6 p-4">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Search the basement"
        className="w-full border border-[#30323a] bg-[#0c0d10] px-4 py-3 text-sm text-zinc-100 outline-none placeholder:text-zinc-600"
        placeholder="Search people, genres, features, beats…"
      />
      {shown && (
        <div className="mt-4 space-y-3 text-sm">
          {shown.people.map((person) => (
            <Link key={person.id} href={`/profile/${person.username}`} className="block text-zinc-200 hover:text-neon">
              {person.displayName}{" "}
              <span className="text-zinc-500">
                @{person.username} · {person.role}
              </span>
            </Link>
          ))}
          {shown.listings.map((listing) => (
            <Link
              key={listing.id}
              href={listing.kind === "beat" ? "/beats" : "/features"}
              className="block text-zinc-200 hover:text-neon"
            >
              {listing.title}{" "}
              <span className="text-zinc-500">
                {listing.kind} · {listing.genre}
              </span>
            </Link>
          ))}
          {shown.tracks.map((track) => (
            <Link key={track.id} href="/feedback" className="block text-zinc-200 hover:text-neon">
              {track.title} <span className="text-zinc-500">feedback</span>
            </Link>
          ))}
          {shown.people.length + shown.listings.length + shown.tracks.length === 0 && (
            <p className="text-zinc-500">Nothing with that name yet.</p>
          )}
        </div>
      )}
    </section>
  );
}
