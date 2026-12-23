"use client";

import { isAudioFile, isVideoFile, youtubeId } from "@/lib/format";

export function ClipEmbed({
  url,
  title,
  as,
}: {
  url: string;
  title?: string;
  as?: "video" | "audio";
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
