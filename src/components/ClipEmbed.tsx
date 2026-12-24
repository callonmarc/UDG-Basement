"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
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
    return <PlainVideo src={url} />;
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

/** True once it's almost on screen. A feed full of videos all loading at once makes phones stutter. */
function useNear(ref: RefObject<HTMLElement | null>) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || near) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: "900px 0px" });
    watch.observe(node);
    return () => watch.disconnect();
  }, [ref, near]);
  return near;
}

function PlainVideo({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const near = useNear(ref);
  return <video ref={ref} className="feed-video" src={src} controls playsInline preload={near ? "metadata" : "none"} />;
}

function VideoWindow({ src, start, length }: { src: string; start: number; length: number }) {
  const ref = useRef<HTMLVideoElement>(null);
  const near = useNear(ref);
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
      className="feed-video"
      src={src}
      controls
      playsInline
      preload={near ? "metadata" : "none"}
      onLoadedMetadata={(event) => {
        event.currentTarget.currentTime = start;
      }}
    />
  );
}
