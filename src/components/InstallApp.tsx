"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { askLater, installNow, useCanInstall, useTimeToAsk, useTouch } from "@/lib/install";
import { readPhone } from "@/lib/phone";

const still = () => () => {};

/** Asks once somebody has used UDG a little. The steps live on /app. */
export function InstallApp() {
  const pathname = usePathname();
  const ask = useTimeToAsk();
  const ready = useCanInstall();
  const touch = useTouch();
  const agent = useSyncExternalStore(still, () => navigator.userAgent, () => "");

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  if (!ask || pathname === "/app" || readPhone(agent, touch).os === "other") return null;
  return (
    <div className="install-bar">
      <img src="/icon-192.png" alt="" width={44} height={44} />
      <p>
        <b>put UDG on your home screen</b>
        <span className="muted">it opens like an app{ready ? "" : ". takes a few taps"}</span>
      </p>
      <div className="install-actions">
        {ready ? (
          <button type="button" className="btn btn-yellow" onClick={() => void installNow()}>
            add it
          </button>
        ) : (
          <Link href="/app" className="btn btn-yellow">
            show me how
          </Link>
        )}
        <button type="button" className="btn btn-ghost" onClick={askLater}>
          later
        </button>
      </div>
    </div>
  );
}
