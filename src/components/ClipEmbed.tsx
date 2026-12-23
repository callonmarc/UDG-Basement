"use client";

import { isAudioFile, isVideoFile, youtubeId } from "@/lib/format";

export function ClipEmbed({ url, title }: { url: string; title?: string }) {
  const yt = youtubeId(url);
  if (yt) {
    return (
      <div className="mt-4 aspect-video overflow-hidden border border-[#45413c] bg-black">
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
  if (isVideoFile(url)) {
    return (
      <video className="mt-4 w-full border border-[#45413c] bg-black" src={url} controls playsInline preload="metadata" />
    );
  }
  if (isAudioFile(url)) {
    return <audio className="mt-4 w-full" src={url} controls preload="metadata" />;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="mt-4 block truncate border border-[#45413c] bg-[#0c0d0c] px-3 py-2 text-sm text-neon hover:bg-[#151613]"
    >
      {url}
    </a>
  );
}
