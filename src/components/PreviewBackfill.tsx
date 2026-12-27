"use client";

import { useRouter } from "next/navigation";
import { readable } from "@/lib/media";
import { useEffect, useRef } from "react";
import { uploadPreview } from "@/lib/preview";
import type { MissingPreview } from "@/lib/types";

/** Paid beats posted before previews existed get theirs made quietly, by the seller's own browser. */
export function PreviewBackfill({ items }: { items: MissingPreview[] }) {
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (started.current || items.length === 0) return;
    started.current = true;
    void (async () => {
      let made = 0;
      for (const item of items) {
        try {
          const song = await fetch(readable(item.fileUrl));
          if (!song.ok) continue;
          const previewUrl = await uploadPreview(await song.blob(), item.previewStart, item.clipSeconds);
          const res = await fetch(`/api/listings/${item.id}/preview`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ previewUrl }),
          });
          if (res.ok) made += 1;
        } catch {
          /* tried again on the next visit */
        }
      }
      if (made) router.refresh();
    })();
  }, [items, router]);

  return null;
}
