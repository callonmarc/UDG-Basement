"use client";

import Link from "next/link";
import { useState } from "react";
import { ClipTile } from "./ClipTile";
import { ListingCard } from "./Marketplace";
import { PostCard } from "./Social";
import type { Listing, Post, Profile } from "@/lib/types";

const TABS = ["posts", "clips", "beats", "features"] as const;
type Tab = (typeof TABS)[number];

const START: Record<Tab, { none: string; go: string; href: string }> = {
  posts: { none: "nothing posted yet", go: "say something", href: "/?new" },
  clips: { none: "no clips yet", go: "record one", href: "/studio" },
  beats: { none: "no beats up yet", go: "post a beat", href: "/beats?new" },
  features: { none: "no features up yet", go: "post a feature", href: "/features?new" },
};

export function ProfileTabs({
  user,
  me,
  posts,
  clips,
  beats,
  features,
}: {
  user: Profile;
  me: Profile | null;
  posts: Post[];
  clips: Post[];
  beats: Listing[];
  features: Listing[];
}) {
  const lists = { posts, clips, beats, features };
  const [tab, setTab] = useState<Tab>(() => TABS.find((name) => lists[name].length) ?? "posts");
  const mine = me?.id === user.id;
  const start = START[tab];

  return (
    <>
      <div className="you-tabs" role="tablist" aria-label={`From ${user.displayName}`}>
        {TABS.map((name) => (
          <button key={name} type="button" role="tab" aria-selected={tab === name} className={tab === name ? "on" : ""} onClick={() => setTab(name)}>
            {name}
            {lists[name].length ? <small>{lists[name].length}</small> : null}
          </button>
        ))}
      </div>
      {lists[tab].length === 0 ? (
        <div className="you-empty">
          <p>{start.none}</p>
          {mine ? (
            <Link href={start.href} className="btn btn-yellow">
              {start.go}
            </Link>
          ) : null}
        </div>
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
