"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClipEmbed } from "./ClipEmbed";
import { FileDrop } from "./FileDrop";
import { Avatar, ErrorNote, NameLink } from "./ui";
import { timeAgo } from "@/lib/format";
import type { Post, Profile } from "@/lib/types";

export function PostComposer({ me }: { me: Profile }) {
  const router = useRouter();
  const [kind, setKind] = useState<"talk" | "triller">("talk");
  const [clipUrl, setClipUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [body, setBody] = useState("");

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
        clipUrl: clipUrl || data.get("clipUrl"),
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
    setClipUrl("");
    setBody("");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card composer" aria-label="Create a post">
      <div className="seg" role="tablist" aria-label="Post type">
        <button
          type="button"
          role="tab"
          aria-selected={kind === "talk"}
          onClick={() => setKind("talk")}
          className={kind === "talk" ? "on on-blue" : ""}
        >
          talk
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={kind === "triller"}
          onClick={() => setKind("triller")}
          className={kind === "triller" ? "on on-orange" : ""}
        >
          triller
        </button>
      </div>
      <div className="mt-4 flex gap-3">
        <Avatar profile={me} />
        <textarea
          name="body"
          required
          rows={kind === "triller" ? 2 : 3}
          maxLength={2000}
          value={body}
          placeholder={kind === "triller" ? "caption this clip" : "what's going on"}
          className="grow"
          onChange={(event) => {
            setBody(event.target.value);
            event.target.style.height = "auto";
            event.target.style.height = `${Math.min(event.target.scrollHeight, 220)}px`;
          }}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
      </div>
      <div className={`clip-slot ${kind === "triller" ? "open" : ""}`} inert={kind !== "triller"}>
        <div className="clip-slot-inner space-y-2">
          <FileDrop kind="video" label="drop a clip" value={clipUrl} onChange={setClipUrl} />
          <input
            name="clipUrl"
            placeholder="or paste youtube / video url"
            value={clipUrl}
            onChange={(event) => setClipUrl(event.target.value)}
          />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="hint">
          {body.length}/2000
          <span className="kbd-hint"> · ctrl/⌘ enter</span>
        </span>
        <button disabled={busy} className="btn btn-yellow">
          {busy ? "posting…" : "post"}
        </button>
      </div>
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
          {post.clipUrl && (
            <ClipEmbed url={post.clipUrl} title={post.body} as={post.kind === "triller" ? "video" : undefined} />
          )}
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
          <div className={`replies ${open ? "open" : ""}`}>
            <div className="replies-inner">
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
            </div>
          </div>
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
