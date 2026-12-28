"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { rip } from "@/lib/paper";
import { accentOf, initials, timeAgo } from "@/lib/format";
import type { Profile } from "@/lib/types";

export function Avatar({
  profile,
  size = 40,
}: {
  profile: Pick<Profile, "displayName" | "avatarHue" | "avatarUrl">;
  size?: number;
}) {
  const accent = accentOf(profile.avatarHue);
  const [broken, setBroken] = useState(false);
  if (profile.avatarUrl && !broken) {
    return (
      <img
        src={profile.avatarUrl}
        alt=""
        width={size}
        height={size}
        className="shrink-0 object-cover"
        onError={() => setBroken(true)}
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
        }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center font-semibold uppercase"
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        fontSize: size * 0.36,
        background: accent,
        color: accent === "#ffd60a" || accent === "#32d74b" || accent === "#ff9f0a" ? "#000" : "#fff",
      }}
      aria-hidden
    >
      {initials(profile.displayName)}
    </span>
  );
}

export function NameLink({ profile }: { profile: Pick<Profile, "username" | "displayName"> }) {
  return (
    <Link href={`/profile/${profile.username}`} className="hit truncate font-semibold">
      {profile.displayName}
    </Link>
  );
}

/** "2m ago". It can tick over while a page loads, which is fine. */
export function Ago({ at }: { at: string }) {
  return <span suppressHydrationWarning>{timeAgo(at)}</span>;
}

const still = () => () => undefined;

/** A date in the time of whoever is looking. The server doesn't know that, so it says UTC until the page wakes up. */
export function When({ at }: { at: string }) {
  const here = useSyncExternalStore(still, () => true, () => false);
  return new Date(at).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: here ? undefined : "UTC",
  });
}

/** The month over the day, like a tear-off calendar. */
export function ShowDay({ at }: { at: string }) {
  const here = useSyncExternalStore(still, () => true, () => false);
  const timeZone = here ? undefined : "UTC";
  const date = new Date(at);
  return (
    <i className="show-day" aria-hidden>
      <small>{date.toLocaleString("en-US", { month: "short", timeZone })}</small>
      <b>{date.toLocaleString("en-US", { day: "numeric", timeZone })}</b>
    </i>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="mt-3 text-sm font-medium" style={{ color: "var(--red)" }}>
      {children}
    </p>
  );
}

export function OwnerDelete({ href, compact = false, onGone }: { href: string; compact?: boolean; /** For a page that's all about the thing that went. */ onGone?: () => void }) {
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function go(event: React.MouseEvent<HTMLButtonElement>) {
    if (busy) return;
    setBusy(true);
    const slide = event.currentTarget.closest<HTMLElement>(".clip-slide");
    const putBack = rip(slide ?? event.currentTarget.closest("article"), !slide);
    const ok = await fetch(href, { method: "DELETE" }).then((res) => res.ok, () => false);
    setBusy(false);
    if (!ok) {
      putBack();
      setAsk(false);
      return;
    }
    if (onGone) onGone();
    else router.refresh();
  }

  if (!ask) {
    return (
      <button type="button" className="owner-del" onClick={() => setAsk(true)} aria-label="Delete">
        {compact ? "•••" : "delete"}
      </button>
    );
  }

  return (
    <span className="owner-del-ask">
      <button type="button" onClick={go} disabled={busy}>
        <span>{busy ? "…" : "yes"}</span>
      </button>
      <button type="button" onClick={() => setAsk(false)}>
        <span>no</span>
      </button>
    </span>
  );
}
