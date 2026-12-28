"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

/** Slides up from the bottom of a phone, sits in the middle of a computer. */
export function LowSheet({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; x: number; at: number; down: number; speed: number; on: boolean } | null>(null);

  /** Follows a finger down. A flick, or a third of the way, closes it. */
  function start(event: React.TouchEvent) {
    event.stopPropagation();
    const spot = event.target as Element;
    if (event.touches.length > 1 || spot.closest("textarea, input")) return;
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
      if (down < Math.abs(event.touches[0].clientX - now.x)) {
        drag.current = null;
        return;
      }
      now.on = true;
      now.y += 8;
    }
    const next = Math.max(0, event.touches[0].clientY - now.y);
    now.speed = now.speed * 0.4 + ((next - now.down) / Math.max(1, event.timeStamp - now.at)) * 0.6;
    now.at = event.timeStamp;
    now.down = next;
    box.style.animation = "none";
    box.style.transition = "none";
    box.style.transform = `translateY(${now.down}px)`;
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
    <div className="sheet-shade" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={sheet}
        className="low-sheet"
        role="dialog"
        aria-label={label}
        onTouchStart={start}
        onTouchMove={move}
        onTouchEnd={end}
        onTouchCancel={end}
      >
        <i className="sheet-grab" aria-hidden />
        {children}
      </div>
    </div>,
    document.body,
  );
}
