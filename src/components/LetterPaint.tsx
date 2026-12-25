"use client";

import { useEffect } from "react";
import { calm } from "@/lib/motion";

const PAINTS = 8;
const SKIP = "script, style, textarea, select, option, svg, [data-plain]";

function seedOf(text: string) {
  let seed = 2166136261;
  for (let i = 0; i < text.length; i += 1) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619);
  return seed >>> 0;
}

const JUMPS = 5;
const JUMP_MS = 65;
let settled = 0;

/** True while the letters of a page title are still jumping around. */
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
function paintable(node: Element, seen: Map<Element, boolean>) {
  const [r, g, b, a = 1] = channels(getComputedStyle(node).color);
  if (Math.min(r, g, b) < 235 || a < 0.9) return false;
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

    // Titles get new letters on every visit, after a quick shuffle.
    const titles = new Map<Text, { salt: number; jumps: number }>();
    let shuffle = 0;
    const jump = () => {
      shuffle = 0;
      for (const [node, title] of titles) {
        if (!node.isConnected) titles.delete(node);
        else if (title.jumps > 0) {
          title.jumps -= 1;
          title.salt = newSalt();
          wipe(node);
          dirty.add(node);
          shuffle ||= window.setTimeout(jump, JUMP_MS);
        }
      }
      if (dirty.size) sweep();
    };
    const saltOf = (node: Text, parent: Element) => {
      if (!parent.closest("main h1")) return 0;
      let title = titles.get(node);
      if (!title) {
        title = { salt: newSalt(), jumps: calm() ? 0 : JUMPS };
        titles.set(node, title);
        if (title.jumps) {
          settled = performance.now() + (JUMPS + 1) * JUMP_MS;
          shuffle ||= window.setTimeout(jump, JUMP_MS);
        }
      }
      return title.salt;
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
      const spots = parent && text.trim() && !parent.closest(SKIP) ? pick(text, saltOf(node, parent)) : [];
      const wanted = spots.length > 0 && parent !== null && paintable(parent, seen);
      const old = done.get(node);
      // Moving a node, which happens while a page streams in, empties the ranges inside it.
      const whole = old?.ranges.every(({ range }) => range.startContainer === node && !range.collapsed);
      if (old && wanted && whole && old.text === text) return;
      if (old) wipe(node);
      if (!wanted) return;
      const ranges = spots.map(({ at, size, paint }) => {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + size);
        paints[paint].add(range);
        return { range, paint };
      });
      done.set(node, { text, ranges });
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
  return null;
}
