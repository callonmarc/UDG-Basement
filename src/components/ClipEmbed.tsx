"use client";

import { useEffect, useRef } from "react";
import { isAudioFile, isVideoFile, youtubeId } from "@/lib/format";

export function ClipEmbed({
  url,
  title,
  as,
  start = 0,
  length = null,
}: {
  url: string;
  title?: string;
  as?: "video" | "audio";
  start?: number;
  length?: number | null;
}) {
  const yt = youtubeId(url);
  if (yt) {
    return (
      <div className="mt-4 aspect-video overflow-hidden border border-[var(--line)] bg-black">
        <iframe
          className="h-full w-full"
          src={`https://www.youtube-nocookie.com/embed/${yt}`}
          title={title ?? "Clip"}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }
  if (as === "video" || isVideoFile(url)) {
    if (length && length > 0) {
      return <VideoWindow src={url} start={start} length={length} />;
    }
    return (
      <video className="mt-4 w-full border border-[var(--line)] bg-black" src={url} controls playsInline preload="metadata" />
    );
  }
  if (as === "audio" || isAudioFile(url)) {
    return <audio className="mt-4 w-full" src={url} controls preload="metadata" />;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="hit mt-4 block truncate border border-[var(--line)] px-3 py-2 text-sm"
    >
      {url}
    </a>
  );
}

function VideoWindow({ src, start, length }: { src: string; start: number; length: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const onTime = () => {
      if (video.currentTime < start) video.currentTime = start;
      if (video.currentTime > start + length) {
        video.currentTime = start;
        void video.play().catch(() => undefined);
      }
    };
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("seeking", onTime);
    return () => {
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("seeking", onTime);
    };
  }, [start, length]);
  return (
    <video
      ref={ref}
      className="mt-4 w-full border border-[var(--line)] bg-black"
      src={src}
      controls
      playsInline
      preload="metadata"
      onLoadedMetadata={(event) => {
        event.currentTarget.currentTime = start;
      }}
    />
  );
}
