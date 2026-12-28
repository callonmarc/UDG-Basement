"use client";

import type { Post, Profile } from "@/lib/types";
import { Growing } from "./Growing";
import { PostCard } from "./Social";

/** Posts between one row of other things and the next. */
const EVERY = 3;

/** Posts come first, with a row of something else every few. What there aren't enough posts for goes at the end. */
export function Feed({ posts, me, between = [] }: { posts: Post[]; me: Profile | null; between?: React.ReactNode[] }) {
  const fit = Math.min(between.length, Math.floor(posts.length / EVERY));
  const after = new Map(between.slice(0, fit).map((row, index) => [posts[(index + 1) * EVERY - 1].id, row]));
  return (
    <>
      <Growing name="feed" items={posts}>
        {(post) => (
          <>
            <PostCard post={post} me={me} />
            {after.has(post.id) ? <div className="feed-between">{after.get(post.id)}</div> : null}
          </>
        )}
      </Growing>
      {between.slice(fit).map((row, index) => (
        <div key={index} className="feed-between">
          {row}
        </div>
      ))}
    </>
  );
}
