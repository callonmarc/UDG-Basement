"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { calm } from "@/lib/motion";
import { buzz } from "@/lib/native";
import { frames, rested, spring, swing } from "@/lib/spring";
import { CHAT_EMOJIS } from "@/lib/types";

const EDGE = 12;
const GAP = 10;

/**
 * Opens over a held message: the reactions in a glass bar above it, everything else below. The finger that opened it
 * can slide straight onto one and let go. Everything can be tapped too.
 */
export function ReactMenu({
  target,
  mine,
  picked,
  canReact,
  onReact,
  onClose,
  children,
}: {
  /** The message it's about. */
  target: () => Element | null | undefined;
  mine: boolean;
  picked: string;
  canReact: boolean;
  onReact: (emoji: string) => void;
  onClose: () => void;
  /** The buttons below. */
  children: React.ReactNode;
}) {
  /** A tap that started on the dark part. Letting go of the message isn't one. */
  const away = useRef(false);
  const bar = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const hole = useRef<HTMLElement>(null);
  const latest = useRef({ onReact, onClose });
  useEffect(() => {
    latest.current = { onReact, onClose };
  });

  // Puts the bar right over the message and the list under it, or wherever that fits.
  useLayoutEffect(() => {
    const spot = target()?.getBoundingClientRect();
    const under = list.current!;
    // The keyboard can be covering the bottom.
    const seen = window.visualViewport;
    const top = (seen?.offsetTop ?? 0) + 64;
    const bottom = (seen ? seen.offsetTop + seen.height : window.innerHeight) - EDGE - 8;
    const high = bar.current?.offsetHeight ?? 0;
    const tall = under.offsetHeight;
    const from = spot ?? new DOMRect(EDGE, bottom - tall, 0, 0);
    let barTop = Math.max(top, Math.min(from.top - high - GAP, bottom - tall - GAP - high));
    let listTop = Math.max(barTop + high + GAP, Math.min(from.bottom + GAP, bottom - tall));
    const above = from.top - high - GAP - tall - GAP;
    // The newest messages have no room under them, so there the list goes on top and the message stays in sight.
    if (from.bottom + GAP + tall > bottom && above >= top) {
      barTop = Math.min(from.top, bottom) - high - GAP;
      listTop = barTop - GAP - tall;
    }
    for (const [box, y] of [[bar.current, barTop], [under, listTop]] as const) {
      if (!box) continue;
      box.style.top = `${y}px`;
      if (mine) box.style.right = `${Math.max(EDGE, Math.min(window.innerWidth - from.right, window.innerWidth - EDGE - box.offsetWidth))}px`;
      else box.style.left = `${Math.max(EDGE, Math.min(from.left, window.innerWidth - EDGE - box.offsetWidth))}px`;
      box.style.transformOrigin = `${mine ? "100%" : "0"} ${y < from.top ? "100%" : "0"}`;
    }
    if (spot && hole.current) Object.assign(hole.current.style, { top: `${spot.top}px`, left: `${spot.left}px`, width: `${spot.width}px`, height: `${spot.height}px` });
    // Only where it opens. It doesn't move while it's up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const first = Math.max(0, CHAT_EMOJIS.findIndex((emoji) => emoji === picked));
    const x = spring(first);
    const lift = spring();
    const wide = bar.current;
    let from: { x: number; y: number } | null = null;
    let sliding = false;
    let over: Element | null = null;
    const buttons = [...(wide?.querySelectorAll("button") ?? [])];
    const rows = [...list.current!.querySelectorAll("button")];

    const run = frames((seconds) => {
      const speed = x.speed;
      swing(x, lift.to ? 700 : 330, lift.to ? 42 : 25, seconds);
      swing(lift, 420, 24, seconds);
      const pull = Math.min(0.25, Math.abs(speed) * 0.02);
      wide?.style.setProperty("--x", x.x.toFixed(3));
      wide?.style.setProperty("--lift", Math.max(0, lift.x).toFixed(3));
      wide?.style.setProperty("--wide", (1 + pull).toFixed(3));
      wide?.style.setProperty("--tall", (1 - pull * 0.45).toFixed(3));
      const still = rested(x);
      return rested(lift) && still;
    });
    const settle = () => {
      if (!calm()) return run.go();
      wide?.style.setProperty("--x", String(x.to));
      wide?.style.setProperty("--lift", String(lift.to));
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      // The finger was already down when this opened.
      from ??= { x: event.clientX, y: event.clientY };
      if (!sliding && Math.hypot(event.clientX - from.x, event.clientY - from.y) < 10) return;
      sliding = true;
      const row = rows.find((button) => {
        const box = button.getBoundingClientRect();
        return event.clientY >= box.top && event.clientY < box.bottom && event.clientX > box.left - 30 && event.clientX < box.right + 30;
      });
      let next: Element | null = row ?? null;
      lift.to = 0;
      if (!row && wide) {
        const box = wide.getBoundingClientRect();
        const one = buttons[0].offsetWidth;
        // Close is enough, or the finger would hide what it's picking.
        if (event.clientY > box.top - 60 && event.clientY < box.bottom + 64) {
          const at = (event.clientX - box.left - buttons[0].offsetLeft) / one - 0.5;
          x.to = Math.max(0, Math.min(buttons.length - 1, at));
          lift.to = 1;
          next = buttons[Math.round(x.to)];
        }
      }
      settle();
      if (next === over) return;
      over?.classList.remove("lit");
      next?.classList.add("lit");
      over = next;
      if (next) buzz();
    };
    const onUp = (event: PointerEvent) => {
      const pick = event.type === "pointerup" && sliding ? over : null;
      over?.classList.remove("lit");
      over = null;
      from = null;
      lift.to = 0;
      settle();
      if (!sliding) return;
      sliding = false;
      if (!pick) return;
      // The tap that comes after lands on nothing.
      event.preventDefault();
      if (buttons.includes(pick as HTMLButtonElement)) latest.current.onReact(CHAT_EMOJIS[buttons.indexOf(pick as HTMLButtonElement)]);
      else (pick as HTMLButtonElement).click();
    };
    const onDown = (event: PointerEvent) => (from = { x: event.clientX, y: event.clientY });
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && latest.current.onClose();
    settle();
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey);
    return () => {
      run.stop();
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
    };
    // Set up once for as long as it's open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div className="react-shade" role="dialog" aria-label="Message options" onPointerDown={(event) => (away.current = event.target === event.currentTarget)} onClick={(event) => away.current && event.target === event.currentTarget && onClose()} onContextMenu={(event) => event.preventDefault()}>
      <i ref={hole} className="react-hole" aria-hidden />
      {canReact ? (
        <div ref={bar} className={`react-bar glass ${picked ? "has" : ""}`} data-plain>
          <i className="react-drop" aria-hidden />
          {CHAT_EMOJIS.map((emoji, i) => (
            <button key={emoji} type="button" style={{ ["--i" as string]: i }} aria-label={`React ${emoji}`} aria-pressed={picked === emoji} onClick={() => onReact(emoji)}>
              <span>{emoji}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div ref={list} className="react-list glass">
        {children}
      </div>
    </div>,
    document.body,
  );
}
