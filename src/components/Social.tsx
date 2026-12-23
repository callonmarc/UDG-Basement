"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClipEmbed } from "./ClipEmbed";
import { Avatar, ErrorNote, NameLink } from "./ui";
import { timeAgo } from "@/lib/format";
import type { Post, Profile } from "@/lib/types";

export function PostComposer({ me }: { me: Profile }) {
  const router = useRouter();
  const [kind, setKind] = useState<"talk" | "triller">("talk");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const res = await fetch("/api/posts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        body: data.get("body"),
        kind,
        clipUrl: data.get("clipUrl"),
      }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not post.");
      return;
    }
    form.reset();
    setKind("talk");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card" aria-label="Create a post">
      <div className="flex gap-3">
        <Avatar profile={me} />
        <textarea name="body" required rows={3} placeholder="what's going on" className="grow" />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setKind("talk")}
          className={`btn btn-ghost ${kind === "talk" ? "on-blue" : ""}`}
        >
          talk
        </button>
        <button
          type="button"
          onClick={() => setKind("triller")}
          className={`btn btn-ghost ${kind === "triller" ? "on-orange" : ""}`}
        >
          triller
        </button>
        <button disabled={busy} className="btn btn-yellow ml-auto">
          {busy ? "…" : "post"}
        </button>
      </div>
      {kind === "triller" && (
        <input name="clipUrl" required placeholder="youtube / video / audio url" className="mt-3" />
      )}
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

export function PostCard({ post, me }: { post: Post; me: Profile | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [liked, setLiked] = useState(post.liked);
  const [likes, setLikes] = useState(post.likeCount);

  async function like() {
    if (!me) return;
    const res = await fetch(`/api/posts/${post.id}/like`, { method: "POST" });
    if (!res.ok) return;
    const data = await res.json();
    setLiked(data.liked);
    setLikes((n) => n + (data.liked ? 1 : -1));
  }

  async function comment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!me) return;
    const form = event.currentTarget;
    const body = new FormData(form).get("body");
    const res = await fetch(`/api/posts/${post.id}/comments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body }),
    });
    if (res.ok) {
      form.reset();
      router.refresh();
    }
  }

  return (
    <article className="card card-live">
      <div className="flex gap-3">
        <Avatar profile={post.author} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start gap-2">
            <div className="min-w-0">
              <NameLink profile={post.author} />
              <p className="muted truncate text-xs">
                @{post.author.username} · {post.author.role} · {timeAgo(post.createdAt)}
              </p>
            </div>
            {post.kind === "triller" && <span className="tag tag-orange ml-auto">triller</span>}
          </div>
          <p className="mt-3 whitespace-pre-line text-[15px] leading-6">{post.body}</p>
          {post.clipUrl && <ClipEmbed url={post.clipUrl} title={post.body} />}
          <div className="mt-4 flex items-center gap-5 text-sm">
            <button onClick={like} className={`like ${liked ? "on" : ""}`} aria-label={`${likes} likes`}>
              ♥ {likes}
            </button>
            <button
              onClick={() => setOpen((v) => !v)}
              className={`comment-btn ${open ? "on" : ""}`}
            >
              reply {post.commentCount || ""}
            </button>
          </div>
          {open && (
            <div className="mt-3 space-y-3 border-t border-[var(--line)] pt-3">
              {post.comments.map((row) => (
                <div key={row.id} className="flex gap-2">
                  <Avatar profile={row.author} size={26} />
                  <div>
                    <p className="muted text-xs">
                      <NameLink profile={row.author} /> · {timeAgo(row.createdAt)}
                    </p>
                    <p className="text-sm">{row.body}</p>
                  </div>
                </div>
              ))}
              {me && (
                <form onSubmit={comment} className="row">
                  <input name="body" required placeholder="reply" />
                  <button className="btn btn-blue">send</button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export function UserCard({ user }: { user: Profile }) {
  return (
    <Link href={`/profile/${user.username}`} className="card card-live block">
      <div className="flex items-center gap-3">
        <Avatar profile={user} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{user.displayName}</p>
          <p className="muted truncate text-xs">
            @{user.username} · {user.role}
          </p>
        </div>
      </div>
      {user.bio && <p className="muted mt-3 text-sm leading-5">{user.bio}</p>}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {user.genres.map((g) => (
          <span className="muted text-xs" key={g}>
            {g}
          </span>
        ))}
      </div>
    </Link>
  );
}
