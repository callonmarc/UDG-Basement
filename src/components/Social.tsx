"use client";

import { Heart, MessageCircle, Repeat2, Send, Video } from "lucide-react";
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
    <form onSubmit={onSubmit} className="surface border-l-2 border-l-neon p-4 sm:p-5" aria-label="Create a post">
      <p className="eyebrow mb-3 text-neon">Pin something to the wall</p>
      <div className="flex gap-3">
        <Avatar profile={me} />
        <textarea
          name="body"
          required
          rows={3}
          placeholder="What are you working on? Drop a snippet, a thought, or a collab call."
          className="min-h-20 flex-1 border border-[#3a3b35] bg-[#0c0d0c] px-4 py-3 text-sm leading-5 text-zinc-100 placeholder:text-zinc-500"
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setKind("talk")}
          className={`action-button ${kind === "talk" ? "border-neon text-neon" : ""}`}
        >
          Just talk
        </button>
        <button
          type="button"
          onClick={() => setKind("triller")}
          className={`action-button ${kind === "triller" ? "border-neon text-neon" : ""}`}
        >
          <Video size={16} /> Triller clip
        </button>
      </div>
      {kind === "triller" && (
        <input
          name="clipUrl"
          required
          placeholder="Paste a YouTube, Shorts, or direct video/audio URL"
          className="mt-3 w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm text-zinc-100"
        />
      )}
      <div className="mt-4 flex items-center justify-end border-t border-[#34352f] pt-3">
        <button disabled={busy} className="accent-button min-h-11 px-5 text-sm font-black uppercase tracking-wide">
          {busy ? "Posting…" : "Post"}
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
    <article className="surface p-4 sm:p-5">
      <div className="flex gap-3">
        <Avatar profile={post.author} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start gap-2">
            <div className="min-w-0">
              <NameLink profile={post.author} />
              <p className="truncate text-xs text-zinc-500">
                @{post.author.username} · {post.author.role} · {timeAgo(post.createdAt)}
              </p>
            </div>
            {post.kind === "triller" && (
              <span className="ml-auto shrink-0 border border-neon/40 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-neon">
                Triller
              </span>
            )}
          </div>
          <p className="mt-3 whitespace-pre-line text-[15px] leading-6 text-zinc-200">{post.body}</p>
          {post.clipUrl && <ClipEmbed url={post.clipUrl} title={post.body} />}
          <div className="mt-4 flex items-center justify-between border-t border-[#34352f] pt-3">
            <button
              onClick={like}
              className={`flex items-center gap-1.5 px-1 py-1 text-xs transition hover:text-neon ${liked ? "text-neon" : "text-zinc-500"}`}
              aria-label={`${likes} likes`}
            >
              <Heart size={17} fill={liked ? "currentColor" : "none"} />
              <span>{likes}</span>
            </button>
            <button
              onClick={() => setOpen((v) => !v)}
              className="flex items-center gap-1.5 px-1 py-1 text-xs text-zinc-500 hover:text-neon"
            >
              <MessageCircle size={17} />
              <span>{post.commentCount}</span>
            </button>
            <span className="flex items-center gap-1.5 px-1 py-1 text-xs text-zinc-600">
              <Repeat2 size={17} />
            </span>
            <span className="flex items-center gap-1.5 px-1 py-1 text-xs text-zinc-600">
              <Send size={17} />
            </span>
          </div>
          {open && (
            <div className="mt-3 space-y-3 border-t border-[#34352f] pt-3">
              {post.comments.map((commentRow) => (
                <div key={commentRow.id} className="flex gap-2">
                  <Avatar profile={commentRow.author} size={28} />
                  <div>
                    <p className="text-xs text-zinc-500">
                      <NameLink profile={commentRow.author} /> · {timeAgo(commentRow.createdAt)}
                    </p>
                    <p className="text-sm text-zinc-200">{commentRow.body}</p>
                  </div>
                </div>
              ))}
              {me && (
                <form onSubmit={comment} className="flex gap-2">
                  <input
                    name="body"
                    required
                    placeholder="Reply…"
                    className="flex-1 border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2 text-sm"
                  />
                  <button className="action-button">Send</button>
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
    <div className="surface p-4">
      <div className="flex items-center gap-3">
        <Avatar profile={user} />
        <div className="min-w-0">
          <NameLink profile={user} />
          <p className="truncate text-xs text-zinc-500">
            @{user.username} · {user.role}
          </p>
        </div>
      </div>
      <p className="mt-3 text-sm leading-5 text-zinc-400">{user.bio}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {user.genres.map((g) => (
          <span className="bg-[#202126] px-2 py-1 text-[11px] text-zinc-400" key={g}>
            {g}
          </span>
        ))}
      </div>
    </div>
  );
}
