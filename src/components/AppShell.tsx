"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { AudioLines, CalendarDays, Clapperboard, Compass, Drum, House, MessageCircle, Menu, Mic, Plus, UserRound } from "lucide-react";
import type { Viewer } from "@/lib/types";
import { useUnread } from "@/lib/unread";
import { BrandLockup } from "./Logo";
import { InstallApp } from "./InstallApp";
import { MiniPlayer } from "./MiniPlayer";
import { SignOut } from "./SignOut";
import { Avatar } from "./ui";

const nav = [
  ["/", "home", "#ff4d8d", House],
  ["/clips", "clips", "#ff9f0a", Clapperboard],
  ["/feedback", "feedback", "#64d2ff", AudioLines],
  ["/features", "features", "#bf5af2", Mic],
  ["/beats", "beats", "#32d74b", Drum],
  ["/shows", "shows", "#0a84ff", CalendarDays],
  ["/discover", "discover", "#ff6b4a", Compass],
] as const;

function isActive(href: string, pathname: string) {
  if (href === "/") return pathname === "/";
  if (href.startsWith("/profile/")) return pathname.startsWith("/profile/");
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ mobile = false, viewer }: { mobile?: boolean; viewer: Viewer }) {
  const pathname = usePathname();
  const profileHref = viewer.profile ? `/profile/${viewer.profile.username}` : viewer.signedIn ? "/setup" : "/join";
  const extra = [[profileHref, "you", "#ffd60a", UserRound] as const];
  const items = mobile
    ? ([
        ["/", "home", "#ff4d8d", House],
        ["/clips", "clips", "#ff9f0a", Clapperboard],
        ["/features", "features", "#bf5af2", Mic],
        ["/feedback", "feedback", "#64d2ff", AudioLines],
        extra[0],
      ] as const)
    : ([...nav, extra[0]] as const);

  if (mobile) {
    const studio = viewer.profile ? "/studio" : "/join";
    return (
      <>
        {items.slice(0, 2).map(([href, label, color, Icon]) => (
          <Link
            key={label}
            href={href}
            aria-current={isActive(href, pathname) ? "page" : undefined}
            className={`nav-btn ${isActive(href, pathname) ? "on" : ""}`}
            style={{ ["--nav" as string]: color }}
          >
            <Icon size={18} strokeWidth={isActive(href, pathname) ? 2.4 : 1.9} />
            <span className="truncate">{label}</span>
          </Link>
        ))}
        <Link href={studio} className="nav-plus" aria-label="Record a clip" aria-current={pathname === "/studio" ? "page" : undefined}>
          <Plus size={26} strokeWidth={2.4} />
        </Link>
        {items.slice(2).map(([href, label, color, Icon]) => (
          <Link
            key={label}
            href={href}
            aria-current={isActive(href, pathname) ? "page" : undefined}
            className={`nav-btn ${isActive(href, pathname) ? "on" : ""}`}
            style={{ ["--nav" as string]: color }}
          >
            <Icon size={18} strokeWidth={isActive(href, pathname) ? 2.4 : 1.9} />
            <span className="truncate">{label}</span>
          </Link>
        ))}
      </>
    );
  }

  return (
    <>
      {items.map(([href, label, color, Icon]) => (
        <Link
          key={label}
          href={href}
          aria-current={isActive(href, pathname) ? "page" : undefined}
          className={`nav-link ${isActive(href, pathname) ? "nav-link-active" : ""}`}
        >
          <Icon size={18} strokeWidth={isActive(href, pathname) ? 2.4 : 1.75} style={{ color, opacity: isActive(href, pathname) ? 1 : 0.55 }} />
          <span className="truncate">{label}</span>
        </Link>
      ))}
    </>
  );
}

export function AppShell({ children, viewer }: { children: React.ReactNode; viewer: Viewer }) {
  const pathname = usePathname();
  const router = useRouter();
  const unread = useUnread(Boolean(viewer.profile));
  const waiting = unread.requests + unread.messages;
  // Open the side that has something new.
  const inbox = unread.messages && !unread.requests ? "/inbox?tab=messages" : "/inbox";
  const studio = pathname === "/studio";
  const clips = pathname === "/clips";
  const film = clips || studio;
  const page = pageKey(pathname);
  const swipe = useRef<{ x: number; y: number; axis: "h" | "v" | null; nav: boolean } | null>(null);
  const swiped = useRef(false);
  const profileHref = viewer.profile ? `/profile/${viewer.profile.username}` : viewer.signedIn ? "/setup" : "/join";
  const tabs = ["/", "/clips", "/features", "/feedback", profileHref];
  useEffect(() => {
    document.querySelectorAll("details.more-menu[open]").forEach((menu) => menu.removeAttribute("open"));
  }, [pathname]);
  useEffect(() => {
    if (studio) return;
    tabs.forEach((href) => router.prefetch(href));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studio, profileHref, router]);

  function tabIndex() {
    if (pathname === "/") return 0;
    if (pathname === "/clips") return 1;
    if (pathname === "/features") return 2;
    if (pathname === "/feedback") return 3;
    if (pathname.startsWith("/profile") || pathname === "/setup" || pathname === "/join") return 4;
    return -1;
  }

  function swipeNav(delta: number) {
    const index = tabIndex();
    if (index < 0) return;
    const next = tabs[index + delta];
    if (!next || next === pathname) return;
    router.push(next);
  }

  function onSwipeStart(event: React.PointerEvent) {
    if (studio || window.matchMedia("(min-width: 768px)").matches) return;
    if ((event.target as HTMLElement).closest("input, textarea, select, .take-trim, .fx-timeline, .clip-track, .mini-player")) return;
    const nav = event.currentTarget instanceof HTMLElement && event.currentTarget.classList.contains("mobile-nav");
    swipe.current = { x: event.clientX, y: event.clientY, axis: null, nav };
    swiped.current = false;
  }

  function onSwipeMove(event: React.PointerEvent) {
    const start = swipe.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.axis && Math.hypot(dx, dy) > 12) {
      start.axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? "h" : "v";
      // Taking hold of the pointer any sooner swallows plain clicks on the tabs.
      if (start.nav && start.axis === "h" && event.currentTarget instanceof HTMLElement) {
        event.currentTarget.setPointerCapture(event.pointerId);
      }
    }
  }

  function onSwipeEnd(event: React.PointerEvent) {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.axis !== "h") return;
    const dx = event.clientX - start.x;
    const need = start.nav ? 28 : 56;
    if (Math.abs(dx) < need) return;
    swiped.current = true;
    swipeNav(dx < 0 ? 1 : -1);
  }
  if (studio) {
    return (
      <div className="min-h-screen bg-black">
        {children}
        <MiniPlayer />
      </div>
    );
  }
  return (
    <div
      className={`min-h-screen page-${page} ${film ? "" : "mobile-safe-bottom"}`}
      onPointerDown={onSwipeStart}
      onPointerMove={onSwipeMove}
      onPointerUp={onSwipeEnd}
      onPointerCancel={() => {
        swipe.current = null;
      }}
    >
      <div className="site-grid">
        <aside className="left-rail hidden md:flex md:flex-col">
          <Link href="/" className="mb-8" aria-label="UDG Basement home">
            <BrandLockup />
          </Link>
          <nav className="flex flex-col" aria-label="Primary navigation">
            <NavLinks viewer={viewer} />
          </nav>
          <Link href={viewer.profile ? "/studio" : "/join"} className="btn btn-yellow mt-8">
            {viewer.profile ? "record" : "join"}
          </Link>
          {viewer.profile && (
            <>
              <Link href="/activity" className="btn btn-ghost mt-2">
                activity
              </Link>
              <Link href={inbox} className="btn btn-ghost mt-2">
                requests
                {waiting ? <b className="unread-count">{waiting > 9 ? "9+" : waiting}</b> : null}
              </Link>
            </>
          )}
          {viewer.signedIn ? (
            <div className="mt-2 hidden md:block">
              <SignOut />
            </div>
          ) : (
            <Link href="/login" className="btn btn-ghost mt-2">
              log in
            </Link>
          )}
          {viewer.needsSetup && (
            <Link href="/setup" className="mt-6 block text-sm" style={{ color: "var(--yellow)" }}>
              finish setup →
            </Link>
          )}
        </aside>
        <main className={clips ? "main-film main-clips min-w-0" : film ? "main-film min-w-0" : "main-column min-w-0 py-4 md:py-7"}>
          {!studio && (
          <div className="mobile-brand md:hidden">
            <Link href="/" aria-label="UDG Basement home">
              <BrandLockup compact />
            </Link>
            <div className="flex items-center gap-1">
              {viewer.profile ? (
                <Link
                  href={inbox}
                  className="inbox-btn"
                  aria-label={waiting ? `Requests and messages, ${waiting} new` : "Requests and messages"}
                >
                  <MessageCircle size={21} />
                  {waiting ? <b className="unread-count">{waiting > 9 ? "9+" : waiting}</b> : null}
                </Link>
              ) : null}
              <details className="more-menu">
                <summary aria-label="More">
                  <Menu size={20} />
                </summary>
                <button
                  type="button"
                  className="more-backdrop"
                  aria-label="Close menu"
                  onClick={(event) => event.currentTarget.parentElement?.removeAttribute("open")}
                />
                <div
                  className="more-panel"
                  onClick={(event) => {
                    if ((event.target as HTMLElement).closest("a")) {
                      event.currentTarget.parentElement?.removeAttribute("open");
                    }
                  }}
                >
                  <Link href="/beats">beats</Link>
                  <Link href="/discover">discover</Link>
                  <Link href="/shows">shows</Link>
                  {viewer.signedIn ? (
                    <>
                      <Link href="/activity">activity</Link>
                      <Link href="/inbox">requests</Link>
                      <Link href="/setup">account</Link>
                      {viewer.isAdmin ? <Link href="/admin">admin</Link> : null}
                    </>
                  ) : (
                    <>
                      <Link href="/join">join</Link>
                      <Link href="/login">log in</Link>
                    </>
                  )}
                </div>
              </details>
              {viewer.profile ? (
                <Link href={`/profile/${viewer.profile.username}`} aria-label="Your profile">
                  <Avatar profile={viewer.profile} size={30} />
                </Link>
              ) : (
                <Link href="/join" className="btn btn-yellow" style={{ minHeight: "2.1rem", padding: ".3rem .7rem" }}>
                  join
                </Link>
              )}
            </div>
          </div>
          )}
          {!film && <InstallApp />}
          {children}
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
      <nav
        className={`mobile-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-[var(--line)] px-0.5 pb-[max(.45rem,env(safe-area-inset-bottom))] pt-1 md:hidden ${pathname === "/studio" ? "hidden" : ""}`}
        aria-label="Mobile navigation"
        onPointerDown={(event) => {
          event.stopPropagation();
          onSwipeStart(event);
        }}
        onPointerMove={(event) => {
          event.stopPropagation();
          onSwipeMove(event);
        }}
        onPointerUp={(event) => {
          event.stopPropagation();
          onSwipeEnd(event);
        }}
        onPointerCancel={() => {
          swipe.current = null;
        }}
        onClickCapture={(event) => {
          if (!swiped.current) return;
          event.preventDefault();
          event.stopPropagation();
          swiped.current = false;
        }}
      >
        <NavLinks mobile viewer={viewer} />
      </nav>
      <MiniPlayer />
    </div>
  );
}

function pageKey(pathname: string) {
  if (pathname === "/") return "home";
  if (pathname.startsWith("/profile")) return "you";
  return pathname.split("/").filter(Boolean)[0] || "home";
}

export function TopBar({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header>
      <h1 className="page-title">{title}</h1>
      <p className="page-sub">
        <TintText text={subtitle} />
      </p>
    </header>
  );
}

export function SetupBanner({ needsSetup }: { needsSetup: boolean }) {
  if (!needsSetup) return null;
  return (
    <Link href="/setup" className="card mb-4 block">
      <p className="text-sm font-semibold">Finish setup</p>
      <p className="muted mt-1 text-sm">Name + how you get paid, then you can post.</p>
    </Link>
  );
}

export function JoinBanner({ signedIn }: { signedIn: boolean }) {
  if (signedIn) return null;
  return (
    <div className="card mb-4">
      <p className="text-sm font-semibold">Join UDG</p>
      <p className="muted mt-1 text-sm">Make an account to post, sell, and leave feedback.</p>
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
