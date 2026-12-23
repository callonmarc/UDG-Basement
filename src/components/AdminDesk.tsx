"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { timeAgo } from "@/lib/format";

type Account = { id: string; username: string; isAdmin: boolean; disabled: boolean; createdAt: string };
type Post = { id: string; body: string; kind: string; username: string; createdAt: string };
type Listing = { id: string; title: string; kind: string; username: string; createdAt: string };
type Track = { id: string; title: string; username: string; createdAt: string };

export function AdminDesk({
  accounts,
  posts,
  listings,
  feedback,
}: {
  accounts: Account[];
  posts: Post[];
  listings: Listing[];
  feedback: Track[];
}) {
  const router = useRouter();
  const [error, setError] = useState("");

  async function run(action: string, id: string) {
    setError("");
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, id }),
    });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Could not update.");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {error && <p className="text-sm" style={{ color: "var(--red)" }}>{error}</p>}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">accounts</h2>
        {accounts.map((account) => (
          <article key={account.id} className="card flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">@{account.username}</p>
              <p className="muted text-xs">
                {account.isAdmin ? "admin" : account.disabled ? "disabled" : "active"} · {timeAgo(account.createdAt)}
              </p>
            </div>
            {!account.isAdmin && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => run(account.disabled ? "enableAccount" : "disableAccount", account.id)}
              >
                {account.disabled ? "enable" : "disable"}
              </button>
            )}
          </article>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">posts</h2>
        {posts.map((post) => (
          <article key={post.id} className="card">
            <p className="muted text-xs">@{post.username} · {post.kind} · {timeAgo(post.createdAt)}</p>
            <p className="mt-2 text-sm leading-6">{post.body}</p>
            <button type="button" className="btn btn-ghost mt-3" onClick={() => run("deletePost", post.id)}>
              delete
            </button>
          </article>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">listings</h2>
        {listings.map((item) => (
          <article key={item.id} className="card flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{item.title}</p>
              <p className="muted text-xs">@{item.username} · {item.kind}</p>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => run("deleteListing", item.id)}>
              delete
            </button>
          </article>
        ))}
      </section>
      <section className="space-y-2">
        <h2 className="text-sm font-semibold">feedback</h2>
        {feedback.map((item) => (
          <article key={item.id} className="card flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{item.title}</p>
              <p className="muted text-xs">@{item.username}</p>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => run("deleteFeedback", item.id)}>
              delete
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}
