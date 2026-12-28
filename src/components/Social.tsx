"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Camera, ChevronRight, Ellipsis, Heart, ImagePlus, MessageCircle } from "lucide-react";
import { ClipEmbed } from "./ClipEmbed";
import { FileDrop } from "./FileDrop";
import { Growing } from "./Growing";
import { Roll } from "./Roll";
import { ReportButton } from "./Report";
import { SaveForLater } from "./SaveForLater";
import { ShareButton } from "./ShareButton";
import { Ago, Avatar, ErrorNote, NameLink, OwnerDelete } from "./ui";
import { uploadCover } from "@/lib/cover";
import { stampWord } from "@/lib/paper";
import { isClip } from "@/lib/format";
import { useLike } from "@/lib/like";
import { withTouch } from "@/lib/touched";
import type { Post, Profile } from "@/lib/types";
import { buzz } from "@/lib/native";

export function PostComposer({ me }: { me: Profile }) {
  const router = useRouter();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [kind, setKind] = useState<"talk" | "triller">("talk");
  const [clipUrl, setClipUrl] = useState("");
  /** The still for link previews, made while they type. */
  const cover = useRef<Promise<string> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [body, setBody] = useState("");
  const [focus, setFocus] = useState(false);
  const canPost = body.trim().length > 0 && (kind === "talk" || Boolean(clipUrl));

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canPost || busy) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/posts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        body,
        kind,
        clipUrl,
        coverUrl: kind === "triller" ? await cover.current : "",
      }),
    });
    const payload = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(payload.error ?? "Could not post.");
      return;
    }
    setKind("talk");
    setClipUrl("");
    cover.current = null;
    setBody("");
    if (textRef.current) {
      textRef.current.style.height = "auto";
    }
    stampWord("posted");
    router.refresh();
  }

  function grow(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }

  return (
    <form
      onSubmit={onSubmit}
      className={`composer-home ${focus ? "focus" : ""}`}
      aria-label="Create a post"
    >
      <div className="composer-row">
        <Avatar profile={me} size={44} />
        <textarea
          ref={textRef}
          name="body"
          required
          rows={2}
          maxLength={2000}
          value={body}
          placeholder="What's happening"
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onChange={(event) => {
            setBody(event.target.value);
            grow(event.target);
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
          <FileDrop
            kind="video"
            label="drop a clip"
            value={clipUrl}
            onPick={(file) => {
              cover.current = uploadCover(file);
            }}
            onChange={setClipUrl}
          />
          <input
            name="clipUrl"
            placeholder="or paste youtube / video url"
            value={clipUrl}
            onChange={(event) => {
              cover.current = null;
              setClipUrl(event.target.value);
            }}
          />
        </div>
      </div>
      <div className="composer-tools">
        <button
          type="button"
          className={`composer-tool ${kind === "talk" ? "on" : ""}`}
          onClick={() => setKind("talk")}
        >
          <span>talk</span>
        </button>
        <button
          type="button"
          className={`composer-tool ${kind === "triller" ? "on orange" : ""}`}
          onClick={() => {
            setKind("triller");
            setFocus(true);
          }}
        >
          <ImagePlus size={16} strokeWidth={2} />
          <span>clip</span>
        </button>
        <Link href="/studio" className="composer-tool">
          <Camera size={16} strokeWidth={2} />
          <span>record</span>
        </Link>
        <span className="composer-count">{body.length ? `${body.length}` : ""}</span>
        <button disabled={busy || !canPost} className="btn btn-yellow composer-post">
          {busy ? "…" : "Post"}
        </button>
      </div>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

export function PostCard({ post: fresh, me }: { post: Post; me: Profile | null }) {
  const post = withTouch(fresh);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const { liked, likes, toggle } = useLike(post);
  const mine = me?.id === post.userId;

  async function comment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!me) return;
    const form = event.currentTarget;
    const body = new FormData(form).get("body");
    setError("");
    const res = await fetch(`/api/posts/${post.id}/comments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body }),
    });
    if (res.ok) {
      form.reset();
      router.refresh();
    } else setError((await res.json().catch(() => null))?.error ?? "Could not send. Try again.");
  }

  return (
    <article className="card post-card" id={`post-${post.id}`}>
      <div className="flex gap-3">
        <Avatar profile={post.author} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-start gap-2">
            <div className="min-w-0">
              <NameLink profile={post.author} />
              <p className="muted truncate text-xs">
                @{post.author.username} · {post.author.role} · <Ago at={post.createdAt} />
              </p>
            </div>
            {mine ? (
              <span className="ml-auto">
                <OwnerDelete href={`/api/posts/${post.id}`} />
              </span>
            ) : me ? (
              <ReportButton kind="post" id={post.id} who={post.author} className="owner-del">
                <Ellipsis size={17} aria-hidden />
              </ReportButton>
            ) : null}
          </div>
          <p className="mt-3 whitespace-pre-line text-[15px] leading-6">{post.body}</p>
          {post.clipUrl && (
            <ClipEmbed
              url={post.clipUrl}
              title={post.body}
              as={isClip(post) ? "video" : undefined}
              start={post.startSecond}
              length={post.clipSeconds}
              cover={post.coverUrl}
            />
          )}
          <div className="post-acts">
            <button onClick={() => me && void toggle()} className={`like ${liked ? "on" : ""}`} aria-label={`${likes} likes`} aria-pressed={liked}>
              <Heart size={19} fill={liked ? "currentColor" : "none"} aria-hidden /> <Roll value={likes} zero="" />
            </button>
            <button
              onClick={() => setOpen((v) => !v)}
              className={`comment-btn ${open ? "on" : ""}`}
              aria-expanded={open}
            >
              <MessageCircle size={19} aria-hidden />
              <span>
                reply <Roll value={post.commentCount} zero="" />
              </span>
            </button>
            {me && !mine ? <SaveForLater kind="post" id={post.id} saved={post.saved} size={18} /> : null}
            {isClip(post) ? <ShareButton path={`/clips?at=${post.id}`} title={post.body} className="share-btn" /> : null}
          </div>
          <div className={`replies ${open ? "open" : ""}`}>
            <div className="replies-inner">
              <div className="mt-3 space-y-3 border-t border-[var(--line)] pt-3">
                {post.comments.map((row) => (
                  <div key={row.id} className="flex gap-2">
                    <Avatar profile={row.author} size={26} />
                    <div>
                      <p className="muted text-xs">
                        <NameLink profile={row.author} /> · <Ago at={row.createdAt} />
                        {me && row.userId !== me.id ? <ReportButton kind="comment" id={row.id} who={row.author} className="say-report" /> : null}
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
                <ErrorNote>{error}</ErrorNote>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function PersonRow({ user }: { user: Profile }) {
  return (
    <Link href={`/profile/${user.username}`} className="person-row">
      <Avatar profile={user} size={52} />
      <span>
        <b>{user.displayName}</b>
        <small>
          @{user.username} · {user.role}
        </small>
        {user.bio || user.genres.length ? <small>{user.bio || user.genres.join(", ")}</small> : null}
      </span>
      <ChevronRight size={18} aria-hidden />
    </Link>
  );
}

export function PeopleList({ people }: { people: Profile[] }) {
  return (
    <Growing name="people" items={people}>
      {(user) => <PersonRow user={user} />}
    </Growing>
  );
}
