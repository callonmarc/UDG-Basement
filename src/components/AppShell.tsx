"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Disc3, Home, Inbox, Mic2, Music2, Radio, Ticket, User } from "lucide-react";
import type { Viewer } from "@/lib/types";
import { Avatar } from "./ui";

const nav = [
  ["/", "Home", Home],
  ["/feedback", "Feedback", Radio],
  ["/features", "Features", Mic2],
  ["/beats", "Beats", Disc3],
  ["/shows", "Shows", Ticket],
  ["/discover", "Discover", Compass],
] as const;

function NavLinks({ mobile = false, viewer }: { mobile?: boolean; viewer: Viewer }) {
  const pathname = usePathname();
  const profileHref = viewer.profile ? `/profile/${viewer.profile.username}` : "/setup";
  const extra = [[profileHref, "Profile", User] as const];
  const items = mobile
    ? ([nav[0], nav[1], nav[2], nav[3], extra[0]] as const)
    : ([...nav, extra[0]] as const);
  return (
    <>
      {items.map(([href, label, Icon]) => {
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
                ? `flex min-w-0 flex-col items-center gap-1 py-1.5 text-[10px] font-bold uppercase tracking-wide transition ${active ? "text-neon" : "text-zinc-500"}`
                : `nav-link ${active ? "nav-link-active" : ""}`
            }
          >
            <Icon size={mobile ? 20 : 19} strokeWidth={active ? 2.4 : 2} />
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </>
  );
}

export function AppShell({ children, viewer }: { children: React.ReactNode; viewer: Viewer }) {
  return (
    <div className="app-background mobile-safe-bottom min-h-screen">
      <div className="site-grid">
        <aside className="left-rail hidden md:flex md:flex-col">
          <Link href="/" className="brand-mark mb-9 flex items-center gap-3" aria-label="UDG Basement home">
            <span className="grid h-10 w-10 place-items-center border-2 border-neon bg-neon text-black">
              <Music2 size={21} />
            </span>
            <span className="leading-none">
              <span className="brand-type block text-xl text-white">UDG</span>
              <span className="block text-[10px] font-black uppercase tracking-[.28em] text-zinc-500">Basement</span>
            </span>
          </Link>
          <nav className="space-y-1" aria-label="Primary navigation">
            <NavLinks viewer={viewer} />
          </nav>
          <Link href="/" className="accent-button mt-6 grid min-h-11 place-items-center px-4 text-sm font-black uppercase tracking-wide">
            Post a drop
          </Link>
          {viewer.profile && (
            <Link href="/inbox" className="action-button mt-3">
              <Inbox size={16} /> Requests
            </Link>
          )}
          {viewer.needsSetup && (
            <Link href="/setup" className="scene-note mt-4 block">
              <p className="eyebrow">Finish setup</p>
              <p className="mt-2 text-sm font-bold leading-5 text-zinc-200">Name, handle, how you get paid.</p>
            </Link>
          )}
          <div className="scene-note mt-auto">
            <p className="eyebrow">The room</p>
            <p className="mt-2 text-sm font-bold leading-5 text-zinc-200">Listen 20s. Say something real. Then post yours.</p>
            <p className="mt-1 text-xs leading-5 text-zinc-500">Features · free opens · beats · talk</p>
          </div>
        </aside>
        <main className="main-column min-w-0 py-5 md:py-7">
          <div className="mb-4 flex flex-wrap gap-3 text-[11px] font-black uppercase tracking-wide md:hidden">
            <Link href="/discover" className="text-zinc-400 hover:text-neon">
              Discover
            </Link>
            <Link href="/shows" className="text-zinc-400 hover:text-neon">
              Shows
            </Link>
            <Link href="/inbox" className="text-zinc-400 hover:text-neon">
              Requests
            </Link>
            <Link href="/setup" className="text-zinc-400 hover:text-neon">
              Account
            </Link>
          </div>
          {children}
        </main>
        <aside className="right-rail hidden min-w-0">
          <div className="right-rail-inner surface p-4">
            {viewer.profile ? (
              <Link href={`/profile/${viewer.profile.username}`} className="flex items-center gap-3">
                <Avatar profile={viewer.profile} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{viewer.profile.displayName}</p>
                  <p className="truncate text-xs text-zinc-500">@{viewer.profile.username}</p>
                </div>
              </Link>
            ) : (
              <Link href="/setup" className="text-sm font-bold text-neon">
                Set up your account
              </Link>
            )}
            {viewer.simulated && (
              <p className="mt-3 text-xs leading-5 text-zinc-500">
                Local preview uses a simulated viewer, not a real sign-in.
              </p>
            )}
            <div className="mt-6">
              <h2 className="display-heading text-lg text-white">How it works</h2>
              <ol className="mt-3 space-y-3 text-sm leading-5 text-zinc-400">
                <li>1. Talk or drop a triller on the wall.</li>
                <li>2. Sell a feature or post a free open.</li>
                <li>3. Put beats up paid or free.</li>
                <li>4. Feedback: 20 seconds, then a take, then another song.</li>
                <li>5. Shows when the room is loud enough.</li>
              </ol>
            </div>
          </div>
        </aside>
      </div>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[#34352f] bg-[#10110f] px-1 pb-[max(.45rem,env(safe-area-inset-bottom))] pt-1 md:hidden"
        aria-label="Mobile navigation"
      >
        <NavLinks mobile viewer={viewer} />
      </nav>
    </div>
  );
}

export function TopBar({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <header className="mb-7">
      <p className="eyebrow mb-1">UDG Basement / underground board</p>
      <h1 className="display-heading text-4xl text-white md:text-5xl">{title}</h1>
      <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-400 md:text-base">{subtitle}</p>
    </header>
  );
}

export function SetupBanner({ needsSetup }: { needsSetup: boolean }) {
  if (!needsSetup) return null;
  return (
    <Link href="/setup" className="mb-5 block border border-neon bg-[#1b1d16] p-4">
      <p className="text-sm font-black uppercase tracking-wide text-neon">Finish your setup</p>
      <p className="mt-1 text-sm text-zinc-300">Pick a name and how you get paid before you post or sell.</p>
    </Link>
  );
}
