"use client";

import { useEffect, useRef } from "react";
import { uploadCover } from "@/lib/cover";
import { onceToday } from "@/lib/idle";

/** Clips posted before they had pictures get theirs made quietly, on their owner's own page. */
export function CoverBackfill({ clips }: { clips: { id: string; url: string; at: number }[] }) {
  const started = useRef(false);

  useEffect(() => {
    if (started.current || clips.length === 0) return;
    started.current = true;
    void (async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 2500));
      for (const clip of clips) {
        if (!onceToday(`cover-${clip.id}`)) continue;
        const coverUrl = await uploadCover(clip.url, clip.at);
        if (!coverUrl) continue;
        await fetch(`/api/posts/${clip.id}/cover`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ coverUrl }),
        }).catch(() => undefined);
      }
    })();
  }, [clips]);

  return null;
}
