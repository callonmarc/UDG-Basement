"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import type { Profile } from "@/lib/types";
import { Art } from "./Cover";
import { Avatar } from "./ui";

type Result = {
  people: Profile[];
  listings: { id: string; title: string; kind: string; genre: string; cover: string }[];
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
    <section className="find">
      <div className="find-box">
        <Search size={18} aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search"
          placeholder="people, songs, beats"
          autoCapitalize="off"
          enterKeyHint="search"
        />
      </div>
      {shown && (
        <div className="find-hits">
          {shown.people.map((person) => (
            <Link key={person.id} href={`/profile/${person.username}`} className="find-hit">
              <Avatar profile={person} size={42} />
              <span>
                <b>{person.displayName}</b>
                <small>
                  @{person.username} · {person.role}
                </small>
              </span>
            </Link>
          ))}
          {shown.listings.map((listing) => (
            <Link key={listing.id} href={listing.kind === "song" ? `/songs/${listing.id}` : `/${listing.kind === "beat" ? "beats" : "features"}#listing-${listing.id}`} className="find-hit">
              <i>
                <Art src={listing.cover} seed={listing.id} />
              </i>
              <span>
                <b>{listing.title}</b>
                <small>{[listing.kind, listing.genre].filter(Boolean).join(" · ")}</small>
              </span>
            </Link>
          ))}
          {shown.tracks.map((track) => (
            <Link key={track.id} href="/feedback" className="find-hit">
              <i>
                <Art seed={track.id} />
              </i>
              <span>
                <b>{track.title}</b>
                <small>up for feedback</small>
              </span>
            </Link>
          ))}
          {shown.people.length + shown.listings.length + shown.tracks.length === 0 && (
            <p className="muted py-3 text-sm">nothing matches</p>
          )}
        </div>
      )}
    </section>
  );
}
