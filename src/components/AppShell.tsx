"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AudioLines, CalendarDays, ChevronLeft, CircleDollarSign, Clapperboard, House, Inbox, Search, UserRound } from "lucide-react";
import type { Viewer } from "@/lib/types";
import { isInside, leaving, parentOf, useDeep, useMoves } from "@/lib/moves";
import { useUnread } from "@/lib/unread";
import { moving } from "@/lib/idle";
import { BrandLockup } from "./Logo";
import { InstallApp } from "./InstallApp";
import { MiniPlayer } from "./MiniPlayer";
import { PostMenu } from "./PostMenu";
import { SignOut } from "./SignOut";
import { Avatar } from "./ui";
import { WorkTabs } from "./WorkTabs";
import { useInApp } from "./InApp";

/** A tab older than this catches up when it's opened. */
const FRESH = 60_000;
/** A little under how long pages are kept. See staleTimes in next.config.mjs. */
const KEPT = 270_000;
const WORK = ["/beats", "/features", "/songs"];
const NAMES: Record<string, string> = { "/feedback": "feedback" };
const MONEY = ["/beats", "/features", "/songs", "/stats"];

function tabsFor(profileHref: string) {
  return [
    ["/", "home", "#ff4d8d", House],
    ["/clips", "clips", "#ff9f0a", Clapperboard],
    ["/feedback", "feedback", "#64d2ff", AudioLines],
    ["/beats", "money maker", "#32d74b", CircleDollarSign],
    [profileHref, "you", "#ffd60a", UserRound],
  ] as const;
}

function isActive(href: string, pathname: string, profileHref: string) {
  if (href === profileHref) return pathname === href || pathname === "/setup";
  if (href === "/beats") return (MONEY.includes(pathname) || /^\/(stats|songs)\//.test(pathname));
  return pathname === href;
}

export function AppShell({ children, viewer }: { children: React.ReactNode; viewer: Viewer }) {
  const pathname = usePathname();
  const router = useRouter();
  const unread = useUnread(Boolean(viewer.profile));
  const waiting = unread.activity + unread.requests + unread.messages;
  // Open the side that has something new.
  const inbox = unread.requests ? "/inbox" : unread.messages ? "/inbox?tab=messages" : "/inbox?tab=activity";
  const studio = pathname === "/studio";
  const clips = pathname === "/clips";
  const chat = pathname.startsWith("/messages/");
  const profileHref = viewer.profile ? `/profile/${viewer.profile.username}` : viewer.signedIn ? "/setup" : "/join";
  const tabs = tabsFor(profileHref);
  const app = useInApp();
  const deep = useDeep();
  useMoves(profileHref);
  // On the website the logo stays for somebody who just landed on a page like this.
  const inside = isInside(pathname, profileHref) && (app || deep);
  const you = pathname.startsWith("/profile/");
  const title = useBarTitle(pathname, inside || you);
  // On a phone, the page's name sits in the bar. Somebody who just landed on the website sees the logo instead.
  const named = !inside && (app || deep) ? (WORK.includes(pathname) ? "work" : (NAMES[pathname] ?? "")) : "";
  // The tab lights up on the tap itself, without waiting for the page.
  const [going, setGoing] = useState({ from: "", to: "" });
  if (going.to && going.from !== pathname) setGoing({ from: "", to: "" });
  const place = going.to || pathname;
  const at = tabs.findIndex(([href]) => isActive(href, place, profileHref));
  const badge = waiting ? <b className="unread-count">{waiting > 9 ? "9+" : waiting}</b> : null;

  const loaded = useRef(new Map<string, number>());
  useEffect(() => {
    if (studio) return;
    const ages = loaded.current;
    const all = ["/", "/clips", "/feedback", "/beats", profileHref];
    ["/discover", "/inbox"].forEach((href) => router.prefetch(href));
    // Once this page is up and quiet, the other tabs load too, so a tap on each one is instant.
    const load = () => {
      if (moving()) {
        id = window.setTimeout(load, 300);
        return;
      }
      const now = Date.now();
      const age = now - (ages.get(pathname) ?? now);
      if (!ages.has(pathname)) ages.set(pathname, now);
      // A tab that was loaded a while ago shows right away, then catches up. Not while somebody is
      // partway down it, or new posts would push what they're looking at.
      if (all.includes(pathname) && pathname !== "/clips" && age > FRESH && window.scrollY < 300) {
        ages.clear();
        ages.set(pathname, now);
        router.refresh();
        id = window.setTimeout(load, 1500);
        return;
      }
      for (const href of all) {
        if (href === pathname || now - (ages.get(href) ?? 0) < KEPT) continue;
        ages.set(href, now);
        router.prefetch(href, { kind: "full" });
      }
    };
    let id = window.setTimeout(load, 1200);
    return () => window.clearTimeout(id);
  }, [studio, pathname, profileHref, router]);

  useEffect(() => {
    if (!going.to) return;
    const id = window.setTimeout(() => setGoing({ from: "", to: "" }), 8000);
    return () => window.clearTimeout(id);
  }, [going.to]);

  if (studio) {
    return (
      <div className="min-h-screen bg-black">
        {children}
        <MiniPlayer meId={viewer.profile?.id ?? null} />
      </div>
    );
  }

  const rail = [
    ...tabs.slice(0, 4),
    ["/shows", "shows", "#0a84ff", CalendarDays] as const,
    ["/discover", "search", "#ff6b4a", Search] as const,
    ...(viewer.profile ? [[inbox, "inbox", "#ff375f", Inbox] as const] : []),
    tabs[4],
  ];

  return (
    <div className={`min-h-screen page-${pageKey(pathname)} ${named ? "bar-named" : ""} ${clips ? "on-clips" : chat ? "on-chat" : "mobile-safe-bottom"}`}>
      <div className="site-grid">
        <aside className="left-rail hidden md:flex md:flex-col">
          <Link href="/" className="mb-8" aria-label="UDG Basement home">
            <BrandLockup />
          </Link>
          <nav className="flex flex-col" aria-label="Primary navigation">
            {rail.map(([href, label, color, Icon]) => {
              const on = label === "inbox" ? pathname === "/inbox" : isActive(href, pathname, profileHref);
              return (
                <Link
                  key={label}
                  href={href}
                  aria-current={on ? "page" : undefined}
                  className={`nav-link ${on ? "nav-link-active" : ""}`}
                >
                  <Icon size={18} strokeWidth={on ? 2.4 : 1.75} style={{ color, opacity: on ? 1 : 0.55 }} />
                  <span className="truncate">{label}</span>
                  {label === "inbox" ? badge : null}
                </Link>
              );
            })}
          </nav>
          {viewer.signedIn ? (
            <div className="mt-6">
              <SignOut />
            </div>
          ) : (
            <>
              <Link href="/join" className="btn btn-yellow mt-8">
                join
              </Link>
              <Link href="/login" className="btn btn-ghost mt-2">
                log in
              </Link>
            </>
          )}
          {viewer.needsSetup && (
            <Link href="/setup" className="mt-6 block text-sm" style={{ color: "var(--yellow)" }}>
              finish setup →
            </Link>
          )}
        </aside>
        <main className={clips ? "main-film main-clips min-w-0" : "main-column min-w-0 py-4 md:py-7"}>
          <div className={`mobile-brand md:hidden ${title.on ? "solid" : ""}`}>
            {inside ? (
              <Link href={parentOf(pathname)} className="top-icon bar-back" aria-label="Back" data-back>
                <ChevronLeft size={27} />
              </Link>
            ) : named === "work" ? (
              <WorkTabs />
            ) : named ? (
              <b className="bar-name">{named}</b>
            ) : you && (app || deep) ? (
              <span />
            ) : (
              <Link href="/" aria-label="UDG Basement home">
                <BrandLockup compact />
              </Link>
            )}
            {inside || you ? (
              <b className={`bar-title ${title.on ? "on" : ""}`} aria-hidden>
                {title.text}
              </b>
            ) : null}
            <div className="flex items-center gap-1">
              <Link href="/discover" className="top-icon" aria-label="Search" aria-current={pathname === "/discover" ? "page" : undefined}>
                <Search size={21} />
              </Link>
              {viewer.profile ? (
                <Link
                  href={inbox}
                  className="top-icon"
                  aria-label={waiting ? `Inbox, ${waiting} new` : "Inbox"}
                  aria-current={pathname === "/inbox" ? "page" : undefined}
                >
                  <Inbox size={21} />
                  {badge}
                </Link>
              ) : viewer.signedIn ? null : (
                <>
                  <Link href="/login" className="top-login">
                    log in
                  </Link>
                  <Link href="/join" className="btn btn-yellow top-join">
                    join
                  </Link>
                </>
              )}
            </div>
          </div>
          {!clips && !chat && <InstallApp />}
          {children}
          {going.to ? (
            <div className="tab-wait" aria-hidden>
              {going.to === "/clips" ? null : <Skeleton kind={going.to === "/" ? "shelves" : going.to === "/feedback" ? "player" : going.to === profileHref ? "you" : "rows"} />}
            </div>
          ) : null}
        </main>
        <aside className="right-rail hidden min-w-0">
          <div className="right-rail-inner">
            {viewer.profile ? (
              <Link href={`/profile/${viewer.profile.username}`} className="rail-card flex items-center gap-3">
                <Avatar profile={viewer.profile} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{viewer.profile.displayName}</p>
                  <p className="muted truncate text-xs">@{viewer.profile.username}</p>
                </div>
              </Link>
            ) : viewer.signedIn ? (
              <Link href="/setup" className="text-sm font-semibold" style={{ color: "var(--yellow)" }}>
                set up your account
              </Link>
            ) : null}
            {viewer.simulated && (
              <p className="muted mt-3 text-xs leading-5">Local preview. Not a real sign-in.</p>
            )}
          </div>
        </aside>
      </div>
      <PostMenu key={pathname} viewer={viewer} />
      <nav className="mobile-nav md:hidden" aria-label="Mobile navigation">
        <div className="nav-bar">
          <i
            className="nav-glide"
            style={{ transform: `translateX(${Math.max(0, at) * 100}%)`, opacity: at < 0 ? 0 : 1, ["--nav" as string]: tabs[Math.max(0, at)][2] }}
            aria-hidden
          />
          {tabs.map(([href, label, color, Icon], index) => (
            <Link
              key={label}
              href={href}
              // Each tab goes back to where it was left. In the app, swiping back doesn't go through the tabs.
              scroll={false}
              replace={app}
              aria-current={index === at ? "page" : undefined}
              className={`nav-btn ${index === at ? "on" : ""}`}
              style={{ ["--nav" as string]: color }}
              // A finger is down for about a tenth of a second before it counts as a tap. The page starts loading then.
              onPointerDown={() => pathname !== href && router.prefetch(href, { kind: "full" })}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey) return;
                if (pathname !== href) {
                  leaving("tab", app);
                  setGoing({ from: pathname, to: href });
                  return;
                }
                setGoing({ from: "", to: "" });
                // Tapping the tab you're on goes back to the top.
                event.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            >
              <Icon size={21} strokeWidth={index === at ? 2.4 : 1.9} />
              {/* The full name is too wide for a fifth of a phone. */}
              <span>{label === "money maker" ? "market" : label}</span>
            </Link>
          ))}
        </div>
      </nav>
      <MiniPlayer meId={viewer.profile?.id ?? null} />
    </div>
  );
}

/** The page's name shows up in the bar once the big one has scrolled away. */
function useBarTitle(pathname: string, on: boolean) {
  const [title, setTitle] = useState({ path: "", text: "", on: false });
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const look = () => {
      raf = 0;
      const head = document.querySelector<HTMLElement>("main h1");
      const bar = document.querySelector<HTMLElement>(".mobile-brand");
      const text = head?.textContent?.trim() ?? "";
      const past = pathname === "/inbox" || Boolean(head && bar && head.getBoundingClientRect().bottom < bar.getBoundingClientRect().bottom);
      setTitle((old) => (old.path === pathname && old.text === text && old.on === past ? old : { path: pathname, text, on: past }));
    };
    const soon = () => {
      raf ||= window.requestAnimationFrame(look);
    };
    soon();
    window.addEventListener("scroll", soon, { passive: true });
    return () => {
      window.removeEventListener("scroll", soon);
      window.cancelAnimationFrame(raf);
    };
  }, [pathname, on]);
  return title.path === pathname ? title : { text: "", on: false };
}

function pageKey(pathname: string) {
  if (pathname === "/") return "home";
  if (pathname.startsWith("/profile")) return "you";
  if (pathname.startsWith("/messages")) return "inbox";
  return pathname.split("/").filter(Boolean)[0] || "home";
}

/** The shape of the page that's on its way. */
export function Skeleton({ kind = "rows" }: { kind?: "shelves" | "rows" | "player" | "you" }) {
  return (
    <div className={`loading-page ${kind}`}>
      {kind === "shelves" ? (
        <>
          <div>
            <i className="tall" />
            <i className="tall" />
            <i className="tall" />
          </div>
          <div>
            <i className="square" />
            <i className="square" />
            <i className="square" />
          </div>
        </>
      ) : null}
      {kind === "you" ? <i className="round" /> : null}
      {kind === "player" ? <i className="wide" /> : null}
      {[0, 1, 2, 3, 4, 5].map((n) => (
        <p key={n}>
          <i />
          <span>
            <i />
            <i />
          </span>
        </p>
      ))}
    </div>
  );
}

/** Pages whose name says enough. Apps don't explain what each tab is. */
const SAID_ENOUGH = /^\/($|feedback|inbox|discover|shows|stats)/;

export function TopBar({ title, subtitle }: { title: string; subtitle: string }) {
  const app = useInApp();
  const pathname = usePathname();
  const quiet = app && SAID_ENOUGH.test(pathname);
  return (
    <header>
      <h1 className={`page-title ${quiet ? "alone" : ""} ${pathname === "/" || pathname === "/inbox" ? "said" : ""}`}>{title}</h1>
      {quiet ? null : (
        <p className="page-sub">
          <TintText text={subtitle} />
        </p>
      )}
    </header>
  );
}

export function SetupBanner({ needsSetup }: { needsSetup: boolean }) {
  const app = useInApp();
  if (!needsSetup) return null;
  return (
    <Link href="/setup" className="card mb-4 block">
      <p className="text-sm font-semibold">Finish setup</p>
      <p className="muted mt-1 text-sm">{app ? "Pick a name, then you can post." : "Name + how you get paid, then you can post."}</p>
    </Link>
  );
}

export function JoinBanner({ signedIn }: { signedIn: boolean }) {
  const app = useInApp();
  if (signedIn) return null;
  return (
    <div className="card mb-4">
      <p className="text-sm font-semibold">Join UDG</p>
      <p className="muted mt-1 text-sm">Make an account to post{app ? "" : ", sell,"} and leave feedback.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href="/join" className="btn btn-yellow">
          join
        </Link>
        <Link href="/login" className="btn btn-ghost">
          log in
        </Link>
      </div>
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="empty">
      <b>
        <TintText text={title} />
      </b>
      <p>
        <TintText text={hint} />
      </p>
    </div>
  );
}

const TINTS = ["#ff4d8d", "#bf5af2", "#64d2ff", "#ff9f0a", "#32d74b", "#ffd60a", "#ff6b4a", "#0a84ff"];

function TintText({ text }: { text: string }) {
  const parts = text.split(/(\s+)/);
  let word = 0;
  return parts.map((part, index) => {
    if (!part.trim()) return part;
    const n = word;
    word += 1;
    const paint = n % 3 === 1 || (word === 1 && text.trim().split(/\s+/).length === 1 && n === 0);
    if (!paint) return part;
    const color = TINTS[(text.length + n * 3) % TINTS.length];
    return (
      <span key={index} style={{ color }}>
        {part}
      </span>
    );
  });
}
