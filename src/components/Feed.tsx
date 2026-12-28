"use client";

import type { Post, Profile } from "@/lib/types";
import { Growing } from "./Growing";
import { PostCard } from "./Social";

export function Feed({ posts, me }: { posts: Post[]; me: Profile | null }) {
  return (
    <Growing name="feed" items={posts}>
      {(post) => <PostCard post={post} me={me} />}
    </Growing>
  );
}
