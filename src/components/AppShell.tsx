"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AudioLines, CalendarDays, Compass, Drum, House, Mic, UserRound } from "lucide-react";
import type { Viewer } from "@/lib/types";
import { BrandLockup } from "./Logo";
import { InstallApp } from "./InstallApp";
import { SignOut } from "./SignOut";
import { Avatar } from "./ui";

const nav = [
  ["/", "home", "var(--red)", House],
  ["/feedback", "feedback", "var(--yellow)", AudioLines],
  ["/features", "features", "var(--orange)", Mic],
  ["/beats", "beats", "var(--green)", Drum],
  ["/shows", "shows", "var(--blue)", CalendarDays],
  ["/discover", "discover", "var(--orange)", Compass],
] as const;

function NavLinks({ mobile = false, viewer }: { mobile?: boolean; viewer: Viewer }) {
  const pathname = usePathname();
  const profileHref = viewer.profile ? `/profile/${viewer.profile.username}` : viewer.signedIn ? "/setup" : "/join";
  const extra = [[profileHref, "you", "var(--red)", UserRound] as const];
  const items = mobile ? ([nav[0], nav[1], nav[2], nav[3], extra[0]] as const) : ([...nav, extra[0]] as const);
  return (
    <>
      {items.map(([href, label, color, Icon]) => {
        const active =
          href === "/"
            ? pathname === "/"
            : href.startsWith("/profile/")
              ? pathname.startsWith("/profile/")
              : pathname.startsWith(href);
        return (
          <Link
            key={label}
            href={href}
            aria-current={active ? "page" : undefined}
            className={
              mobile
                ? `flex min-w-0 flex-col items-center gap-1 py-1.5 text-[11px] font-medium ${active ? "text-white" : "muted"}`
                : `nav-link ${active ? "nav-link-active" : ""}`
            }
          >
            <Icon size={mobile ? 16 : 18} strokeWidth={active ? 2.4 : 1.8} style={{ color, opacity: active ? 1 : 0.55 }} />
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </>
  );
}

export function AppShell({ children, viewer }: { children: React.ReactNode; viewer: Viewer }) {
  return (
    <div className="mobile-safe-bottom min-h-screen">
      <div className="grain" aria-hidden />
      <div className="site-grid">
        <aside className="left-rail hidden md:flex md:flex-col">
          <Link href="/" className="mb-8" aria-label="UDG Basement home">
            <BrandLockup />
          </Link>
          <nav className="flex flex-col" aria-label="Primary navigation">
            <NavLinks viewer={viewer} />
          </nav>
          <Link href={viewer.profile ? "/" : "/join"} className="btn btn-yellow mt-8">
            {viewer.profile ? "post" : "join"}
          </Link>
          {viewer.profile && (
            <Link href="/inbox" className="btn btn-ghost mt-2">
              requests
            </Link>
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
        <main className="main-column min-w-0 py-5 md:py-7">
          <div className="mobile-brand md:hidden">
            <Link href="/" aria-label="UDG Basement home">
              <BrandLockup />
            </Link>
            {viewer.profile ? (
              <Link href={`/profile/${viewer.profile.username}`} aria-label="Your profile">
                <Avatar profile={viewer.profile} size={32} />
              </Link>
            ) : (
              <Link href="/join" className="btn btn-yellow">
                join
              </Link>
            )}
          </div>
          <InstallApp />
          <div className="mb-4 flex flex-wrap gap-4 text-[12px] md:hidden">
            <Link href="/discover" className="muted hit">
              discover
            </Link>
            <Link href="/shows" className="muted hit">
              shows
            </Link>
            {viewer.signedIn ? (
              <>
                <Link href="/inbox" className="muted hit">
                  requests
                </Link>
                <Link href="/setup" className="muted hit">
                  account
                </Link>
              </>
            ) : (
              <>
                <Link href="/join" className="muted hit">
                  join
                </Link>
                <Link href="/login" className="muted hit">
                  log in
                </Link>
              </>
            )}
          </div>
          {children}
        </main>
        <aside className="right-rail hidden min-w-0">
          <div className="right-rail-inner">
            <p className="stamp">in the room</p>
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
            ) : (
              <div className="rail-card">
                <Link href="/join" className="text-sm font-semibold" style={{ color: "var(--yellow)" }}>
                  join
                </Link>
                <span className="muted text-sm"> / </span>
                <Link href="/login" className="text-sm font-semibold">
                  log in
                </Link>
              </div>
            )}
            {viewer.simulated && (
              <p className="muted mt-3 text-xs leading-5">Local preview. Not a real sign-in.</p>
            )}
          </div>
        </aside>
      </div>
      <nav
        className="mobile-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--line)] bg-black px-1 pb-[max(.45rem,env(safe-area-inset-bottom))] pt-1 md:hidden"
        aria-label="Mobile navigation"
      >
        <NavLinks mobile viewer={viewer} />
      </nav>
    </div>
  );
}

export function TopBar({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header>
      <span className="kicker">downstairs</span>
      <h1 className="page-title">{title}</h1>
      <p className="page-sub">{subtitle}</p>
    </header>
  );
}

export function SetupBanner({ needsSetup }: { needsSetup: boolean }) {
  if (!needsSetup) return null;
  return (
    <Link href="/setup" className="card mb-5 block" style={{ borderColor: "var(--yellow)" }}>
      <p className="stamp" style={{ color: "var(--yellow)" }}>not on the list yet</p>
      <p className="text-sm font-semibold">Finish setup</p>
      <p className="muted mt-1 text-sm">Name + how you get paid, then you can post.</p>
    </Link>
  );
}

export function JoinBanner({ signedIn }: { signedIn: boolean }) {
  if (signedIn) return null;
  return (
    <div className="card mb-5" style={{ borderColor: "var(--yellow)" }}>
      <p className="stamp" style={{ color: "var(--yellow)" }}>guest list</p>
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
      <p className="stamp">empty room</p>
      <b>{title}</b>
      <p>{hint}</p>
    </div>
  );
}
