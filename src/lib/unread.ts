"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NONE = { activity: 0, requests: 0, messages: 0 };
const CHANGED = "udg-unread";

/** Tell the corner icon that something was just read. */
export function unreadChanged() {
  window.dispatchEvent(new Event(CHANGED));
}

export function useUnread(on: boolean) {
  const pathname = usePathname();
  const [counts, setCounts] = useState(NONE);

  useEffect(() => {
    if (!on) return;
    let dead = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/unread");
        if (res.ok && !dead) setCounts(await res.json());
      } catch {
        /* offline: keep the last count */
      }
    };
    void check();
    const id = window.setInterval(check, 30_000);
    window.addEventListener(CHANGED, check);
    document.addEventListener("visibilitychange", check);
    return () => {
      dead = true;
      window.clearInterval(id);
      window.removeEventListener(CHANGED, check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [on, pathname]);

  return on ? counts : NONE;
}
