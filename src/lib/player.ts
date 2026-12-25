"use client";

import { useSyncExternalStore } from "react";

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
};

export type NowPlaying = {
  track: Track;
  audio: HTMLAudioElement;
  /** True once the card is gone and the mini player keeps the sound going by itself. */
  adopted: boolean;
};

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

export function nextTrack() {
  if (!now?.adopted) return;
  const { track, audio } = now;
  const at = queue.findIndex((item) => item.id === track.id);
  const next = queue[at + 1];
  if (at < 0 || !next) {
    closePlayer();
    return;
  }
  set({ track: next, audio, adopted: true });
  audio.src = next.src;
  audio.currentTime = next.from;
  void audio.play().catch(() => undefined);
}

export function hasNext() {
  const at = queue.findIndex((item) => item.id === now?.track.id);
  return at >= 0 && at < queue.length - 1;
}

export function closePlayer() {
  if (!now) return;
  now.audio.pause();
  if (now.adopted) now.audio.remove();
  set(null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useNowPlaying() {
  return useSyncExternalStore(subscribe, () => now, () => null);
}
