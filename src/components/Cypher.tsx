"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { countHeard } from "@/lib/heard";
import type { Cypher, Listing, Profile } from "@/lib/types";
import { ClipTile } from "./ClipTile";
import { ClipWindowPlayer } from "./ClipPicker";
import { ErrorNote, NameLink } from "./ui";

export function CypherRoom({ cypher, me, left, beats }: { cypher: Cypher; me: Profile | null; left: string; beats: Listing[] | null }) {
  const { beat, entries, champ } = cypher;
  const mine = me && entries.some((post) => post.userId === me.id);
  const count = useCallback(() => countHeard(beat.id), [beat.id]);
  const src = beat.fileUrl || beat.previewUrl || "";
  return (
    <>
      <section className="cypher-beat">
        <p className="muted">this week&apos;s beat · {left}</p>
        <ClipWindowPlayer src={src} start={beat.previewStart} length={beat.clipSeconds} offset={beat.fileUrl ? 0 : beat.previewStart} seed={beat.id} show="always" onClock={count}>
          <h2>{beat.title}</h2>
          <p className="row-facts">
            <NameLink profile={beat.author} />
            {beat.bpm ? <span>{beat.bpm} bpm</span> : null}
            {beat.musicalKey ? <span>{beat.musicalKey}</span> : null}
          </p>
        </ClipWindowPlayer>
        <Link href={me ? `/studio?beat=${beat.id}` : "/join"} className="btn btn-yellow btn-wide">
          {mine ? "go again" : "hop on it"}
        </Link>
        {champ ? (
          <p className="cypher-champ">
            last week <NameLink profile={champ.profile} /> took it on {champ.beat}
          </p>
        ) : null}
      </section>
      {entries.length ? (
        <ol className="cypher-board">
          {entries.map((post, index) => (
            <li key={post.id}>
              <b>{index + 1}</b>
              <ClipTile post={post} href={`/clips?beat=${beat.id}&at=${post.id}`} by />
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted text-sm">nobody&apos;s on it yet. first one up sits at the top till somebody beats it.</p>
      )}
      {beats && entries.length === 0 ? <PickBeat beats={beats} now={beat.id} /> : null}
    </>
  );
}

/** Only the admin sees this. */
function PickBeat({ beats, now }: { beats: Listing[]; now: string }) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function change(listingId: string) {
    setError("");
    const res = await fetch("/api/cypher", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ listingId }),
    });
    if (res.ok) router.refresh();
    else setError((await res.json()).error ?? "Could not change it.");
  }

  return (
    <div className="mt-6">
      <label className="muted text-xs">
        admin: change this week&apos;s beat (until someone records)
        <select className="mt-1" value={now} onChange={(event) => void change(event.target.value)}>
          {beats.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title} · {item.author.displayName}
            </option>
          ))}
        </select>
      </label>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
