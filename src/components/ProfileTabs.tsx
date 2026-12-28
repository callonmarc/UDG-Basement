"use client";

import Link from "next/link";
import { useState } from "react";
import { ClipTile } from "./ClipTile";
import { ListingCard } from "./Marketplace";
import { SongList, SongRow } from "./Songs";
import { PostCard } from "./Social";
import { isClip } from "@/lib/format";
import type { Listing, Post, Profile } from "@/lib/types";

const TABS = ["songs", "posts", "clips", "beats", "features"] as const;
type Tab = (typeof TABS)[number] | "saved";

const START: Record<Tab, { none: string; go: string; href: string }> = {
  songs: { none: "no songs yet", go: "drop one", href: "/songs?new" },
  posts: { none: "nothing posted yet", go: "say something", href: "/?new" },
  clips: { none: "no clips yet", go: "record one", href: "/studio" },
  beats: { none: "no beats up yet", go: "post a beat", href: "/beats?new" },
  saved: { none: "nothing saved. hit save on a beat or clip and it waits here", go: "find a beat", href: "/beats" },
  features: { none: "no features up yet", go: "post a feature", href: "/features?new" },
};

export function ProfileTabs({
  user,
  me,
  songs,
  posts,
  clips,
  beats,
  features,
  saved,
}: {
  user: Profile;
  me: Profile | null;
  songs: Listing[];
  posts: Post[];
  clips: Post[];
  beats: Listing[];
  features: Listing[];
  /** Only on your own page. */
  saved: { posts: Post[]; listings: Listing[] } | null;
}) {
  const lists = { songs, posts, clips, beats, features };
  const names: Tab[] = saved ? [...TABS, "saved"] : [...TABS];
  const count = (name: Tab) => (name === "saved" ? (saved ? saved.posts.length + saved.listings.length : 0) : lists[name].length);
  const [tab, setTab] = useState<Tab>(() => TABS.find((name) => lists[name].length) ?? (user.role === "Artist" ? "songs" : "posts"));
  const mine = me?.id === user.id;
  const start = START[tab];

  return (
    <>
      <div className="you-tabs" role="tablist" aria-label={`From ${user.displayName}`}>
        {names.map((name) => (
          <button key={name} type="button" role="tab" aria-selected={tab === name} className={tab === name ? "on" : ""} onClick={() => setTab(name)}>
            <span>{name}</span>
            {count(name) && name !== "saved" ? <small>{count(name)}</small> : null}
          </button>
        ))}
      </div>
      {count(tab) === 0 ? (
        <div className="you-empty">
          <p>{start.none}</p>
          {mine ? (
            <Link href={start.href} className="btn btn-yellow">
              {start.go}
            </Link>
          ) : null}
        </div>
      ) : tab === "saved" ? (
        <Saved posts={saved?.posts ?? []} listings={saved?.listings ?? []} me={me} />
      ) : tab === "songs" ? (
        <SongList items={songs} />
      ) : tab === "clips" ? (
        <div className="clip-grid">
          {clips.map((post) => (
            <ClipTile key={post.id} post={post} href={`/clips?by=${user.username}&at=${post.id}`} />
          ))}
        </div>
      ) : tab === "posts" ? (
        <div className="feed">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} me={me} />
          ))}
        </div>
      ) : (
        <div className="track-rows">
          {lists[tab].map((item) => (
            <ListingCard key={item.id} item={item} me={me} />
          ))}
        </div>
      )}
    </>
  );
}

function Saved({ posts, listings, me }: { posts: Post[]; listings: Listing[]; me: Profile | null }) {
  const clips = posts.filter(isClip);
  const talk = posts.filter((post) => !isClip(post));
  return (
    <div className="you-saved">
      {listings.length ? (
        <div className="track-rows">
          {listings.map((item) => (item.kind === "song" ? <SongRow key={item.id} item={item} /> : <ListingCard key={item.id} item={item} me={me} />))}
        </div>
      ) : null}
      {clips.length ? (
        <div className="clip-grid">
          {clips.map((post) => (
            <ClipTile key={post.id} post={post} href={`/clips?at=${post.id}`} by />
          ))}
        </div>
      ) : null}
      {talk.length ? (
        <div className="feed">
          {talk.map((post) => (
            <PostCard key={post.id} post={post} me={me} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
