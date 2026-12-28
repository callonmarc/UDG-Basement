import type { Comment } from "./types";

type Touch = { liked: boolean; likeCount: number; comments?: Comment[]; at: number };
/** A little longer than pages are kept for. See staleTimes in next.config.mjs. */
const KEEP = 320_000;
const touched = new Map<string, Touch>();

/** Pages are kept for a moment so going back is instant. This keeps a like or comment you just left from vanishing. */
export function touch(id: string, change: Omit<Touch, "at">) {
  touched.set(id, { ...touched.get(id), ...change, at: Date.now() });
}

export function withTouch<T extends { id: string; liked: boolean; likeCount: number; comments: Comment[] }>(post: T): T {
  const mine = touched.get(post.id);
  if (!mine || Date.now() - mine.at > KEEP) return post;
  return { ...post, liked: mine.liked, likeCount: mine.likeCount, comments: mine.comments ?? post.comments };
}

/** Blocking somebody changes what every post shows. */
export function forgetTouched() {
  touched.clear();
}

const kept = new Map<string, { on: boolean; at: number }>();

export function touchSaved(id: string, on: boolean) {
  kept.set(id, { on, at: Date.now() });
}

export function savedNow(id: string, saved: boolean): boolean {
  const mine = kept.get(id);
  return mine && Date.now() - mine.at < KEEP ? mine.on : saved;
}
