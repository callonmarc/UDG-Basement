"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowRight, Drum, Handshake, MapPin, MessageCircle, Settings, ShieldCheck } from "lucide-react";
import { coverStyle } from "./Cover";
import { Roll } from "./Roll";
import { BlockButton, PersonMenu } from "./Block";
import { ShareButton } from "./ShareButton";
import { SocialLogo, socialColor } from "./SocialLogo";
import { Avatar } from "./ui";
import { stamp, unstamp } from "@/lib/paper";
import { payoutLabel } from "@/lib/format";
import { SOCIALS, type SocialId } from "@/lib/media";
import type { Profile } from "@/lib/types";
import { useInApp } from "./InApp";

const socialHref = (user: Profile, id: SocialId) => (id === "x_url" ? user.xUrl : user[id]);

export function ProfileHeader({
  user,
  me,
  following: before,
  posts,
  isAdmin = false,
  reports = 0,
  blocked = false,
}: {
  user: Profile;
  me: Profile | null;
  following: boolean;
  /** Already worded, since only so many posts get loaded. */
  posts: string;
  isAdmin?: boolean;
  /** Waiting on the admin. */
  reports?: number;
  /** You blocked them. */
  blocked?: boolean;
}) {
  const router = useRouter();
  const app = useInApp();
  const mine = me?.id === user.id;
  const [sent, setSent] = useState("");
  const socials = SOCIALS.flatMap((item) => {
    const href = socialHref(user, item.id);
    return href ? [{ ...item, href }] : [];
  });

  const [following, setFollowing] = useState(before);
  const [told, setTold] = useState(before);
  if (told !== before) {
    setTold(before);
    setFollowing(before);
  }
  const followButton = useRef<HTMLButtonElement>(null);
  const asking = useRef(false);

  async function follow() {
    if (asking.current) return;
    asking.current = true;
    setFollowing(!following);
    if (following) unstamp(followButton.current);
    else stamp(followButton.current);
    const ok = await fetch("/api/follow", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: user.username }),
    }).then((res) => res.ok, () => false);
    asking.current = false;
    if (!ok) {
      setFollowing(following);
      unstamp(followButton.current);
      return;
    }
    router.refresh();
  }

  async function collab(kind: "collab" | "beat") {
    const res = await fetch("/api/collab", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: user.username, kind }),
    });
    setSent(!res.ok ? "that didn't send. try again." : kind === "beat" ? "beat request sent" : "collab request sent");
  }

  return (
    <section className="you">
      {user.bannerUrl ? (
        <img src={user.bannerUrl} alt="" className="you-banner" />
      ) : (
        <div className="you-banner cover-wide" style={coverStyle(user.id)} />
      )}
      <div className="you-top">
        <span className="you-pic">
          <Avatar profile={user} size={92} />
        </span>
        <div className="you-corner">
          {mine && isAdmin ? (
            <Link href="/admin" className="you-round" aria-label={reports ? `admin, ${reports} reports` : "admin"}>
              <ShieldCheck size={18} />
              {reports ? <b className="you-count">{reports}</b> : null}
            </Link>
          ) : null}
          <ShareButton path={`/profile/${user.username}`} title={`${user.displayName} on UDG`} className="you-round" />
          {me && !mine && !blocked ? (
            <PersonMenu id={user.id} who={user} />
          ) : null}
          {mine ? (
            <Link href="/setup" className="btn btn-ghost">
              <Settings size={16} /> <span>settings</span>
            </Link>
          ) : me && blocked ? (
            <BlockButton who={user} on={false} className="btn btn-ghost">
              <span>unblock</span>
            </BlockButton>
          ) : me ? (
            <button ref={followButton} onClick={follow} className={`btn ${following ? "btn-ghost" : "btn-yellow"}`}>
              <span>{following ? "following" : "follow"}</span>
            </button>
          ) : null}
        </div>
      </div>

      <h1>{user.displayName}</h1>
      <p className="you-line">
        <span className="muted">@{user.username}</span>
        <span className="you-role">{user.role}</span>
        {user.location ? (
          <span className="muted">
            <MapPin size={13} aria-hidden /> {user.location}
          </span>
        ) : null}
      </p>
      {user.bio ? <p className="you-bio">{user.bio}</p> : null}
      {user.genres.length ? (
        <p className="you-genres">
          {user.genres.map((genre, i) => (
            <span key={`${genre}-${i}`}>{genre}</span>
          ))}
        </p>
      ) : null}

      <dl className="you-stats">
        <div>
          <dd>{posts}</dd>
          <dt>posts</dt>
        </div>
        <div>
          <dd>
            <Roll value={user.followers ?? 0} />
          </dd>
          <dt>followers</dt>
        </div>
        <div>
          <dd>{user.following ?? 0}</dd>
          <dt>following</dt>
        </div>
      </dl>

      {socials.length ? (
        <div className="you-socials">
          {socials.map((item) => (
            <a
              key={item.id}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={item.label}
              title={item.label}
              style={{ ["--brand" as string]: socialColor(item.id) }}
            >
              <SocialLogo id={item.id} />
            </a>
          ))}
        </div>
      ) : null}

      {blocked ? <p className="muted mt-4 text-sm">you blocked {user.displayName}. you don&apos;t see each other&apos;s stuff.</p> : null}
      {!mine && me && !blocked ? (
        <>
          <div className="you-actions">
            <Link href={`/messages/${user.username}`}>
              <MessageCircle size={18} aria-hidden /> <span>message</span>
            </Link>
            <button type="button" onClick={() => void collab("collab")}>
              <Handshake size={18} aria-hidden /> <span>collab</span>
            </button>
            <button type="button" onClick={() => void collab("beat")}>
              <Drum size={18} aria-hidden /> <span>ask for a beat</span>
            </button>
          </div>
          {sent ? (
            <p className="muted mt-2 text-xs" role="status">
              {sent}
            </p>
          ) : null}
        </>
      ) : null}
      {mine ? (
        <>
          {app ? null : <p className="muted you-pay">
            you get paid by {payoutLabel(user.payoutMethod)}
            {user.payoutHandle ? ` · ${user.payoutHandle}` : ""}
          </p>}
          <FinishPage user={user} />
        </>
      ) : null}
    </section>
  );
}

/** What's still missing from your own page. Gone once it's all there. */
function FinishPage({ user }: { user: Profile }) {
  const parts: [string, boolean][] = [
    ["a picture", Boolean(user.avatarUrl)],
    ["a banner", Boolean(user.bannerUrl)],
    ["a bio", Boolean(user.bio)],
    ["your genres", user.genres.length > 0],
    ["your socials", SOCIALS.some((item) => socialHref(user, item.id))],
  ];
  const left = parts.filter(([, done]) => !done).map(([name]) => name);
  if (!left.length) return null;
  const done = parts.length - left.length;
  return (
    <Link href="/setup" className="you-finish">
      <span>
        <b>finish your page</b>
        <small>add {left.length > 1 ? `${left.slice(0, -1).join(", ")} and ${left.at(-1)}` : left[0]}</small>
        <i aria-hidden>
          <i style={{ width: `${(done / parts.length) * 100}%` }} />
        </i>
      </span>
      <ArrowRight size={18} aria-hidden />
    </Link>
  );
}
