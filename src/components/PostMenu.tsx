"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AudioLines, Bookmark, CalendarDays, Clapperboard, Disc3, Drum, MessageSquareText, Mic, Plus } from "lucide-react";
import { listDrafts } from "@/lib/drafts";
import { gooPath } from "@/lib/goo";
import { calm } from "@/lib/motion";
import { buzz } from "@/lib/native";
import { frames, rested, spring, swing, type Spring } from "@/lib/spring";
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

/** The round button's middle, up from the bottom of the menu, and how big it is. */
const FAB = 28;
const DROP = 22.4;
/** How far apart two drops can be and still hang together. */
const REACH = 11;

/** The round button in the corner. It melts into a drop for everything you can post. Tap one, or slide up to it and let go. */
export function PostMenu({ viewer }: { viewer: Viewer }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState(0);
  const userId = viewer.profile?.id;
  const spot = useRef<HTMLDivElement>(null);
  const goo = useRef<SVGPathElement>(null);
  const drops = useRef<Spring[]>([]);
  const finger = useRef<{ id: number; y: number; timer: number; sliding: boolean; over: number } | null>(null);
  const slid = useRef(false);

  // The drops come out of the button and pull apart, and run back into it.
  useEffect(() => {
    const path = goo.current;
    if (!path) return;
    const links = [...spot.current!.querySelectorAll<HTMLElement>(".post-kind")];
    const count = links.length;
    const last = links[count - 1].offsetTop;
    // Where each one ends up, up from the bottom of the menu. The first is the furthest.
    const far = links.map((link) => FAB + 39.2 + last - link.offsetTop + 22.4);
    while (drops.current.length < count) drops.current.unshift(spring(drops.current.length ? drops.current[0].x : 0));
    const all = drops.current;
    let time = 0;
    const draw = () => {
      const balls = links.map((_, i) => ({ x: FAB, y: -FAB - (far[i] - FAB) * all[i].x, r: DROP * Math.min(1, 0.55 + all[i].x * 0.5) }));
      const out = balls.filter((_, i) => all[i].x > 0.004);
      path.setAttribute("d", out.length ? gooPath([...out, { x: FAB, y: -FAB, r: FAB - 1 }], REACH) : "");
      links.forEach((link, i) => {
        link.style.transform = `translateY(${((1 - all[i].x) * (far[i] - FAB)).toFixed(1)}px)`;
        link.style.opacity = Math.min(1, Math.max(0, all[i].x * 1.7 - 0.7)).toFixed(3);
      });
    };
    if (calm()) {
      all.forEach((drop) => Object.assign(drop, spring(open ? 1 : 0)));
      draw();
      return;
    }
    const run = frames((seconds) => {
      time += seconds;
      let done = true;
      all.forEach((drop, i) => {
        // The one that goes the furthest leaves first.
        if (open && time < i * 0.022) return void (done = false);
        drop.to = open ? 1 : 0;
        swing(drop, open ? 210 : 420, open ? 21 : 40, seconds);
        if (!rested(drop)) done = false;
      });
      draw();
      return done;
    });
    run.go();
    return () => run.stop();
  }, [open, drafts]);

  useEffect(() => () => window.clearTimeout(finger.current?.timer), []);

  // Steps aside while you read down the page, and comes back as soon as you scroll up.
  useEffect(() => {
    if (open) return;
    let last = window.scrollY;
    let gone = spot.current?.classList.contains("away") ?? false;
    const look = () => {
      const now = Math.max(0, window.scrollY);
      if (Math.abs(now - last) < 12) return;
      const away = now > last && now > 120;
      last = now;
      if (away === gone) return;
      // The bounce at the bottom isn't somebody scrolling up.
      if (gone && now > document.documentElement.scrollHeight - window.innerHeight - 90) return;
      gone = away;
      spot.current?.classList.toggle("away", away);
    };
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, [open]);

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

  function light(index: number) {
    spot.current?.querySelectorAll(".post-kind").forEach((link, i) => link.classList.toggle("lit", i === index));
  }

  function slide() {
    const hand = finger.current;
    if (!hand || hand.sliding) return;
    window.clearTimeout(hand.timer);
    hand.sliding = true;
    slid.current = true;
    buzz("thud");
    if (!open) toggle();
  }

  function onDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    slid.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    finger.current = { id: event.pointerId, y: event.clientY, timer: event.pointerType === "mouse" ? 0 : window.setTimeout(slide, 260), sliding: false, over: -1 };
  }

  function onMove(event: React.PointerEvent) {
    const hand = finger.current;
    if (hand?.id !== event.pointerId) return;
    if (!hand.sliding) {
      if (hand.y - event.clientY < 10) return;
      slide();
    }
    // The nearest one. Nobody has to be exactly on it.
    const links = [...spot.current!.querySelectorAll<HTMLElement>(".post-kinds .post-kind")];
    const box = links[0].parentElement!.getBoundingClientRect();
    const y = event.clientY - box.top;
    const over = y > box.height + 6 || y < -40 ? -1 : links.reduce((best, link, i) => (Math.abs(link.offsetTop + 22 - y) < Math.abs(links[best].offsetTop + 22 - y) ? i : best), 0);
    if (over === hand.over) return;
    hand.over = over;
    light(over);
    if (over >= 0) buzz();
  }

  function onUp(event: React.PointerEvent) {
    const hand = finger.current;
    if (hand?.id !== event.pointerId) return;
    finger.current = null;
    window.clearTimeout(hand.timer);
    if (!hand.sliding) return;
    light(-1);
    // The tap that comes after isn't meant for the button.
    window.setTimeout(() => (slid.current = false), 80);
    const link = event.type === "pointerup" ? spot.current?.querySelectorAll<HTMLElement>(".post-kind")[hand.over] : undefined;
    if (link) link.click();
    // Held and let go without sliding leaves it open to tap. Sliding off the end closes it.
    else if (event.type !== "pointerup" || hand.y - event.clientY > 40) setOpen(false);
  }

  return (
    <>
      <div className={`post-shade ${open ? "on" : ""}`} onClick={() => setOpen(false)} aria-hidden />
      <div ref={spot} className={`post-menu ${open ? "on" : ""}`}>
        <svg className="post-goo" width="56" height="1" aria-hidden>
          <defs>
            <linearGradient id="goo" gradientUnits="userSpaceOnUse" x1="0" y1="-40" x2="0" y2="-96">
              <stop offset="0" stopColor="#ff4468" />
              <stop offset="1" stopColor="#26262a" />
            </linearGradient>
          </defs>
          <path ref={goo} fill="url(#goo)" />
        </svg>
        <div className="post-kinds" id="post-kinds">
          {drafts > 0 ? (
            <Link href="/studio" className="post-kind" onClick={() => setOpen(false)}>
              <span>drafts ({drafts})</span>
              <i style={{ ["--kind" as string]: "#ffd60a" }}>
                <Bookmark size={19} />
              </i>
            </Link>
          ) : null}
          {KINDS.map(([href, label, color, Icon]) => (
            <Link key={label} href={href} className="post-kind" onClick={() => setOpen(false)}>
              <span>{label}</span>
              <i style={{ ["--kind" as string]: color }}>
                <Icon size={19} />
              </i>
            </Link>
          ))}
        </div>
        <button
          type="button"
          className="post-fab"
          onClick={() => !slid.current && toggle()}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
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
