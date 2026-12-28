"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { leaving } from "@/lib/moves";
import { calm } from "@/lib/motion";
import { buzz } from "@/lib/native";

type Tab = readonly [href: string, label: string, color: string, Icon: LucideIcon];
/** How far a finger moves before it's sliding and not tapping. */
const SLOP = 7;

/** Where the drop of glass is, counted in tabs, and how it's moving. */
type Drop = { x: number; speed: number; lift: number; lifting: number; to: number; held: boolean };

const short = (label: string) => (label === "money maker" ? "market" : label);

/**
 * The tabs, with a drop of glass over the one you're on. Tap one, or put a finger down and slide: the drop follows
 * and makes what's under it bigger, and letting go opens that tab.
 */
export function GlassNav({ tabs, at, pathname, app, onGo }: { tabs: readonly Tab[]; at: number; pathname: string; app: boolean; onGo: (href: string) => void }) {
  const router = useRouter();
  const bar = useRef<HTMLDivElement>(null);
  const drop = useRef<Drop>({ x: Math.max(0, at), speed: 0, lift: 0, lifting: 0, to: Math.max(0, at), held: false });
  const raf = useRef(0);
  const finger = useRef<{ id: number; from: number; left: number; wide: number; sliding: boolean; over: number } | null>(null);
  const slid = useRef(false);
  const [over, setOver] = useState(-1);
  // Set once. From then on it's moved by hand, because React would jump it straight to the end.
  const [first] = useState(() => ({ "--x": Math.max(0, at) }) as React.CSSProperties);
  const lit = over < 0 ? at : over;

  function run() {
    if (raf.current) return;
    let last = performance.now();
    const step = (now: number) => {
      const it = drop.current;
      // Small even steps, so it moves the same on a slow phone.
      let left = Math.min(0.05, (now - last) / 1000);
      last = now;
      while (left > 0) {
        const dt = Math.min(left, 0.004);
        left -= dt;
        const [pull, drag] = it.held ? [900, 46] : [330, 25];
        it.speed += ((it.to - it.x) * pull - it.speed * drag) * dt;
        it.x += it.speed * dt;
        it.lifting += (((it.held ? 1 : 0) - it.lift) * 420 - it.lifting * 24) * dt;
        it.lift += it.lifting * dt;
      }
      const still = !it.held && Math.abs(it.to - it.x) < 0.002 && Math.abs(it.speed) < 0.02 && Math.abs(it.lift) < 0.004 && Math.abs(it.lifting) < 0.02;
      if (still) Object.assign(it, { x: it.to, speed: 0, lift: 0, lifting: 0 });
      draw(bar.current, it, tabs.length);
      raf.current = still ? 0 : window.requestAnimationFrame(step);
    };
    raf.current = window.requestAnimationFrame(step);
  }

  useLayoutEffect(() => {
    if (at < 0 || finger.current?.sliding) return;
    const it = drop.current;
    it.to = at;
    if (calm()) {
      Object.assign(it, { x: at, speed: 0, lift: 0, lifting: 0 });
      draw(bar.current, it, tabs.length);
    } else if (it.x !== at) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  useEffect(() => () => window.cancelAnimationFrame(raf.current), []);

  function tabUnder(x: number) {
    const hand = finger.current!;
    return Math.min(tabs.length - 1, Math.max(0, Math.floor(((x - hand.left) / hand.wide) * tabs.length)));
  }

  function onDown(event: React.PointerEvent) {
    if (!event.isPrimary || event.button !== 0 || !bar.current) return;
    const { left, width } = bar.current.firstElementChild!.getBoundingClientRect();
    slid.current = false;
    finger.current = { id: event.pointerId, from: event.clientX, left, wide: width, sliding: false, over: at };
    // A finger is down for about a tenth of a second before it counts as a tap. The page starts loading then.
    const [href] = tabs[tabUnder(event.clientX)];
    if (href !== pathname) router.prefetch(href, { kind: "full" } as Parameters<typeof router.prefetch>[1]);
  }

  function onMove(event: React.PointerEvent) {
    const hand = finger.current;
    if (!hand || hand.id !== event.pointerId) return;
    if (!hand.sliding) {
      if (Math.abs(event.clientX - hand.from) < SLOP) return;
      hand.sliding = true;
      slid.current = true;
      bar.current?.setPointerCapture(event.pointerId);
      drop.current.held = !calm();
      buzz();
    }
    const spot = ((event.clientX - hand.left) / hand.wide) * tabs.length - 0.5;
    const end = tabs.length - 1;
    // It gives a little past the ends, like it's stuck to the bar.
    drop.current.to = spot < 0 ? Math.max(-0.16, spot * 0.3) : spot > end ? end + Math.min(0.16, (spot - end) * 0.3) : spot;
    const now = tabUnder(event.clientX);
    if (now !== hand.over) {
      hand.over = now;
      setOver(now);
      buzz();
      const [href] = tabs[now];
      if (href !== pathname) router.prefetch(href, { kind: "full" } as Parameters<typeof router.prefetch>[1]);
    }
    if (calm()) {
      drop.current.x = drop.current.to = now;
      draw(bar.current, drop.current, tabs.length);
    } else run();
  }

  function onUp(event: React.PointerEvent) {
    const hand = finger.current;
    if (!hand || hand.id !== event.pointerId) return;
    finger.current = null;
    if (!hand.sliding) return;
    // Up and away from the bar means never mind.
    const { top } = bar.current!.getBoundingClientRect();
    const pick = event.type === "pointerup" && event.clientY > top - 70 ? hand.over : at;
    drop.current.held = false;
    drop.current.to = Math.max(0, pick);
    setOver(-1);
    if (calm()) {
      drop.current.x = drop.current.to;
      draw(bar.current, drop.current, tabs.length);
    } else run();
    if (pick !== at && pick >= 0) {
      slid.current = false;
      bar.current!.querySelectorAll<HTMLAnchorElement>(".nav-btn")[pick]?.click();
    }
    // The browser may still send a tap for the tab it started on. That one isn't meant.
    slid.current = true;
    window.setTimeout(() => (slid.current = false), 80);
  }

  return (
    <nav className="mobile-nav md:hidden" aria-label="Mobile navigation">
      <div
        ref={bar}
        className={`nav-bar glass ${at < 0 && over < 0 ? "none" : ""}`}
        style={first}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <div className="nav-track">
          <div className="nav-row">
            {tabs.map(([href, label, color, Icon], index) => (
              <Link
                key={label}
                href={href}
                draggable={false}
                // Each tab goes back to where it was left. In the app, swiping back doesn't go through the tabs.
                scroll={false}
                replace={app}
                aria-current={index === at ? "page" : undefined}
                className={`nav-btn ${index === lit ? "on" : ""}`}
                style={{ ["--nav" as string]: color }}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey) return;
                  if (slid.current) {
                    event.preventDefault();
                    return;
                  }
                  if (pathname !== href) {
                    leaving("tab", app);
                    onGo(href);
                    return;
                  }
                  onGo("");
                  // Tapping the tab you're on goes back to the top.
                  event.preventDefault();
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <Icon size={21} strokeWidth={1.9} />
                {/* The full name is too wide for a fifth of a phone. */}
                <span>{short(label)}</span>
              </Link>
            ))}
          </div>
          {/* The same tabs again, bigger, and only seen through the drop. */}
          <i className="nav-drop" style={{ ["--nav" as string]: tabs[Math.max(0, lit)][2] }} aria-hidden>
            <span className="nav-lens">
              {tabs.map(([, label, color, Icon]) => (
                <span key={label} style={{ ["--nav" as string]: color }}>
                  <Icon size={21} strokeWidth={2.3} />
                  <span>{short(label)}</span>
                </span>
              ))}
            </span>
          </i>
        </div>
      </div>
    </nav>
  );
}

function draw(bar: HTMLElement | null, { x, speed, lift }: Drop, count: number) {
  if (!bar) return;
  // Glass that's moving gets longer and thinner.
  const pull = Math.min(0.3, Math.abs(speed) * 0.022);
  bar.style.setProperty("--x", x.toFixed(4));
  bar.style.setProperty("--wide", (1 + pull + lift * 0.14).toFixed(4));
  bar.style.setProperty("--tall", (1 - pull * 0.45 + lift * 0.2).toFixed(4));
  bar.style.setProperty("--lift", lift.toFixed(3));
  const past = x < 0 ? x : Math.max(0, x - (count - 1));
  bar.style.setProperty("--lean", `${(past * 26).toFixed(2)}px`);
}
