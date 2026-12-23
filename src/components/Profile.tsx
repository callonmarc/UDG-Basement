"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar, accentOf } from "./ui";
import { payoutLabel } from "@/lib/format";
import { SOCIALS } from "@/lib/media";
import type { Profile } from "@/lib/types";

export function ProfileHeader({
  user,
  me,
  following,
}: {
  user: Profile;
  me: Profile | null;
  following: boolean;
}) {
  const router = useRouter();
  const mine = me?.id === user.id;

  async function follow() {
    await fetch("/api/follow", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: user.username }),
    });
    router.refresh();
  }

  return (
    <section className="card overflow-hidden p-0">
      <div className="h-3 w-full" style={{ background: accentOf(user.avatarHue) }} />
      <div className="p-4 sm:p-5">
        <div className="flex items-end gap-3">
          <Avatar profile={user} size={72} />
          {mine ? (
            <Link href="/setup" className="btn btn-ghost ml-auto">
              edit
            </Link>
          ) : me ? (
            <button onClick={follow} className={`btn ml-auto ${following ? "btn-ghost" : "btn-red"}`}>
              {following ? "following" : "follow"}
            </button>
          ) : null}
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">{user.displayName}</h1>
        <p className="muted mt-1 text-sm">
          @{user.username} · {user.role}
          {user.location ? ` · ${user.location}` : ""}
        </p>
        {user.bio && <p className="mt-3 max-w-2xl text-sm leading-6">{user.bio}</p>}
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <b>
            {user.followers ?? 0} <span className="muted font-normal">followers</span>
          </b>
          <b>
            {user.following ?? 0} <span className="muted font-normal">following</span>
          </b>
        </div>
        {mine && (
          <p className="muted mt-3 text-xs">
            payouts: {payoutLabel(user.payoutMethod)}
            {user.payoutHandle ? ` · ${user.payoutHandle}` : ""}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {user.genres.map((g) => (
            <span key={g} className="muted text-xs">
              {g}
            </span>
          ))}
        </div>
        <SocialLinks profile={user} />
        {mine && (
          <div className="profile-links">
            <Link href="/beats">beats</Link>
            <Link href="/shows">shows</Link>
            <Link href="/discover">discover</Link>
            <Link href="/inbox">requests</Link>
          </div>
        )}
      </div>
    </section>
  );
}

function SocialLinks({ profile }: { profile: Profile }) {
  const items = SOCIALS.map((item) => {
    const href =
      item.id === "instagram"
        ? profile.instagram
        : item.id === "tiktok"
          ? profile.tiktok
          : item.id === "youtube"
            ? profile.youtube
            : item.id === "soundcloud"
              ? profile.soundcloud
              : profile.xUrl;
    return { ...item, href };
  }).filter((item) => item.href);
  if (!items.length) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {items.map((item) => (
        <a key={item.id} href={item.href} target="_blank" rel="noopener noreferrer" className="social-chip">
          {item.label}
        </a>
      ))}
    </div>
  );
}
