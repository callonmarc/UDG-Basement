"use client";

import { useSyncExternalStore } from "react";

type PromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const LATER_KEY = "udg-install-dismissed";
const USED_KEY = "udg-used";
const WAIT = 14 * 24 * 60 * 60 * 1000;

let offer: PromptEvent | null = null;
let added = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

// Android's own install window. It's offered once, early, so it's kept for whoever needs it later.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    offer = event as PromptEvent;
    tell();
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    added = true;
    tell();
  });
}

function read(key: string) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private tabs can say no */
  }
}

/**
 * Call this once somebody has played or posted something. Nobody wants an app they haven't tried.
 * The question waits for the next page, so nothing jumps under their finger.
 */
export function usedIt() {
  if (read(USED_KEY) !== "1") write(USED_KEY, "1");
}

export function askLater() {
  write(LATER_KEY, String(Date.now()));
  tell();
}

/** Opened from the home screen. */
export function isInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function timeToAsk() {
  return !added && !isInstalled() && read(USED_KEY) === "1" && Date.now() - (Number(read(LATER_KEY)) || 0) > WAIT;
}

/** True when it was added. */
export async function installNow(): Promise<boolean> {
  const event = offer;
  if (!event) return false;
  // It only works once.
  offer = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  if (outcome === "accepted") added = true;
  tell();
  return outcome === "accepted";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const no = () => false;
export const useCanInstall = () => useSyncExternalStore(subscribe, () => offer !== null, no);
export const useInstalled = () => useSyncExternalStore(subscribe, () => added || isInstalled(), no);
export const useTimeToAsk = () => useSyncExternalStore(subscribe, timeToAsk, no);
export const useTouch = () => useSyncExternalStore(subscribe, () => navigator.maxTouchPoints > 1, no);
