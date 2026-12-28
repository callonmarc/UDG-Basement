"use client";

import { useRef, useState } from "react";
import { buzz } from "./native";
import { touch } from "./touched";

/** A like that shows on the tap itself. The server hears about it after, and it goes back if that didn't work. */
export function useLike(post: { id: string; liked: boolean; likeCount: number }) {
  const [now, setNow] = useState({ liked: post.liked, likes: post.likeCount });
  /** `sure` is what the server last said, `want` is what the last tap asked for. */
  const state = useRef({ sure: { liked: post.liked, likes: post.likeCount }, want: post.liked, busy: false });

  function show(liked: boolean) {
    const { sure } = state.current;
    const likes = Math.max(0, sure.likes + (liked === sure.liked ? 0 : liked ? 1 : -1));
    setNow({ liked, likes });
    touch(post.id, { liked, likeCount: likes });
  }

  async function toggle() {
    const mine = state.current;
    buzz();
    mine.want = !mine.want;
    show(mine.want);
    if (mine.busy) return;
    mine.busy = true;
    // The server flips it each time, so one goes out at a time and only while it's not what they want yet.
    for (let tries = 0; mine.want !== mine.sure.liked && tries < 20; tries += 1) {
      const data = await fetch(`/api/posts/${post.id}/like`, { method: "POST" })
        .then((res) => (res.ok ? (res.json() as Promise<{ liked: boolean }>) : null))
        .catch(() => null);
      if (!data) {
        mine.want = mine.sure.liked;
        show(mine.want);
        break;
      }
      // It was already that way, from another phone. The next one sets it right.
      if (data.liked === mine.sure.liked) continue;
      mine.sure = { liked: data.liked, likes: Math.max(0, mine.sure.likes + (data.liked ? 1 : -1)) };
    }
    mine.busy = false;
  }

  return { ...now, toggle, isLiked: () => state.current.want };
}
