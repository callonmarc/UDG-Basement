"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { calm } from "./motion";
import { buzz } from "./native";

/** Pages you go into from somewhere else. They slide in from the side and have a back button. The tabs don't. */
const INSIDE = /^\/(profile|messages|inbox|discover|shows|stats|setup|contact|terms|privacy|admin|producers|app|login|join|forgot|reset|email|songs\/[^/]+)(\/|$)/;

export const isInside = (path: string, home: string) => path !== home && INSIDE.test(path);

/** Where back goes when there's nothing to go back to, like after opening a notification. */
export function parentOf(path: string) {
  if (path.startsWith("/messages/")) return "/inbox?tab=messages";
  if (path.startsWith("/songs/")) return "/songs";
  if (path.startsWith("/stats/")) return "/stats";
  if (path === "/stats") return "/beats";
  return "/";
}

/** The pages behind this one, oldest first, ending with this one. */
let trail: string[] = [];
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
/** True once there's a page to go back to. */
export const useDeep = () =>
  useSyncExternalStore(
    subscribe,
    () => trail.length > 1,
    () => false,
  );

/** How far down each page was when it was left. */
const spots = new Map<string, Spot>();
/** What the next page is: a tab that was open before, one step back, or somewhere new. */
let coming: "" | "tab" | "back" = "";
let swapped = false;
let landed: (() => void) | null = null;

export function leaving(kind: typeof coming, replaces = false) {
  remember();
  coming = kind;
  swapped = replaces;
}

type Spot = { top: number; id: string; gap: number };

/** What's at the top of the screen, and how far down it is. */
function whereNow(): Spot {
  const spot = { top: window.scrollY, id: "", gap: 0 };
  if (spot.top > 0) {
    for (const card of document.querySelectorAll<HTMLElement>("main :is([id^=post-], [id^=listing-])")) {
      const { bottom, top, height } = card.getBoundingClientRect();
      if (height && bottom > 80) return { ...spot, id: card.id, gap: top };
    }
  }
  return spot;
}

const remember = () => spots.set(window.location.pathname, whereNow());

/** Puts a page back where it was. Cards further up are only guessed at until they show, so it lines up the one that was on top. */
function settle({ top, id, gap }: Spot) {
  const end = performance.now() + 1200;
  let stopped = false;
  let still = 0;
  const stop = () => {
    stopped = true;
  };
  const go = () => {
    if (stopped) return;
    const card = id ? document.getElementById(id) : null;
    const off = card ? card.getBoundingClientRect().top - gap : top - window.scrollY;
    if (Math.abs(off) > 1) {
      still = 0;
      window.scrollBy(0, off);
    } else still += 1;
    if (still < 4 && performance.now() < end) window.requestAnimationFrame(go);
    else window.removeEventListener("touchstart", stop);
  };
  window.addEventListener("touchstart", stop, { once: true, passive: true });
  window.scrollTo(0, top);
  go();
}

const onPhone = () => window.matchMedia("(max-width: 767px)").matches;

/** Slides to another page. `go` starts loading it, and the slide starts once it's there. */
function slide(way: "in" | "out", to: string, go: () => void) {
  const page = document.documentElement;
  if (typeof document.startViewTransition !== "function" || calm() || page.dataset.nav) return go();
  page.dataset.nav = way;
  // A chat takes the whole screen. Everywhere else, the bars at the top and bottom hold still.
  if ([window.location.pathname, to].some((path) => path.startsWith("/messages/"))) page.dataset.cover = "";
  let late = false;
  const move = document.startViewTransition(async () => {
    const here = new Promise<void>((resolve) => {
      landed = resolve;
    });
    go();
    await Promise.race([
      here,
      new Promise<void>((resolve) => {
        window.setTimeout(() => {
          late = true;
          resolve();
        }, 280);
      }),
    ]);
    landed = null;
    // Still loading, so there's nothing to slide in. It shows up when it's ready.
    if (late) move.skipTransition();
  });
  move.ready.catch(() => undefined);
  void move.finished
    .catch(() => undefined)
    .finally(() => {
      delete page.dataset.nav;
      delete page.dataset.cover;
    });
}

/** Pages worth loading on the touch, before it counts as a tap. Not the ones that mark things as read. */
const AHEAD = /^\/($|clips$|feedback$|beats$|features$|songs|profile\/|discover$|shows$|stats)/;

/** Makes links move like an app: into a page, back out of it, and tabs that remember where you were. */
export function useMoves(home: string) {
  const router = useRouter();
  const pathname = usePathname();
  const latest = useRef(home);
  useEffect(() => {
    latest.current = home;
  }, [home]);

  useLayoutEffect(() => {
    if (trail.at(-1) !== pathname) {
      if (swapped) trail = [...trail.slice(0, -1), pathname];
      else if (coming === "back" && trail.at(-2) === pathname) trail = trail.slice(0, -1);
      else trail = [...trail.slice(-40), pathname];
      listeners.forEach((listener) => listener());
    }
    const spot = spots.get(pathname);
    if (coming === "tab" || (coming === "back" && spot)) settle(spot ?? { top: 0, id: "", gap: 0 });
    coming = "";
    swapped = false;
    landed?.();
  }, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const spot = event.target instanceof Element ? event.target : null;
      if (spot?.closest(".mobile-nav a, .post-fab, .post-kind, [role=tab], [role=switch], [data-back]")) buzz();
      const link = spot?.closest<HTMLAnchorElement>("a[href]");
      if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (link.target || link.hasAttribute("download") || link.origin !== window.location.origin || link.closest(".mobile-nav")) return;
      leaving("");
      const to = link.pathname;
      const from = window.location.pathname;
      const back = link.hasAttribute("data-back");
      // The studio asks about unsaved clips first.
      if (!onPhone() || from.startsWith("/studio") || to === from || (!back && !isInside(to, latest.current))) return;
      const href = link.pathname + link.search + link.hash;
      // The link sees this and leaves the move to us. Anything else it does on a tap still happens.
      event.preventDefault();
      if (!back) {
        slide("in", to, () => router.push(href));
      } else if (trail.length > 1) {
        leaving("back");
        slide("out", trail.at(-2)!, () => router.back());
      } else {
        leaving("", true);
        slide("out", to, () => router.replace(href));
      }
    };
    // Swiping back, or the browser's own back button.
    const onPop = () => {
      if (window.location.pathname !== trail.at(-1)) coming = "back";
    };
    let soon = 0;
    const onDown = (event: PointerEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.origin !== window.location.origin || link.target || link.hasAttribute("download")) return;
      if (link.closest(".mobile-nav") || link.pathname === window.location.pathname || !AHEAD.test(link.pathname)) return;
      const href = link.pathname + link.search;
      window.clearTimeout(soon);
      // A finger that starts to scroll cancels it.
      soon = window.setTimeout(() => router.prefetch(href, { kind: "full" } as Parameters<typeof router.prefetch>[1]), 40);
    };
    const onCancel = () => window.clearTimeout(soon);
    document.addEventListener("click", onClick, true);
    document.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    document.addEventListener("pointercancel", onCancel, true);
    window.addEventListener("popstate", onPop);
    return () => {
      window.clearTimeout(soon);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("pointercancel", onCancel, true);
      window.removeEventListener("popstate", onPop);
    };
  }, [router]);
}
