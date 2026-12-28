"use client";

import { useEffect } from "react";
import { nowKicks, onFollow } from "@/lib/deck";
import { moving } from "@/lib/idle";
import { calm } from "@/lib/motion";
import { settling } from "./LetterPaint";

const PAINTS = 8;

/** The colored letters and the plus button hit with the kick of whatever's playing, on every page. */
export function BeatPulse() {
  useEffect(() => {
    let raf = 0;
    let last = -1;
    let level = 0;
    let until = 0;
    // Swapping to a brighter paint costs a few repaints per kick instead of one per frame.
    const light = (next: number) => {
      if (next === level || typeof Highlight === "undefined" || !CSS.highlights) return;
      for (let i = 0; i < PAINTS; i += 1) {
        const paint = CSS.highlights.get(name(level, i));
        if (!paint) continue;
        CSS.highlights.delete(name(level, i));
        CSS.highlights.set(name(next, i), paint);
      }
      level = next;
    };
    const tick = () => {
      raf = 0;
      const now = nowKicks();
      if (!now || now.audio.paused || calm()) {
        light(0);
        last = -1;
        return;
      }
      raf = window.requestAnimationFrame(tick);
      const at = now.audio.currentTime;
      const time = performance.now();
      const kick = last >= 0 && at > last && at - last < 0.25 ? now.kicks.findLast((item) => item.at > last && item.at <= at) : undefined;
      last = at;
      if (kick && !settling() && !moving()) {
        light(2);
        until = time;
        const push = 1 + 0.05 + kick.hard * 0.06;
        document
          .querySelector(".post-fab")
          ?.animate([{ transform: "none" }, { transform: `scale(${push})`, offset: 0.2 }, { transform: "none" }], { duration: 260, easing: "ease-out" });
      } else if (level === 2 && time - until > 90) light(1);
      else if (level === 1 && time - until > 190) light(0);
    };
    const start = () => {
      if (!raf) raf = window.requestAnimationFrame(tick);
    };
    const off = onFollow(start);
    // Pausing ends the loop, so playing again has to start it.
    document.addEventListener("play", start, true);
    return () => {
      off();
      document.removeEventListener("play", start, true);
      window.cancelAnimationFrame(raf);
      light(0);
    };
  }, []);
  return null;
}

function name(level: number, paint: number) {
  return `${["letter", "warm", "hot"][level]}-${paint}`;
}
