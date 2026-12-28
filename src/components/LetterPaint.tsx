"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { moving } from "@/lib/idle";
import { calm } from "@/lib/motion";

const PAINTS = 8;
const TABS = "nav, [role=tablist]";
const SKIP = "script, style, textarea, select, option, svg, [data-plain]";

function seedOf(text: string) {
  let seed = 2166136261;
  for (let i = 0; i < text.length; i += 1) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619);
  return seed >>> 0;
}

/** On a new page the colors jump between letters for about a second. The gaps get longer, so it slows to a stop. */
const JUMPS = [70, 70, 70, 75, 80, 90, 100, 115, 135, 160, 190];
const JUMP_MS = JUMPS.reduce((sum, gap) => sum + gap, 0);
/** Names and labels jump. Anything longer is for reading, so it holds still. */
const JUMP_LETTERS = 48;
/** Words that load this soon after the page opens still count as part of it. */
const JUMP_LATE = 1800;
let settled = 0;

/** True while the letters of a new page are still jumping around. */
export function settling() {
  return performance.now() < settled;
}

/** Which letters get a color. The same words always come out the same, unless `salt` says otherwise. */
function pick(text: string, salt = 0) {
  const letters = [...text.matchAll(/\p{L}/gu)].map((match) => ({ at: match.index, size: match[0].length }));
  if (letters.length < 2) return [];
  const every = letters.length > 120 ? 12 : 7;
  let seed = seedOf(text) ^ salt;
  const next = (below: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * below);
  };
  const spots: { at: number; size: number; paint: number }[] = [];
  let paint = next(PAINTS);
  for (let from = 0; from < letters.length; from += every) {
    const room = Math.min(every, letters.length - from);
    if (from > 0 && room < 3) break;
    paint = (paint + 1 + next(PAINTS - 1)) % PAINTS;
    spots.push({ ...letters[from + next(room)], paint });
  }
  return spots;
}

function newSalt() {
  return Math.floor(Math.random() * 4294967296);
}

function channels(color: string) {
  return (color.match(/[\d.]+/g) ?? []).map(Number);
}

/** Only white words on a dark background get painted, so buttons and gray text stay easy to read. */
function paintable(node: Element, seen: Map<Element, boolean>, gray = false) {
  const [r, g, b, a = 1] = channels(getComputedStyle(node).color);
  if (!gray && (Math.min(r, g, b) < 235 || a < 0.9)) return false;
  const path: Element[] = [];
  let dark = true;
  for (let at: Element | null = node; at; at = at.parentElement) {
    const known = seen.get(at);
    if (known !== undefined) {
      dark = known;
      break;
    }
    path.push(at);
    const [br = 0, bg = 0, bb = 0, ba = 1] = channels(getComputedStyle(at).backgroundColor);
    if (ba > 0.5) {
      dark = Math.max(br, bg, bb) < 80;
      break;
    }
  }
  path.forEach((item) => seen.set(item, dark));
  return dark;
}

/**
 * Colors random letters all over the app. It uses the browser's text highlights, so the page itself isn't
 * touched: words stay whole for screen readers, copying and search. The browser goes over every painted letter on
 * every frame, so only words near the screen are painted. Otherwise long feeds scroll badly.
 */
export function LetterPaint() {
  const pathname = usePathname();
  const arrive = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (typeof Highlight === "undefined" || !CSS.highlights) return;
    const paints = Array.from({ length: PAINTS }, () => new Highlight());
    paints.forEach((paint, i) => CSS.highlights.set(`letter-${i}`, paint));
    const done = new Map<Text, { text: string; ranges: { range: Range; paint: number }[] }>();
    const dirty = new Set<Node>([document.body]);
    const near = new Map<Element, boolean>();
    const sight = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!near.has(target) || near.get(target) === isIntersecting) continue;
          near.set(target, isIntersecting);
          if (isIntersecting) dirty.add(target);
          else target.childNodes.forEach((node) => node instanceof Text && wipe(node));
        }
        if (dirty.size) sweep();
      },
      { rootMargin: "250px 0px" },
    );
    let raf = 0;
    let late = 0;

    // Everything on a new page shuffles together. Titles keep the letters they land on, the rest go back to their own.
    const jumping = new Map<Text, { salt: number; from: number }>();
    const titles = new Map<Text, number>();
    let arrived = 0;
    let beat = 0;
    let shuffle = 0;
    let waited = 0;
    const isTitle = (parent: Element) => Boolean(parent.closest("main h1"));
    const jump = () => {
      shuffle = 0;
      // Repainting words that are moving is what makes a phone skip, so they hold still until it's over.
      if (moving() && waited < 2000) {
        waited += 60;
        settled = performance.now() + JUMP_MS;
        shuffle = window.setTimeout(jump, 60);
        return;
      }
      beat += 1;
      for (const [node, item] of jumping) {
        if (beat - item.from >= JUMPS.length || !node.isConnected) {
          jumping.delete(node);
          wipe(node);
          dirty.add(node);
          continue;
        }
        item.salt = newSalt();
        // It's already known that this one can be painted, and checking again takes longer than painting.
        if (done.has(node)) {
          wipe(node);
          paint(node, pick(node.data, item.salt));
        }
      }
      if (dirty.size) sweep();
      if (jumping.size) next();
    };
    const next = () => {
      const oldest = Math.min(...[...jumping.values()].map((item) => item.from));
      shuffle ||= window.setTimeout(jump, JUMPS[Math.min(JUMPS.length - 1, Math.max(0, beat - oldest))]);
    };
    /** It's new here, and so is the page. */
    const joins = (node: Text) =>
      !done.has(node) && !shown.has(node) && !calm() && node.data.trim().length <= JUMP_LETTERS && performance.now() - arrived < JUMP_LATE;
    const saltOf = (node: Text, parent: Element) => {
      const now = jumping.get(node);
      if (now) return now.salt;
      if (joins(node)) {
        const item = { salt: newSalt(), from: beat };
        jumping.set(node, item);
        shown.add(node);
        settled = performance.now() + JUMP_MS;
        next();
        return item.salt;
      }
      shown.add(node);
      if (!isTitle(parent)) return 0;
      if (!titles.has(node)) titles.set(node, newSalt());
      return titles.get(node)!;
    };
    let shown = new WeakSet<Text>();
    arrive.current = () => {
      arrived = performance.now();
      waited = 0;
      shown = new WeakSet();
      for (const node of titles.keys()) if (!node.isConnected) titles.delete(node);
      // What stays from page to page, like the names of the tabs, shuffles too.
      for (const node of [...done.keys()]) {
        wipe(node);
        dirty.add(node);
      }
      document.querySelectorAll(TABS).forEach((tabs) => dirty.add(tabs));
      sweep();
    };

    const wipe = (node: Text) => {
      done.get(node)?.ranges.forEach(({ range, paint }) => paints[paint].delete(range));
      done.delete(node);
    };
    const paintNode = (node: Text, seen: Map<Element, boolean>) => {
      const parent = node.parentElement;
      const text = node.data;
      if (parent && !near.has(parent) && /\p{L}/u.test(text) && !parent.closest(SKIP)) {
        near.set(parent, false);
        sight.observe(parent);
      }
      if (!parent || !near.get(parent)) {
        if (done.has(node)) wipe(node);
        return;
      }
      // The names of the tabs you're not on are gray. They only get colors while the page is new.
      const gray = (jumping.has(node) || joins(node)) && Boolean(parent.closest(TABS));
      const wanted = text.trim() !== "" && !parent.closest(SKIP) && paintable(parent, seen, gray);
      const spots = wanted ? pick(text, saltOf(node, parent)) : [];
      const old = done.get(node);
      // Moving a node, which happens while a page streams in, empties the ranges inside it.
      const whole = old?.ranges.every(({ range }) => range.startContainer === node && !range.collapsed);
      if (old && wanted && whole && old.text === text) return;
      if (old) wipe(node);
      paint(node, spots);
    };
    const paint = (node: Text, spots: ReturnType<typeof pick>) => {
      if (!spots.length) return;
      const ranges = spots.map(({ at, size, paint }) => {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + size);
        paints[paint].add(range);
        return { range, paint };
      });
      done.set(node, { text: node.data, ranges });
    };
    const sweep = () => {
      const seen = new Map<Element, boolean>();
      for (const node of done.keys()) if (!node.isConnected) wipe(node);
      for (const element of near.keys()) {
        if (element.isConnected) continue;
        near.delete(element);
        sight.unobserve(element);
      }
      const roots = [...dirty].filter((node) => node.isConnected);
      dirty.clear();
      for (const root of roots) {
        if (root instanceof Text) {
          paintNode(root, seen);
          continue;
        }
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) paintNode(walk.currentNode as Text, seen);
      }
    };
    const soon = () => {
      if (!raf) {
        raf = window.requestAnimationFrame(() => {
          raf = 0;
          const again = [...dirty];
          sweep();
          // Tabs and buttons fade between colors, so look once more when that's over.
          window.clearTimeout(late);
          again.forEach((node) => fading.add(node));
          late = window.setTimeout(() => {
            fading.forEach((node) => dirty.add(node));
            fading.clear();
            sweep();
          }, 350);
        });
      }
    };
    const fading = new Set<Node>();
    const watch = new MutationObserver((list) => {
      let found = false;
      for (const change of list) {
        if (change.type === "childList") {
          change.addedNodes.forEach((node) => {
            dirty.add(node);
            found = true;
          });
          if (change.removedNodes.length) found = true;
          continue;
        }
        // Clocks tick many times a second and have no letters in them.
        if (change.type === "characterData" && !/\p{L}/u.test((change.target as Text).data) && !done.has(change.target as Text)) continue;
        dirty.add(change.target);
        found = true;
      }
      if (found) soon();
    });
    watch.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "aria-current"],
    });
    sweep();
    return () => {
      watch.disconnect();
      sight.disconnect();
      window.cancelAnimationFrame(raf);
      window.clearTimeout(late);
      window.clearTimeout(shuffle);
      paints.forEach((_, i) => CSS.highlights.delete(`letter-${i}`));
    };
  }, []);
  // Runs after the one above, so the first page counts too.
  useEffect(() => arrive.current(), [pathname]);
  return null;
}
