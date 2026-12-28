"use client";

import { useSyncExternalStore } from "react";
import type { Listing } from "./types";

export type Track = {
  id: string;
  src: string;
  title: string;
  artist: string;
  href: string;
  /** The part to play, in seconds of this file. */
  from: number;
  length: number;
  /** Picks the shape of the bars. */
  seed: string;
  /** Cover art. Things without any get colors made from the seed. */
  cover: string;
  userId: string;
  saved: boolean;
};

export type NowPlaying = {
  track: Track;
  audio: HTMLAudioElement;
  /** True once the card is gone and the mini player keeps the sound going by itself. */
  adopted: boolean;
};

/** A song or beat as the player needs it. Null when there's nothing to hear yet. */
export function trackOf(item: Listing): Track | null {
  const src = item.fileUrl || item.previewUrl;
  if (!src) return null;
  return {
    id: item.id,
    src,
    title: item.title,
    artist: item.author.displayName,
    href: item.kind === "song" ? `/songs/${item.id}` : item.kind === "beat" ? "/beats" : "/features",
    from: item.fileUrl && item.kind !== "song" ? item.previewStart : 0,
    length: item.clipSeconds,
    seed: item.id,
    cover: item.coverUrl,
    userId: item.userId,
    saved: item.saved,
  };
}

export const tracksOf = (items: Listing[]) => items.flatMap((item) => trackOf(item) ?? []);

let now: NowPlaying | null = null;
let queue: Track[] = [];
let host: HTMLElement | null = null;
const listeners = new Set<() => void>();

function set(next: NowPlaying | null) {
  now = next;
  listeners.forEach((listener) => listener());
}

/** The mini player's hidden spot in the page, which outlives every page change. */
export function setPlayerHost(node: HTMLElement | null) {
  host = node;
}

export function startTrack(track: Track, audio: HTMLAudioElement) {
  if (now?.adopted && now.audio !== audio) now.audio.remove();
  set({ track, audio, adopted: false });
}

/** Beats the mini player moves on to after the one that's playing. */
export function setQueue(tracks: Track[]) {
  queue = tracks;
}

/**
 * Called just before a card's audio leaves the page. Moving the element, instead of starting a new
 * one, keeps the sound going without a gap and without iPhones asking for another tap.
 */
export function leavePage(audio: HTMLAudioElement) {
  if (now?.audio !== audio || now.adopted) return;
  if (audio.paused || !host) {
    set(null);
    return;
  }
  host.appendChild(audio);
  set({ ...now, adopted: true });
}

/** Plays a song that has no card of its own, or takes over from the card that was playing. */
export function playTrack(track: Track, list?: Track[]) {
  if (list) queue = list;
  if (!host) return;
  let audio = now?.adopted ? now.audio : null;
  if (!audio) {
    now?.audio.pause();
    audio = new Audio();
    host.appendChild(audio);
  }
  set({ track, audio, adopted: true });
  audio.src = track.src;
  audio.currentTime = track.from;
  void audio.play().catch(() => undefined);
}

function beside(by: 1 | -1) {
  const at = queue.findIndex((item) => item.id === now?.track.id);
  return at < 0 ? undefined : queue[at + by];
}

export const hasNext = () => Boolean(beside(1));

/** On to the next one. After the last one it closes, unless the big player is open. */
export function nextTrack(stay = false) {
  if (!now) return;
  const next = beside(1);
  if (next) playTrack(next);
  else if (stay) {
    now.audio.pause();
    now.audio.currentTime = now.track.from;
  } else closePlayer();
}

/** Back to the start, or to the one before when it's already there. */
export function lastTrack() {
  if (!now) return;
  const before = beside(-1);
  if (before && now.audio.currentTime - now.track.from < 3) playTrack(before);
  else now.audio.currentTime = now.track.from;
}

/** Jumps to a spot, counted from where the part starts. */
export function seekTrack(at: number) {
  if (now) now.audio.currentTime = now.track.from + Math.min(now.track.length - 0.5, Math.max(0, at));
}

export function closePlayer() {
  if (!now) return;
  now.audio.pause();
  if (now.adopted) now.audio.remove();
  set(null);
}

/** What's playing this second, for things that can't wait for the next draw. */
export const current = () => now;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useNowPlaying() {
  return useSyncExternalStore(subscribe, () => now, () => null);
}

function subscribeSound(listener: () => void) {
  const off = subscribe(listener);
  document.addEventListener("play", listener, true);
  document.addEventListener("pause", listener, true);
  return () => {
    off();
    document.removeEventListener("play", listener, true);
    document.removeEventListener("pause", listener, true);
  };
}

/** True while this one is the one you hear. */
export function useIsPlaying(id: string) {
  return useSyncExternalStore(subscribeSound, () => now?.track.id === id && !now.audio.paused, () => false);
}
