"use client";

import { isNative, nativePush, type NativePush } from "./native";

export type PushState = "loading" | "unsupported" | "install" | "blocked" | "off" | "on";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function worker() {
  await navigator.serviceWorker.register("/sw.js");
  return navigator.serviceWorker.ready;
}

function keyBytes(key: string) {
  const text = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (char) => char.charCodeAt(0));
}

async function save(sub: unknown) {
  const res = await fetch("/api/push", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(sub),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not turn on notifications.");
}

const OFF_KEY = "udg-push-off";

/** The iPhone app has its own notifications. Once they're allowed only this switch turns them off. */
async function phoneState(ask: boolean): Promise<PushState> {
  const res = await fetch("/api/push");
  if (!res.ok || !(await res.json()).phones) return "unsupported";
  const { state, token }: NativePush = await nativePush(ask);
  if (state === "blocked") return "blocked";
  if (state === "ask" || (!ask && localStorage.getItem(OFF_KEY))) return "off";
  if (!token) throw new Error("Could not turn on notifications.");
  await save({ phone: token });
  localStorage.removeItem(OFF_KEY);
  return "on";
}

export async function pushState(): Promise<PushState> {
  if (isNative()) return phoneState(false);
  if (!supported()) {
    const iphone = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const installed = window.matchMedia("(display-mode: standalone)").matches;
    return iphone && !installed ? "install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  const sub = await (await worker()).pushManager.getSubscription();
  if (!sub || Notification.permission !== "granted") return "off";
  // The same phone may have been signed in to someone else before.
  await save(sub.toJSON());
  return "on";
}

export async function turnOnPush(): Promise<PushState> {
  if (isNative()) return phoneState(true);
  if ((await Notification.requestPermission()) !== "granted") {
    return Notification.permission === "denied" ? "blocked" : "off";
  }
  const res = await fetch("/api/push");
  if (!res.ok) throw new Error("Could not turn on notifications.");
  const { key } = await res.json();
  const { pushManager } = await worker();
  const sub = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  await save(sub.toJSON());
  return "on";
}

export async function turnOffPush(): Promise<void> {
  if (isNative()) {
    const { token } = await nativePush(false);
    if (token) {
      await fetch("/api/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone: token }) });
    }
    localStorage.setItem(OFF_KEY, "1");
    return;
  }
  if (!supported()) return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!sub) return;
  await fetch("/api/push", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  });
  await sub.unsubscribe();
}
