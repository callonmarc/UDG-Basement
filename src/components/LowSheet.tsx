"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { calm } from "@/lib/motion";
import { frames, rested, spring, swing } from "@/lib/spring";

/**
 * How a sheet is pulled right now. Below where it rests it slides, above that it stretches. `bump` is how far its
 * top edge sticks out under the finger.
 */
function shape(box: HTMLElement, down: number, bump: number, x: number) {
  const tall = box.offsetHeight;
  box.style.transform = down > 0.05 ? `translateY(${down.toFixed(1)}px)` : down < -0.05 ? `scale(${(1 + down / tall / 6).toFixed(4)}, ${(1 - down / tall).toFixed(4)})` : "";
  const edge = box.querySelector(":scope > .sheet-edge > path");
  if (!edge) return;
  const high = Math.min(26, Math.abs(bump));
  const wide = box.offsetWidth;
  // Stays off the round corners.
  const mid = Math.min(wide - 120, Math.max(120, x));
  edge.setAttribute("d", high < 0.4 ? "" : `M${mid - 96} 41C${mid - 48} 41 ${mid - 40} ${40 - high} ${mid} ${40 - high}S${mid + 48} 41 ${mid + 96} 41Z`);
}

/** Slides up from the bottom of a phone like jelly, sits in the middle of a computer. */
export function LowSheet({ label, className = "", onClose, children }: { label: string; className?: string; onClose: () => void; /** A list that scrolls needs data-scroll, and a button with data-close puts the sheet away. */ children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; x: number; at: number; down: number; speed: number; on: boolean } | null>(null);
  const jelly = useRef({ down: spring(), bump: spring(), x: 0, run: null as ReturnType<typeof frames> | null });
  useEffect(() => {
    const it = jelly.current;
    return () => it.run?.stop();
  }, []);

  /** Lets go of it, or keeps the edge moving while a finger has the rest. */
  function wobble() {
    const it = jelly.current;
    it.run ??= frames((seconds) => {
      const box = sheet.current;
      if (!box) return true;
      const held = Boolean(drag.current?.on);
      if (!held) swing(it.down, 300, 19, seconds);
      swing(it.bump, 420, held ? 30 : 15, seconds);
      const still = rested(it.bump, 0.2);
      const done = !held && rested(it.down, 0.2) && still;
      shape(box, it.down.x, it.bump.x, it.x);
      return done;
    });
    it.run.go();
  }

  /** Slides it off first. */
  function leave() {
    const box = sheet.current;
    if (!box || calm() || !window.matchMedia("(max-width: 767px)").matches) return onClose();
    Object.assign(jelly.current, { down: spring(), bump: spring() }).run?.stop();
    shape(box, 0, 0, 0);
    box.style.animation = "none";
    box.style.transition = "transform .22s cubic-bezier(.4, 0, 1, 1)";
    // It has to be somewhere before it can move.
    box.getBoundingClientRect();
    box.style.transform = "translateY(100%)";
    window.setTimeout(() => {
      onClose();
      // Some sheets stay up while they're busy.
      box.style.transform = "";
    }, 200);
  }

  function press(event: React.MouseEvent) {
    const button = (event.target as Element).closest("[data-close]");
    if (!button || !sheet.current?.contains(button)) return;
    if (button instanceof HTMLAnchorElement) onClose();
    else leave();
  }

  /** Follows a finger down. A flick, or a third of the way, closes it. */
  function start(event: React.TouchEvent) {
    event.stopPropagation();
    const spot = event.target as Element;
    // Another sheet on top of this one, or a list inside it, has its own use for the finger.
    if (event.touches.length > 1 || !sheet.current?.contains(spot) || spot.closest("textarea, input, [data-scroll]")) return;
    const { clientX: x, clientY: y } = event.touches[0];
    drag.current = { x, y, at: event.timeStamp, down: 0, speed: 0, on: false };
  }
  function move(event: React.TouchEvent) {
    event.stopPropagation();
    const now = drag.current;
    const box = sheet.current;
    if (!now || !box) return;
    const down = event.touches[0].clientY - now.y;
    if (!now.on) {
      if (Math.abs(down) < 8 && Math.abs(event.touches[0].clientX - now.x) < 8) return;
      if (Math.abs(down) < Math.abs(event.touches[0].clientX - now.x)) {
        drag.current = null;
        return;
      }
      now.on = true;
      // Picks it up where it is, even if it's still moving.
      now.y += Math.sign(down) * 8 - Math.max(0, jelly.current.down.x);
      jelly.current.down.speed = 0;
    }
    const pulled = event.touches[0].clientY - now.y;
    // Pulled up, it gives less and less. A sheet that fills the screen has nowhere to go.
    const roomy = !calm() && box.offsetHeight < window.innerHeight - 60;
    const next = pulled > 0 ? pulled : roomy ? -46 * (1 - Math.exp(pulled / 150)) : 0;
    now.speed = now.speed * 0.4 + ((next - now.down) / Math.max(1, event.timeStamp - now.at)) * 0.6;
    now.at = event.timeStamp;
    now.down = next;
    box.style.animation = "none";
    box.style.transition = "none";
    const it = jelly.current;
    it.x = event.touches[0].clientX - box.offsetLeft;
    it.down.x = next;
    if (calm()) return shape(box, next, 0, 0);
    // Pulled up it bulges at the finger, and a quick pull down leaves the edge behind.
    it.bump.to = next < 0 ? -next * 0.6 : Math.min(14, Math.max(0, now.speed) * 12);
    shape(box, next, it.bump.x, it.x);
    wobble();
  }
  function end(event: React.TouchEvent) {
    event.stopPropagation();
    const now = drag.current;
    const box = sheet.current;
    drag.current = null;
    if (!now?.on || !box) return;
    // Holding still before letting go isn't a flick.
    const quick = now.down > 20 && now.speed > 0.4 && event.timeStamp - now.at < 80;
    const closes = quick || now.down > box.offsetHeight / 3;
    if (!closes && !calm()) {
      const it = jelly.current;
      it.down.to = it.bump.to = 0;
      it.down.speed = Math.max(-1600, Math.min(1600, event.timeStamp - now.at < 80 ? now.speed * 1000 : 0));
      return wobble();
    }
    Object.assign(jelly.current, { down: spring(), bump: spring() }).run?.stop();
    shape(box, now.down, 0, 0);
    // It has to be somewhere before it can move.
    box.getBoundingClientRect();
    box.style.transition = "transform .2s ease-out";
    box.style.transform = closes ? "translateY(100%)" : "";
    if (closes) {
      window.setTimeout(() => {
        onClose();
        // Some sheets stay up while they're busy.
        box.style.transform = "";
      }, 180);
    }
  }

  return createPortal(
    <div className="sheet-shade" onClick={(event) => event.target === event.currentTarget && leave()}>
      <div
        ref={sheet}
        className={`low-sheet ${className}`}
        role="dialog"
        aria-label={label}
        onClick={press}
        onTouchStart={start}
        onTouchMove={move}
        onTouchEnd={end}
        onTouchCancel={end}
      >
        <svg className="sheet-edge" aria-hidden>
          <path />
        </svg>
        <i className="sheet-grab" aria-hidden />
        {children}
      </div>
    </div>,
    document.body,
  );
}
