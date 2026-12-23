import { httpsUrl, str } from "./http";

export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime", "video/x-m4v"];
export const AUDIO_TYPES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/mp4",
  "audio/aac",
  "audio/flac",
  "audio/ogg",
  "audio/x-m4a",
  "audio/m4a",
];
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export const VIDEO_ACCEPT = "video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v";
export const AUDIO_ACCEPT = "audio/mpeg,audio/wav,audio/mp4,audio/aac,audio/flac,audio/ogg,.mp3,.wav,.m4a,.aac,.flac,.ogg";
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif";

export const LIMITS = {
  video: 80 * 1024 * 1024,
  audio: 32 * 1024 * 1024,
  image: 6 * 1024 * 1024,
} as const;

export type UploadKind = keyof typeof LIMITS;

export function typesFor(kind: UploadKind): string[] {
  if (kind === "video") return VIDEO_TYPES;
  if (kind === "audio") return AUDIO_TYPES;
  return IMAGE_TYPES;
}

export function mediaUrl(value: unknown): string | null {
  const raw = str(value, 800);
  if (!raw) return null;
  if (raw.startsWith("/uploads/") && !raw.includes("..") && !raw.includes("\\")) return raw;
  return httpsUrl(raw);
}

export const SOCIALS = [
  { id: "instagram", label: "Instagram", host: "www.instagram.com" },
  { id: "tiktok", label: "TikTok", host: "www.tiktok.com" },
  { id: "youtube", label: "YouTube", host: "www.youtube.com" },
  { id: "soundcloud", label: "SoundCloud", host: "soundcloud.com" },
  { id: "x_url", label: "X / Twitter", host: "x.com" },
] as const;

export type SocialId = (typeof SOCIALS)[number]["id"];

export function socialLink(value: unknown, host: string): string {
  const raw = str(value, 200);
  if (!raw) return "";
  try {
    if (raw.includes("://")) {
      const url = new URL(raw);
      if (url.protocol !== "http:" && url.protocol !== "https:") return "";
      return url.toString();
    }
    const handle = raw.replace(/^@/, "");
    const path = host.includes("tiktok") ? `@${handle}` : handle;
    return new URL(`https://${host}/${path}`).toString();
  } catch {
    return "";
  }
}

const EXT_TYPES: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/x-m4v",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".flac": "audio/flac",
  ".ogg": "audio/ogg",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export function guessType(filename: string): string {
  const dot = filename.lastIndexOf(".");
  if (dot < 0) return "";
  return EXT_TYPES[filename.slice(dot).toLowerCase()] ?? "";
}
