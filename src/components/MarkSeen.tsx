"use client";

import { useEffect } from "react";
import { unreadChanged } from "@/lib/unread";

/** Marks a page read when it opens, and again whenever `stamp` says something new came in. */
export function MarkSeen({ path, method, stamp }: { path: string; method: "POST" | "PATCH"; stamp: string }) {
  useEffect(() => {
    void fetch(path, { method })
      .then(unreadChanged)
      .catch(() => undefined);
  }, [path, method, stamp]);
  return null;
}
