"use client";

import { useEffect, useRef } from "react";
import { grabStill, paintTile, paintTurn } from "@/lib/thumbs";

/** Buttons with a picture of what they do, tried out on the video that's open. */
export function PicGrid({
  className,
  video,
  mirror = false,
  next,
  children,
}: {
  className: string;
  video: React.RefObject<HTMLVideoElement | null>;
  mirror?: boolean;
  /** The other side of a cut, for transitions. */
  next?: React.RefObject<HTMLVideoElement | null>;
  children: React.ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const read = useRef({ video, next, mirror });
  useEffect(() => {
    read.current = { video, next, mirror };
  });

  useEffect(() => {
    const box = root.current;
    if (!box) return;
    const from = read.current;
    const still = grabStill(from.video.current, from.mirror);
    const following = from.next?.current;
    const other = following && following.readyState >= 2 ? grabStill(following) : null;
    const tiles = [...box.querySelectorAll<HTMLCanvasElement>("canvas[data-pic]")];
    let raf = 0;
    let turned = 0;
    let moving: HTMLCanvasElement | null = null;
    const step = (now: number) => {
      // A few at a time, so opening the tray doesn't stutter.
      tiles.splice(0, 3).forEach((tile) => paintTile(tile, still, other));
      if (!tiles.length && now - turned > 60) {
        turned = now;
        const on = box.querySelector<HTMLCanvasElement>(".on canvas[data-pic^='trans:']");
        if (moving && moving !== on) paintTile(moving, still, other);
        moving = on;
        // The picked transition plays, so it's clear how it moves.
        if (on) paintTurn(on, still, other, (now % 1500) / 900);
      }
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={root} className={className}>
      {children}
    </div>
  );
}

export function Pic({ of, children }: { of: string; children?: React.ReactNode }) {
  return (
    <span className="pic" aria-hidden>
      <canvas data-pic={of} />
      {children}
    </span>
  );
}
