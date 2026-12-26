"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AudioLines, Bookmark, CalendarDays, Clapperboard, Disc3, Drum, MessageSquareText, Mic, Plus } from "lucide-react";
import { listDrafts } from "@/lib/drafts";
import type { Viewer } from "@/lib/types";

const KINDS = [
  ["/shows?new=1", "show", "#0a84ff", CalendarDays],
  ["/features?new=1", "feature", "#bf5af2", Mic],
  ["/feedback?new=1", "song for feedback", "#64d2ff", AudioLines],
  ["/beats?new=1", "beat", "#32d74b", Drum],
  ["/?new=1", "talk", "#ff4d8d", MessageSquareText],
  ["/songs?new=1", "song", "#ff6b4a", Disc3],
  ["/studio", "clip", "#ff9f0a", Clapperboard],
] as const;

/** The round button in the corner. It opens into everything you can post. */
export function PostMenu({ viewer }: { viewer: Viewer }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState(0);
  const userId = viewer.profile?.id;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // These pages have their own thing to type in or press at the bottom.
  if (/^\/(messages|login|join|producers|forgot|reset|email|setup|admin|app)(\/|$)/.test(pathname)) return null;
  if (!userId || viewer.needsSetup) {
    return (
      <Link href={viewer.signedIn ? "/setup" : "/join"} className="post-fab post-menu" aria-label="Make a post">
        <Plus size={28} strokeWidth={2.4} />
      </Link>
    );
  }

  function toggle() {
    if (!open && userId) {
      listDrafts(userId)
        .then((list) => setDrafts(list.length))
        .catch(() => undefined);
    }
    setOpen(!open);
  }

  return (
    <>
      <div className={`post-shade ${open ? "on" : ""}`} onClick={() => setOpen(false)} aria-hidden />
      <div className={`post-menu ${open ? "on" : ""}`}>
        <div className="post-kinds" id="post-kinds" inert={!open}>
          {drafts > 0 ? (
            <Link href="/studio" className="post-kind" onClick={() => setOpen(false)}>
              <span>drafts ({drafts})</span>
              <i style={{ color: "#ffd60a" }}>
                <Bookmark size={19} />
              </i>
            </Link>
          ) : null}
          {KINDS.map(([href, label, color, Icon]) => (
            <Link key={label} href={href} className="post-kind" onClick={() => setOpen(false)}>
              <span>{label}</span>
              <i style={{ color }}>
                <Icon size={19} />
              </i>
            </Link>
          ))}
        </div>
        <button
          type="button"
          className="post-fab"
          onClick={toggle}
          aria-label={open ? "Close post menu" : "Make a post"}
          aria-expanded={open}
          aria-controls="post-kinds"
        >
          <Plus size={28} strokeWidth={2.4} />
        </button>
      </div>
    </>
  );
}
