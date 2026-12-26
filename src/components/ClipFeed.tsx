"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usedIt } from "@/lib/install";
import { Download, Flag, Heart, MessageCircle, Music2, Send } from "lucide-react";
import { Avatar, ErrorNote, NameLink, OwnerDelete } from "./ui";
import { Roll } from "./Roll";
import { ReportButton } from "./Report";
import { SaveForLater } from "./SaveForLater";
import { SaveSheet } from "./SaveSheet";
import { SendTo } from "./SendTo";
import { ShareButton } from "./ShareButton";
import { touch, withTouch } from "@/lib/touched";
import { isVideoFile } from "@/lib/format";
import type { Comment, Post, Profile } from "@/lib/types";

export function ClipFeed({
  posts,
  me,
  tab,
  beat,
}: {
  posts: Post[];
  me: Profile | null;
  /** "person" is one person's clips, opened from their page. */
  tab: "foryou" | "following" | "person";
  /** Set when these are all on one beat. */
  beat?: { id: string; title: string; song: boolean };
}) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(posts[0]?.id ?? "");
  const [sound, setSound] = useState(false);

  const spot = Math.max(0, posts.findIndex((post) => post.id === active));

  useEffect(() => {
    const rootEl = root.current;
    if (!rootEl) return;
    const slides = [...rootEl.querySelectorAll<HTMLElement>("[data-clip]")];
    const io = new IntersectionObserver(
      (entries) => {
        const on = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (on?.target.getAttribute("data-clip")) setActive(on.target.getAttribute("data-clip") ?? "");
        if (on && on.target !== slides[0]) usedIt();
      },
      { root: rootEl, threshold: 0.65 },
    );
    slides.forEach((slide) => io.observe(slide));
    return () => io.disconnect();
  }, [posts]);

  return (
    <div className="clip-fyp-wrap">
      <div className="clip-fyp-top">
        <div className="clip-fyp-tabs" role="tablist" aria-label="Clip feed">
          <Link href="/clips?tab=following" className={tab === "following" ? "on" : ""} role="tab" aria-selected={tab === "following"}>
            Following
          </Link>
          <Link href="/clips" className={tab === "foryou" ? "on" : ""} role="tab" aria-selected={tab === "foryou"}>
            For You
          </Link>
        </div>
        {beat ? (
          <p className="clip-on-beat">
            on <Link href={beat.song ? `/songs/${beat.id}` : `/beats#listing-${beat.id}`}>{beat.title}</Link>
          </p>
        ) : null}
      </div>
      {posts.length === 0 ? (
        <div className="clip-fyp clip-fyp-empty">
          <p className="muted mt-4 text-sm">{tab === "following" ? "follow people to see their clips" : beat ? "nobody's on this one yet" : "no clips yet"}</p>
          {me ? (
            <Link href={beat ? `/studio?beat=${beat.id}` : "/studio"} className="btn btn-yellow mt-4">
              record one
            </Link>
          ) : (
            <Link href="/join" className="btn btn-yellow mt-4">
              join
            </Link>
          )}
        </div>
      ) : (
        <div ref={root} className="clip-fyp">
          {posts.map((post, index) => (
            <ClipSlide
              key={post.id}
              post={post}
              me={me}
              on={active === post.id}
              near={Math.abs(index - spot) <= 1}
              sound={sound}
              onSound={() => setSound(true)}
            />
          ))}
        </div>
      )}
      {!sound && posts.length > 0 ? <p className="clip-unmute">tap for sound</p> : null}
    </div>
  );
}

function ClipSlide({
  post: fresh,
  me,
  on,
  near,
  sound,
  onSound,
}: {
  post: Post;
  me: Profile | null;
  on: boolean;
  /** Only the clip on screen and its neighbors hold a video. Phones choke on dozens at once. */
  near: boolean;
  sound: boolean;
  onSound: () => void;
}) {
  const post = withTouch(fresh);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastTap = useRef(0);
  const tapGen = useRef(0);
  const soundRef = useRef(sound);
  const likedRef = useRef(post.liked);
  const [liked, setLiked] = useState(post.liked);
  const [likes, setLikes] = useState(post.likeCount);
  const [open, setOpen] = useState(false);
  const [burst, setBurst] = useState(false);
  const [paused, setPaused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [file, setFile] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const [comments, setComments] = useState<Comment[]>(post.comments);
  const [given, setGiven] = useState(fresh.comments);
  if (given !== fresh.comments) {
    // Loaded again, like after blocking somebody who commented.
    setGiven(fresh.comments);
    setComments(fresh.comments);
  }
  const start = post.startSecond;
  const length = post.clipSeconds;
  const mine = me?.id === post.userId;
  const link = `/clips?at=${post.id}`;

  useEffect(() => {
    soundRef.current = sound;
    likedRef.current = liked;
  }, [sound, liked]);

  function restart(video: HTMLVideoElement) {
    video.currentTime = start;
    void video.play().catch(() => undefined);
  }

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !sound;
    if (on && !paused) void video.play().catch(() => undefined);
    else video.pause();
  }, [on, near, sound, paused]);

  function popHeart() {
    setBurst(true);
    window.setTimeout(() => setBurst(false), 700);
  }

  async function like(fromTap = false) {
    if (!me) return;
    if (fromTap && likedRef.current) {
      popHeart();
      return;
    }
    const res = await fetch(`/api/posts/${post.id}/like`, { method: "POST" });
    if (!res.ok) return;
    const data = await res.json();
    setLiked(data.liked);
    likedRef.current = data.liked;
    const count = likes + (data.liked ? 1 : -1);
    setLikes(count);
    touch(post.id, { liked: data.liked, likeCount: count });
    if (fromTap && data.liked) popHeart();
  }

  async function save() {
    if (!post.clipUrl) return;
    setSaving(true);
    setStuck(false);
    setPaused(true);
    if (file) return;
    try {
      // The copy the player loaded can't be read from here, so ask for a fresh one.
      const res = await fetch(post.clipUrl, { cache: "no-store" });
      if (!res.ok) throw new Error("missing");
      setFile(await res.blob());
    } catch {
      setStuck(true);
    }
  }

  function tapVideo() {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      tapGen.current += 1;
      lastTap.current = 0;
      void like(true);
      return;
    }
    lastTap.current = now;
    const id = ++tapGen.current;
    window.setTimeout(() => {
      if (id !== tapGen.current) return;
      const video = videoRef.current;
      if (!soundRef.current) {
        onSound();
        setPaused(false);
        void video?.play().catch(() => undefined);
        return;
      }
      if (!video) return;
      if (video.paused) {
        setPaused(false);
        void video.play();
      } else {
        video.pause();
        setPaused(true);
      }
    }, 280);
  }

  async function comment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!me) return;
    const form = event.currentTarget;
    const body = String(new FormData(form).get("body") ?? "").trim();
    if (!body) return;
    setError("");
    const res = await fetch(`/api/posts/${post.id}/comments`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body }),
    });
    if (res.ok) {
      form.reset();
      const list = [
        ...comments,
        {
          id: crypto.randomUUID(),
          userId: me.id,
          body,
          createdAt: new Date().toISOString(),
          author: me,
        },
      ];
      setComments(list);
      touch(post.id, { liked, likeCount: likes, comments: list });
    } else setError((await res.json().catch(() => null))?.error ?? "Could not send. Try again.");
  }

  return (
    <section className="clip-slide" data-clip={post.id}>
      {post.clipUrl && near ? (
        <video
          ref={videoRef}
          className="clip-slide-video"
          src={post.clipUrl}
          poster={post.coverUrl || undefined}
          playsInline
          loop
          preload="auto"
          onClick={tapVideo}
          onLoadedMetadata={(event) => {
            event.currentTarget.currentTime = start;
          }}
          onEnded={(event) => restart(event.currentTarget)}
          onTimeUpdate={(event) => {
            if (!length) return;
            const video = event.currentTarget;
            if (video.currentTime < start) video.currentTime = start;
            if (video.currentTime >= start + length - 0.05) restart(video);
          }}
        />
      ) : (
        <div className="clip-slide-video" />
      )}
      {burst ? (
        <Heart className="clip-heart-burst" size={88} fill="currentColor" />
      ) : null}
      {paused && on ? <span className="clip-paused" aria-hidden /> : null}
      <div className="clip-slide-ui">
        <div className="clip-slide-meta">
          <NameLink profile={post.author} />
          <p className="clip-handle">@{post.author.username}</p>
          {post.body && post.body !== "clip" ? <p>{post.body}</p> : null}
          {post.song ? (
            <p className="clip-song">
              <Music2 size={12} /> {post.beatId ? <Link href={post.beatKind === "song" ? `/songs/${post.beatId}` : `/clips?beat=${post.beatId}`}>{post.song}</Link> : post.song}
            </p>
          ) : null}
        </div>
        <div className="clip-slide-rail">
          <Link href={`/profile/${post.author.username}`}>
            <Avatar profile={post.author} size={46} />
          </Link>
          <button type="button" className={liked ? "on" : ""} onClick={() => void like()} aria-label="Like">
            <Heart size={28} fill={liked ? "currentColor" : "none"} />
            <span>
              <Roll value={likes} zero="" />
            </span>
          </button>
          <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Comments">
            <MessageCircle size={28} />
            <span>
              <Roll value={comments.length || post.commentCount} zero="" />
            </span>
          </button>
          {me ? (
            <SendTo item={{ postId: post.id }} link={link} title={`${post.author.displayName} on UDG`} meId={me.id}>
              <Send size={26} />
              <span>send</span>
            </SendTo>
          ) : (
            <ShareButton path={link} title={`${post.author.displayName} on UDG`} label="share" />
          )}
          {me && !mine ? <SaveForLater kind="post" id={post.id} saved={post.saved} size={26} /> : null}
          {me && !mine ? (
            <ReportButton kind="post" id={post.id} who={post.author} className="rail-quiet">
              <Flag size={19} aria-hidden />
            </ReportButton>
          ) : null}
          {mine && post.clipUrl && isVideoFile(post.clipUrl) ? (
            <button type="button" onClick={() => void save()} aria-label="Save to your phone">
              <Download size={26} />
              <span>save</span>
            </button>
          ) : null}
          {mine ? <OwnerDelete href={`/api/posts/${post.id}`} compact /> : null}
        </div>
      </div>
      {saving ? (
        <SaveSheet
          video={file}
          link={stuck && post.clipUrl ? downloadLink(post.clipUrl) : undefined}
          onClose={() => {
            setSaving(false);
            setPaused(false);
          }}
        />
      ) : null}
      {open && (
        <div className="clip-comments">
          <p className="muted text-xs">{comments.length ? "comments" : "no comments yet"}</p>
          {comments.map((row) => (
            <p key={row.id} className="text-sm">
              <NameLink profile={row.author} /> {row.body}
              {me && row.userId !== me.id ? <ReportButton kind="comment" id={row.id} who={row.author} className="say-report" /> : null}
            </p>
          ))}
          {me && (
            <form onSubmit={comment} className="row mt-2">
              <input name="body" required placeholder="say something" />
              <button className="btn btn-yellow">send</button>
            </form>
          )}
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
    </section>
  );
}

/** Our video storage sends the file as a download when it's asked this way. */
function downloadLink(url: string) {
  return url.includes(".blob.vercel-storage.com") ? `${url}${url.includes("?") ? "&" : "?"}download=1` : url;
}
