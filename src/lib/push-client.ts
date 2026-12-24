"use client";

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

async function save(sub: PushSubscription) {
  const res = await fetch("/api/push", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not turn on notifications.");
}

export async function pushState(): Promise<PushState> {
  if (!supported()) {
    const iphone = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const installed = window.matchMedia("(display-mode: standalone)").matches;
    return iphone && !installed ? "install" : "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  const sub = await (await worker()).pushManager.getSubscription();
  if (!sub || Notification.permission !== "granted") return "off";
  // The same phone may have been signed in to someone else before.
  await save(sub);
  return "on";
}

export async function turnOnPush(): Promise<PushState> {
  if ((await Notification.requestPermission()) !== "granted") {
    return Notification.permission === "denied" ? "blocked" : "off";
  }
  const res = await fetch("/api/push");
  if (!res.ok) throw new Error("Could not turn on notifications.");
  const { key } = await res.json();
  const { pushManager } = await worker();
  const sub = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  await save(sub);
  return "on";
}

export async function turnOffPush(): Promise<void> {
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
