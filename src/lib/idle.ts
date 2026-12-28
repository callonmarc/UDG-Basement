"use client";

let moved = -1000;
let listening = false;

function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  const note = () => {
    moved = performance.now();
  };
  // Catches lists that scroll inside the page too.
  window.addEventListener("scroll", note, { capture: true, passive: true });
}

/** True while something is scrolling or a page is sliding in. Anything that's only for looks waits. */
export function moving() {
  listen();
  return performance.now() - moved < 140 || Boolean(document.documentElement.dataset.nav);
}

const KEEP = 24 * 60 * 60 * 1000;

/** True once a day for each thing, so a chore that fails doesn't run again on every visit. */
export function onceToday(key: string) {
  try {
    const store = JSON.parse(localStorage.getItem("udg-chores") ?? "{}") as Record<string, number>;
    const now = Date.now();
    if (now - (store[key] ?? 0) < KEEP) return false;
    const left = Object.fromEntries(Object.entries(store).filter(([, at]) => now - at < KEEP));
    localStorage.setItem("udg-chores", JSON.stringify({ ...left, [key]: now }));
    return true;
  } catch {
    return false;
  }
}
