"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { ArrowUpRight } from "lucide-react";
import { askLater, installNow, useCanInstall, useTimeToAsk, useTouch } from "@/lib/install";
import { leaveLink, readPhone } from "@/lib/phone";

const still = () => () => {};

/** Asks as soon as somebody lands, and leaves them alone for two weeks after a "later". The steps live on /app. */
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

  const phone = readPhone(agent, touch);
  if (!ask || pathname === "/app" || phone.os === "other") return null;
  if (phone.inside) {
    const real = phone.os === "ios" ? "Safari" : "Chrome";
    return (
      <div className="install-bar">
        <img src="/icon-192.png" alt="" width={44} height={44} />
        <p>
          <b>open UDG in {real}</b>
          {phone.canLeave ? (
            <span className="muted">so you can stay logged in and put it on your home screen</span>
          ) : (
            <span className="muted">
              tap the <b>•••</b> at the top right, then <b>Open in external browser</b>
            </span>
          )}
        </p>
        {phone.canLeave ? null : <ArrowUpRight size={26} className="install-point" aria-hidden />}
        <div className="install-actions">
          {phone.canLeave ? (
            <a href={leaveLink(phone.os, window.location.host, pathname)} className="btn btn-yellow">
              open in {real}
            </a>
          ) : null}
          <Link href="/app" className={`btn ${phone.canLeave ? "btn-ghost" : "btn-yellow"}`}>
            <span>show me how</span>
          </Link>
          <button type="button" className="btn btn-ghost" onClick={askLater}>
            <span>later</span>
          </button>
        </div>
      </div>
    );
  }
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
          <span>later</span>
        </button>
      </div>
    </div>
  );
}
