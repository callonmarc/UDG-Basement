"use client";

import { useEffect, useRef, useState } from "react";
import type { Post, Profile } from "@/lib/types";
import { PostCard } from "./Social";

const STEP = 10;
/** Remembered while the app is open, so going back lands on the same post. */
let reached = STEP;

/** Posts come in a few at a time as you scroll. Building them all at once made switching tabs slow. */
export function Feed({ posts, me }: { posts: Post[]; me: Profile | null }) {
  const [count, setCount] = useState(reached);
  const end = useRef<HTMLDivElement>(null);
  const more = count < posts.length;

  useEffect(() => {
    if (!more || !end.current) return;
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        reached = count + STEP;
        setCount(reached);
      },
      { rootMargin: "1500px 0px" },
    );
    watch.observe(end.current);
    return () => watch.disconnect();
  }, [more, count]);

  return (
    <>
      {posts.slice(0, count).map((post) => (
        <PostCard key={post.id} post={post} me={me} />
      ))}
      {more ? <div ref={end} style={{ height: 1 }} /> : null}
    </>
  );
}
