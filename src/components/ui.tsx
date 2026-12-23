"use client";

import Link from "next/link";
import { initials } from "@/lib/format";
import type { Profile } from "@/lib/types";

export function Avatar({
  profile,
  size = 44,
}: {
  profile: Pick<Profile, "displayName" | "avatarHue">;
  size?: number;
}) {
  return (
    <span
      className="grid shrink-0 place-items-center font-black uppercase"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.34,
        background: `hsl(${profile.avatarHue} 55% 16%)`,
        color: `hsl(${profile.avatarHue} 80% 72%)`,
        border: `1px solid hsl(${profile.avatarHue} 40% 32%)`,
      }}
      aria-hidden
    >
      {initials(profile.displayName)}
    </span>
  );
}

export function NameLink({ profile }: { profile: Pick<Profile, "username" | "displayName"> }) {
  return (
    <Link href={`/profile/${profile.username}`} className="truncate font-bold text-zinc-100 hover:text-neon">
      {profile.displayName}
    </Link>
  );
}

export function ErrorNote({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return <p className="mt-3 text-sm font-semibold text-red-300">{children}</p>;
}
