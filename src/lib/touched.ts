import type { Comment } from "./types";

type Touch = { liked: boolean; likeCount: number; comments?: Comment[]; at: number };
const touched = new Map<string, Touch>();

/** Pages are kept for a moment so going back is instant. This keeps a like or comment you just left from vanishing. */
export function touch(id: string, change: Omit<Touch, "at">) {
  touched.set(id, { ...touched.get(id), ...change, at: Date.now() });
}

export function withTouch<T extends { id: string; liked: boolean; likeCount: number; comments: Comment[] }>(post: T): T {
  const mine = touched.get(post.id);
  if (!mine || Date.now() - mine.at > 40_000) return post;
  return { ...post, liked: mine.liked, likeCount: mine.likeCount, comments: mine.comments ?? post.comments };
}
