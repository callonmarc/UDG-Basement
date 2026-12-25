"use client";

import { uploadMedia } from "./client-upload";

const TALL = 960;

/** A still from a video, as a small picture. Null if this browser can't open it. */
async function frameOf(source: File | string, at: number): Promise<File | null> {
  const video = document.createElement("video");
  const url = typeof source === "string" ? source : URL.createObjectURL(source);
  const wait = (name: string) =>
    new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("too slow")), 12_000);
      video.addEventListener(name, () => (window.clearTimeout(timer), resolve()), { once: true });
      video.addEventListener("error", () => (window.clearTimeout(timer), reject(new Error("can't open"))), { once: true });
    });
  try {
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const loaded = wait("loadeddata");
    // The player may already hold a copy that can't be read from here, so ask under another name.
    video.src = typeof source === "string" && source.startsWith("https:") ? `${source}${source.includes("?") ? "&" : "?"}still=1` : url;
    video.load();
    await loaded;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, TALL / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx || !canvas.width) return null;
    // Clips often fade in, so a black frame gets a few more tries further along.
    for (const second of [at, at + 0.7, at + 2]) {
      const seeked = wait("seeked");
      video.currentTime = Math.min(second, Math.max(0, (Number.isFinite(video.duration) ? video.duration : second) - 0.1));
      await seeked;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let light = 0;
      for (let i = 0; i < data.length; i += 400) light += Math.max(data[i], data[i + 1], data[i + 2]);
      if (light / (data.length / 400) > 18) break;
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    return blob ? new File([blob], "cover.jpg", { type: "image/jpeg" }) : null;
  } catch {
    return null;
  } finally {
    video.removeAttribute("src");
    video.load();
    if (typeof source !== "string") URL.revokeObjectURL(url);
  }
}

/** Best effort: a clip without a picture still posts. */
export async function uploadCover(source: File | string, at = 0.5): Promise<string> {
  const picture = await frameOf(source, at);
  return picture ? uploadMedia(picture, "image").catch(() => "") : "";
}
