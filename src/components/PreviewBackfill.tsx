"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { moving, onceToday } from "@/lib/idle";
import { readable } from "@/lib/media";
import { uploadPreview } from "@/lib/preview";
import type { MissingPreview } from "@/lib/types";

/**
 * Paid beats posted before previews existed get theirs made quietly, by the seller's own browser. It opens a whole
 * song, which is heavy on a phone, so it's one per visit, once the page has been still for a bit.
 */
export function PreviewBackfill({ items }: { items: MissingPreview[] }) {
  const router = useRouter();

  useEffect(() => {
    if (items.length === 0) return;
    const make = async (item: MissingPreview) => {
      try {
        const song = await fetch(readable(item.fileUrl));
        if (!song.ok) return;
        const previewUrl = await uploadPreview(await song.blob(), item.previewStart, item.clipSeconds);
        const res = await fetch(`/api/listings/${item.id}/preview`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ previewUrl }),
        });
        if (res.ok) router.refresh();
      } catch {
        /* tried again tomorrow */
      }
    };
    const id = window.setInterval(() => {
      const playing = [...document.querySelectorAll<HTMLMediaElement>("audio, video")].some((media) => !media.paused);
      if (moving() || playing || document.visibilityState !== "visible") return;
      window.clearInterval(id);
      const item = items.find((one) => onceToday(`preview-${one.id}`));
      if (item) void make(item);
    }, 3000);
    return () => window.clearInterval(id);
  }, [items, router]);

  return null;
}
