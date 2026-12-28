"use client";

/** What the iPhone app can do that a website can't. Matches Bridge.swift. */
type Ask =
  | { do: "push" | "push-on" }
  | { do: "badge"; count: number }
  | { do: "buzz"; how: "tap" | "thud" | "done" }
  | { do: "cam-on"; front: boolean; sound: boolean; box: number[] }
  | { do: "cam-rest" | "cam-off" | "cam-peek" | "cam-stop" }
  | { do: "cam-zoom"; to: number }
  | { do: "cam-light"; on: boolean }
  | { do: "cam-look"; fx: number; amount: number; vignette: number }
  | { do: "cam-rec"; at: number }
  | { do: "cam-read"; id: string; from: number; count: number }
  | { do: "cam-drop"; id: string };

type Bridge = { postMessage(ask: Ask): Promise<unknown> };

export function bridge(): Bridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as Window & { webkit?: { messageHandlers?: { udg?: Bridge } } }).webkit?.messageHandlers?.udg;
}

export const isNative = () => Boolean(bridge());

export type NativePush = { state: "ask" | "blocked" | "on"; token?: string };

export async function nativePush(ask: boolean): Promise<NativePush> {
  return (await bridge()?.postMessage({ do: ask ? "push-on" : "push" })) as NativePush;
}

/** A small tap you can feel. Does nothing on the website. */
export function buzz(how: "tap" | "thud" | "done" = "tap") {
  void bridge()?.postMessage({ do: "buzz", how }).catch(() => undefined);
}

export function setBadge(count: number) {
  void bridge()?.postMessage({ do: "badge", count }).catch(() => undefined);
}
