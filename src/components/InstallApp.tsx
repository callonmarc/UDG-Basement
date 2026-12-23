"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const DISMISS_KEY = "udg-install-dismissed";

type PromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

type Mode = "hidden" | "ios" | "android";

function subscribe() {
  return () => {};
}

function getInstallMode(): Mode {
  if (window.localStorage.getItem(DISMISS_KEY) === "1") return "hidden";
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
  if (standalone) return "hidden";
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) return "ios";
  if (/android/i.test(navigator.userAgent)) return "android";
  return "hidden";
}

export function InstallApp() {
  const platform = useSyncExternalStore(subscribe, getInstallMode, () => "hidden" as const);
  const [dismissed, setDismissed] = useState(false);
  const [prompt, setPrompt] = useState<PromptEvent | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as PromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  function dismiss() {
    window.localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  }

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    dismiss();
  }

  const mode = dismissed ? "hidden" : platform;
  if (mode === "hidden") return null;

  return (
    <div className="install-bar">
      <p>
        {mode === "ios"
          ? "Add to Home Screen: tap Share, then Add to Home Screen."
          : prompt
            ? "Install UDG on your phone so it opens like an app."
            : "Chrome menu → Install app / Add to Home Screen."}
      </p>
      <div className="install-actions">
        {mode === "android" && prompt ? (
          <button type="button" className="btn btn-yellow" onClick={install}>
            install
          </button>
        ) : null}
        <button type="button" className="btn btn-ghost" onClick={dismiss}>
          later
        </button>
      </div>
    </div>
  );
}
