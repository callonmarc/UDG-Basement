"use client";

import { useEffect, useRef } from "react";

const CELLS = 8;
const strips = new Map<string, HTMLCanvasElement>();

/** Little pictures of the take behind the trim bar, so you can see what you're cutting. */
export function Filmstrip({ url, duration, mirror }: { url: string; duration: number; mirror: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const target = ref.current;
    if (!target || !duration) return;
    const show = (strip: HTMLCanvasElement) => {
      target.width = strip.width;
      target.height = strip.height;
      target.getContext("2d")?.drawImage(strip, 0, 0);
    };
    const made = strips.get(url);
    if (made) {
      show(made);
      return;
    }
    target.width = target.width || 1;
    let dead = false;
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const once = (name: string) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, 1500);
        video.addEventListener(
          name,
          () => {
            window.clearTimeout(id);
            resolve();
          },
          { once: true },
        );
      });
    void (async () => {
      const loaded = once("loadeddata");
      video.src = url;
      await loaded;
      const strip = document.createElement("canvas");
      strip.width = CELLS * 84;
      strip.height = 92;
      const ctx = strip.getContext("2d");
      if (!ctx) return;
      const cell = strip.width / CELLS;
      for (let i = 0; i < CELLS; i += 1) {
        if (dead || !video.videoWidth) return;
        const seeked = once("seeked");
        video.currentTime = Math.min(duration - 0.05, ((i + 0.5) / CELLS) * duration);
        await seeked;
        if (dead) return;
        const scale = Math.max(cell / video.videoWidth, strip.height / video.videoHeight);
        const w = cell / scale;
        const h = strip.height / scale;
        ctx.save();
        ctx.translate((i + (mirror ? 1 : 0)) * cell, 0);
        if (mirror) ctx.scale(-1, 1);
        ctx.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, cell, strip.height);
        ctx.restore();
        show(strip);
      }
      if (strips.size > 12) strips.clear();
      strips.set(url, strip);
    })().finally(() => {
      video.removeAttribute("src");
      video.load();
    });
    return () => {
      dead = true;
    };
  }, [url, duration, mirror]);

  return <canvas ref={ref} className="take-film" aria-hidden />;
}
