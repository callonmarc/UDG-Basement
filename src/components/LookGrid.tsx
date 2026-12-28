"use client";

import { useEffect, useRef } from "react";
import { grabStill, paintTile, warmTiles } from "@/lib/thumbs";

/** Filter buttons, each with a swatch of the video that's open. */
export function LookGrid({
  className,
  video,
  mirror = false,
  children,
}: {
  className: string;
  video: React.RefObject<HTMLVideoElement | null>;
  mirror?: boolean;
  children: React.ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const read = useRef({ video, mirror });
  useEffect(() => {
    read.current = { video, mirror };
  });

  useEffect(() => {
    const box = root.current;
    if (!box) return;
    const from = read.current;
    const still = grabStill(from.video.current, from.mirror);
    const tiles = [...box.querySelectorAll<HTMLCanvasElement>("canvas[data-look]")];
    let raf = 0;
    // A few at a time, so opening the tray doesn't stutter.
    const step = () => {
      tiles.splice(0, 3).forEach((tile) => paintTile(tile, still));
      if (tiles.length) raf = window.requestAnimationFrame(step);
    };
    let gone = false;
    void warmTiles().then(() => {
      if (!gone) raf = window.requestAnimationFrame(step);
    });
    return () => {
      gone = true;
      window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={root} className={className}>
      {children}
    </div>
  );
}
