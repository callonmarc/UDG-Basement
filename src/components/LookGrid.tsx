"use client";

import { useEffect, useRef } from "react";
import { grabStill, paintTile, warmTiles } from "@/lib/thumbs";

/** Filter buttons, each with a swatch of the video that's open. */
export function LookGrid({
  className,
  video,
  mirror = false,
  peek,
  children,
}: {
  className: string;
  video: React.RefObject<HTMLVideoElement | null>;
  mirror?: boolean;
  /** Gets a picture some other way, when the page has no video of it. */
  peek?: () => Promise<HTMLImageElement | null>;
  children: React.ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const read = useRef({ video, mirror, peek });
  useEffect(() => {
    read.current = { video, mirror, peek };
  });

  useEffect(() => {
    const box = root.current;
    if (!box) return;
    const from = read.current;
    const still = from.peek ? from.peek().then((picture) => grabStill(picture, from.mirror)) : grabStill(from.video.current, from.mirror);
    const tiles = [...box.querySelectorAll<HTMLCanvasElement>("canvas[data-look]")];
    let raf = 0;
    // A few at a time, so opening the tray doesn't stutter.
    const step = (picture: HTMLCanvasElement) => {
      tiles.splice(0, 3).forEach((tile) => paintTile(tile, picture));
      if (tiles.length) raf = window.requestAnimationFrame(() => step(picture));
    };
    let gone = false;
    void Promise.all([still, warmTiles()]).then(([picture]) => {
      if (!gone) raf = window.requestAnimationFrame(() => step(picture));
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
