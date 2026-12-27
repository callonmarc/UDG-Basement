"use client";

import { useRef, useState } from "react";
import { AudioLines, ImagePlus, Upload } from "lucide-react";
import { uploadMedia } from "@/lib/client-upload";
import { AUDIO_ACCEPT, IMAGE_ACCEPT, VIDEO_ACCEPT, type UploadKind } from "@/lib/media";
import { ErrorNote } from "./ui";

const ACCEPT: Record<UploadKind, string> = {
  video: VIDEO_ACCEPT,
  audio: AUDIO_ACCEPT,
  image: IMAGE_ACCEPT,
};

const HINT: Record<UploadKind, string> = {
  video: "mp4, mov, webm, m4v · 80mb",
  audio: "mp3, wav, m4a · 64mb",
  image: "jpg, png, webp, gif · 6mb",
};

export function FileDrop({
  kind,
  label,
  value,
  onChange,
  onPick,
  hint,
  preview = true,
  previewShape = "avatar",
  keep,
}: {
  kind: UploadKind;
  label: string;
  value: string;
  onChange: (url: string, fileName?: string) => void;
  onPick?: (file: File) => void;
  hint?: string;
  preview?: boolean;
  previewShape?: "avatar" | "wide" | "square";
  /** For files that never leave the phone. Gives back a link to use instead of uploading. */
  keep?: (file: File) => Promise<string>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const Icon = kind === "audio" ? AudioLines : kind === "image" ? ImagePlus : Upload;

  async function take(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    onPick?.(file);
    try {
      const url = await (keep ? keep(file) : uploadMedia(file, kind));
      setName(file.name);
      onChange(url, file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        className={`dropzone ${value ? "has-file" : ""}`}
        disabled={busy}
        onClick={() => input.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void take(event.dataTransfer.files[0]);
        }}
      >
        <input
          ref={input}
          type="file"
          accept={ACCEPT[kind]}
          className="hidden"
          onChange={(event) => void take(event.target.files?.[0])}
        />
        <Icon size={18} strokeWidth={1.8} className="dropzone-icon" />
        <span className="dropzone-copy">
          <span className="dropzone-kicker">{busy ? keep ? "opening…" : "uploading…" : label}</span>
          <span className="muted text-sm">{value ? name || "file attached" : hint ?? HINT[kind]}</span>
        </span>
      </button>
      {preview && kind === "video" && value && (
        <video src={value} controls playsInline preload="metadata" className="media-preview" />
      )}
      {preview && kind === "audio" && value && <audio src={value} controls preload="metadata" className="media-preview" />}
      {preview && kind === "image" && value && (
        <img src={value} alt="" className={previewShape === "wide" ? "banner-preview" : previewShape === "square" ? "square-preview" : "avatar-preview"} />
      )}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
