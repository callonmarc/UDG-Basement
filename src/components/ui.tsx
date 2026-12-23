"use client";

import Link from "next/link";
import { useState } from "react";
import { initials } from "@/lib/format";
import type { Profile } from "@/lib/types";

const ACCENTS = ["#ff3b30", "#0a84ff", "#ff9f0a", "#32d74b", "#ffd60a"];

export function accentOf(hue: number) {
  return ACCENTS[Math.abs(hue) % ACCENTS.length];
}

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
          border: "1px solid #fff",
          boxShadow: `inset 0 -3px 0 ${accent}`,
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
        fontSize: size * 0.32,
        background: "#000",
        color: "#fff",
        border: "1px solid #fff",
        boxShadow: `inset 0 -3px 0 ${accent}`,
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

export function ErrorNote({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p className="mt-3 text-sm font-medium" style={{ color: "var(--red)" }}>
      {children}
    </p>
  );
}
