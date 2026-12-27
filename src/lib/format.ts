import { PAYOUT_METHODS, type MessageKind, type PayoutMethod } from "./types";

export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  const delta = Math.max(0, Date.now() - then);
  const minutes = Math.floor(delta / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function money(cents: number | null): string {
  if (cents === null || cents === undefined) return "Free";
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

/** A message in one line, for the list, replies and notifications. */
export function messageWords({ kind, body }: { kind: MessageKind; body: string }): string {
  if (kind === "text") return body;
  if (kind === "voice") return "voice note";
  if (kind === "image") return "photo";
  if (kind === "audio") return body ? `song: ${body}` : "song";
  // Songs travel the same way beats do.
  if (kind === "beat") return body || "beat";
  return kind;
}

/** Where a beat, feature or song can be seen. */
export function listingPath(kind: string, id: string): string {
  return kind === "song" ? `/songs/${id}` : `/${kind === "beat" ? "beats" : "features"}?at=${id}`;
}

export function clock(seconds: number): string {
  const n = Math.max(0, Math.floor(seconds));
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function payoutLabel(method: PayoutMethod): string {
  return PAYOUT_METHODS.find((item) => item.id === method)?.label ?? "DMs";
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

export function youtubeId(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname === "youtu.be") return parsed.pathname.slice(1).slice(0, 11) || null;
    if (parsed.hostname.includes("youtube.com")) {
      if (parsed.searchParams.get("v")) return parsed.searchParams.get("v");
      const parts = parsed.pathname.split("/").filter(Boolean);
      if ((parts[0] === "shorts" || parts[0] === "embed") && parts[1]) return parts[1].slice(0, 11);
    }
  } catch {
    return null;
  }
  return null;
}

export function isVideoFile(url: string): boolean {
  return /\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(url);
}

export function isAudioFile(url: string): boolean {
  return /\.(mp3|wav|ogg|m4a|aac|flac)(\?|$)/i.test(url);
}

/** A video the clips page can show: one of ours or a YouTube link, not a song. */
export function isClip(post: { kind: string; clipUrl: string | null }): boolean {
  return post.kind === "triller" && Boolean(post.clipUrl) && !isAudioFile(post.clipUrl ?? "");
}

export function slugifyUsername(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20);
}

const ACCENTS = ["#ff3b30", "#0a84ff", "#ff9f0a", "#32d74b", "#ffd60a"];

export function accentOf(hue: number) {
  return ACCENTS[Math.abs(hue) % ACCENTS.length];
}

/** The whole beat or song. The name on the end is what the iPhone app saves it as. */
export function filePath(id: string, title: string): string {
  return `/api/listings/${id}/file?name=${encodeURIComponent(title)}`;
}
