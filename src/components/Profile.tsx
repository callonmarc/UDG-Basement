"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar } from "./ui";
import { payoutLabel } from "@/lib/format";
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
    <section className="surface overflow-hidden">
      <div className="h-28 w-full" style={{ background: `linear-gradient(90deg, hsl(${user.avatarHue} 40% 18%), #121311)` }} />
      <div className="p-4 sm:p-5">
        <div className="-mt-12 flex items-end gap-3 sm:-mt-14">
          <Avatar profile={user} size={96} />
          {mine ? (
            <Link href="/setup" className="action-button ml-auto">
              Edit
            </Link>
          ) : me ? (
            <button onClick={follow} className="accent-button ml-auto min-h-10 px-4 text-sm font-black">
              {following ? "Following" : "Follow"}
            </button>
          ) : null}
        </div>
        <h1 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl">{user.displayName}</h1>
        <p className="mt-1 text-sm text-zinc-500">
          @{user.username} · {user.role}
          {user.location ? ` · ${user.location}` : ""}
        </p>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-zinc-300">{user.bio}</p>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <b>
            {(user.followers ?? 0).toLocaleString()} <span className="font-normal text-zinc-500">followers</span>
          </b>
          <b>
            {(user.following ?? 0).toLocaleString()} <span className="font-normal text-zinc-500">following</span>
          </b>
        </div>
        {mine && (
          <p className="mt-3 text-xs text-zinc-500">
            Payouts: {payoutLabel(user.payoutMethod)}
            {user.payoutHandle ? ` · ${user.payoutHandle}` : ""}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-1.5">
          {user.genres.map((g) => (
            <span key={g} className="bg-[#202126] px-2 py-1 text-[11px] text-zinc-400">
              {g}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
