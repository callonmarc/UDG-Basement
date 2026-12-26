import type { Metadata } from "next";
import { clock, listingPath, money } from "./format";
import type { Listing } from "./types";

/** Links in previews have to be whole, so they need to know where the app lives. */
export function siteUrl(): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() || "udg-basement.vercel.app";
  return `https://${host}`;
}

/** What a link looks like when somebody drops it in a text or a story. `card` is what /og should draw. */
export function preview({ title, description, path, card, video }: { title: string; description: string; path: string; card: string; video?: string | null }): Metadata {
  const image = { url: `/og${card}`, width: 1200, height: 630, alt: title };
  return {
    title,
    description,
    openGraph: {
      type: "website",
      siteName: "UDG Basement",
      title,
      description,
      url: path,
      images: [image],
      ...(video ? { videos: [{ url: new URL(video, siteUrl()).toString(), type: "video/mp4", width: 720, height: 1280 }] } : {}),
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export const short = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text);

export function listingPreview(item: Listing): Metadata {
  if (item.kind === "song") {
    return preview({
      title: `${item.title} by ${item.author.displayName}`,
      description: short([item.clipSeconds < 3600 ? clock(item.clipSeconds) : "", item.description].filter(Boolean).join(" · "), 160),
      path: listingPath("song", item.id),
      card: `?song=${encodeURIComponent(item.id)}`,
    });
  }
  const beat = item.kind === "beat";
  const facts = [beat ? "" : item.project === "offer" ? "offering" : "looking for", item.priceCents === null ? "free" : money(item.priceCents), item.bpm ? `${item.bpm} bpm` : "", item.musicalKey, item.mood];
  return preview({
    title: `${item.title} by ${item.author.displayName}`,
    description: short([facts.filter(Boolean).join(" · "), item.description].filter(Boolean).join(". "), 160),
    path: listingPath(item.kind, item.id),
    card: `?beat=${encodeURIComponent(item.id)}`,
  });
}
