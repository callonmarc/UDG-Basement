"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Heart } from "lucide-react";
import { youtubeId } from "@/lib/format";
import type { Post } from "@/lib/types";

/** A clip's first frame. It opens the full clip. The video only loads once the tile is almost on screen. */
export function ClipTile({ post, href, by = false }: { post: Post; href: string; by?: boolean }) {
  const box = useRef<HTMLAnchorElement>(null);
  const [near, setNear] = useState(false);
  const [bad, setBad] = useState(false);
  const url = post.clipUrl ?? "";
  const yt = youtubeId(url);

  useEffect(() => {
    if (near || !box.current) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "300px" });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [near]);

  return (
    <Link ref={box} href={href} className="clip-tile" aria-label={`Clip by ${post.author.displayName}: ${post.body}`}>
      {yt ? (
        <img src={`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`} alt="" loading="lazy" />
      ) : post.coverUrl ? (
        <img src={post.coverUrl} alt="" loading="lazy" />
      ) : near && !bad ? (
        // The time makes iPhones draw a frame instead of leaving it black.
        <video src={`${url}#t=${post.startSecond + 0.1}`} muted playsInline preload="metadata" tabIndex={-1} onError={() => setBad(true)} />
      ) : null}
      <span className="clip-tile-words">
        {by ? <b>{post.author.displayName}</b> : null}
        <small>
          <Heart size={12} fill="currentColor" aria-hidden /> {post.likeCount}
        </small>
      </span>
    </Link>
  );
}
