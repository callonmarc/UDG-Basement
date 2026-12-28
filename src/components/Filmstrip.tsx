"use client";

import { useEffect, useRef } from "react";

const CELLS = 8;
const strips = new Map<string, { canvas: HTMLCanvasElement; watch: Set<() => void> }>();

async function fill(strip: HTMLCanvasElement, url: string, duration: number, mirror: boolean, shown: () => void) {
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
  try {
    const loaded = once("loadeddata");
    video.src = url;
    await loaded;
    const ctx = strip.getContext("2d");
    if (!ctx) return;
    const cell = strip.width / CELLS;
    for (let i = 0; i < CELLS; i += 1) {
      if (!video.videoWidth) return;
      const seeked = once("seeked");
      video.currentTime = Math.min(duration - 0.05, ((i + 0.5) / CELLS) * duration);
      await seeked;
      const scale = Math.max(cell / video.videoWidth, strip.height / video.videoHeight);
      const w = cell / scale;
      const h = strip.height / scale;
      ctx.save();
      ctx.translate((i + (mirror ? 1 : 0)) * cell, 0);
      if (mirror) ctx.scale(-1, 1);
      ctx.drawImage(video, (video.videoWidth - w) / 2, (video.videoHeight - h) / 2, w, h, 0, 0, cell, strip.height);
      ctx.restore();
      shown();
    }
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

/** A small picture of the camera, taken while filming. */
export type Snap = { at: number; picture: HTMLCanvasElement };

export function snapVideo(video: HTMLVideoElement, at: number): Snap | null {
  if (video.readyState < 2 || !video.videoWidth) return null;
  return snapPicture(video, video.videoWidth, video.videoHeight, at);
}

export function snapPicture(source: CanvasImageSource, wide: number, tall: number, at: number): Snap {
  const picture = document.createElement("canvas");
  picture.width = 84;
  picture.height = 92;
  const scale = Math.max(picture.width / wide, picture.height / tall);
  const w = picture.width / scale;
  const h = picture.height / scale;
  picture.getContext("2d")?.drawImage(source, (wide - w) / 2, (tall - h) / 2, w, h, 0, 0, picture.width, picture.height);
  return { at, picture };
}

/** Makes the strip out of pictures taken while filming, so the editor opens with it done and has no video to dig through. */
export function seedStrip(url: string, duration: number, mirror: boolean, snaps: Snap[]) {
  if (!snaps.length || !duration) return;
  if (strips.size > 12) strips.clear();
  const canvas = document.createElement("canvas");
  canvas.width = CELLS * 84;
  canvas.height = 92;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const cell = canvas.width / CELLS;
  for (let i = 0; i < CELLS; i += 1) {
    const at = ((i + 0.5) / CELLS) * duration;
    const { picture } = snaps.reduce((best, snap) => (Math.abs(snap.at - at) < Math.abs(best.at - at) ? snap : best));
    ctx.save();
    ctx.translate((i + (mirror ? 1 : 0)) * cell, 0);
    if (mirror) ctx.scale(-1, 1);
    ctx.drawImage(picture, 0, 0, cell, canvas.height);
    ctx.restore();
  }
  strips.set(url, { canvas, watch: new Set() });
}

/** One take can be on screen many times, so its pictures are only made once. */
function stripFor(url: string, duration: number, mirror: boolean) {
  const made = strips.get(url);
  if (made) return made;
  if (strips.size > 12) strips.clear();
  const canvas = document.createElement("canvas");
  canvas.width = CELLS * 84;
  canvas.height = 92;
  const watch = new Set<() => void>();
  const strip = { canvas, watch };
  void fill(canvas, url, duration, mirror, () => watch.forEach((show) => show()));
  strips.set(url, strip);
  return strip;
}

/** Little pictures of the take, so you can see what you're cutting. */
export function Filmstrip({ url, duration, mirror }: { url: string; duration: number; mirror: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const target = ref.current;
    if (!target || !duration) return;
    const strip = stripFor(url, duration, mirror);
    const show = () => {
      target.width = strip.canvas.width;
      target.height = strip.canvas.height;
      target.getContext("2d")?.drawImage(strip.canvas, 0, 0);
    };
    show();
    strip.watch.add(show);
    return () => {
      strip.watch.delete(show);
    };
  }, [url, duration, mirror]);

  return <canvas ref={ref} className="take-film" aria-hidden />;
}
