import type { Metadata } from "next";
import { ClipFeed } from "@/components/ClipFeed";
import { getListing, listPosts } from "@/lib/queries";
import { pageViewer } from "@/lib/session";
import { isVideoFile } from "@/lib/format";
import { preview, short } from "@/lib/share";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ at?: string; beat?: string }> }): Promise<Metadata> {
  const { at, beat } = await searchParams;
  const post = at ? (await listPosts("production", null, undefined, "triller", false, undefined, { id: String(at) }))[0] : null;
  if (post) {
    const words = post.body === "clip" ? "" : post.body;
    return preview({
      title: `${post.author.displayName} on UDG`,
      description: short(words || (post.song ? `on ${post.song}` : "watch it on UDG Basement."), 160),
      path: `/clips?at=${post.id}`,
      card: `?clip=${encodeURIComponent(post.id)}`,
      video: post.clipUrl && isVideoFile(post.clipUrl) && post.startSecond === 0 ? post.clipUrl : null,
    });
  }
  const item = beat ? await getListing(String(beat), null) : null;
  if (item) return preview({ title: `clips on ${item.title}`, description: item.kind === "song" ? `videos ${item.author.displayName} made for it.` : `everybody who hopped on ${item.author.displayName}'s beat.`, path: `/clips?beat=${item.id}`, card: `?${item.kind === "song" ? "song" : "beat"}=${encodeURIComponent(item.id)}` });
  return { title: "Clips · UDG Basement" };
}

export default async function ClipsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; by?: string; at?: string; beat?: string }>;
}) {
  const { tab, by, at, beat: beatId } = await searchParams;
  const following = tab === "following";
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const posts = (
    await listPosts(stage, viewer.profile?.id ?? null, by ? String(by) : undefined, "triller", following, beatId ? String(beatId) : undefined)
  ).filter((post) => post.clipUrl);
  const beat = beatId ? await getListing(String(beatId), viewer.profile?.id ?? null) : null;
  // Start on the one that was tapped. On someone's own page the rest keep their order from there.
  const known = !at || posts.some((post) => post.id === at);
  // An older clip somebody shared still has to open, even once it's off the end of the list.
  if (at && !known) posts.unshift(...(await listPosts(stage, viewer.profile?.id ?? null, undefined, "triller", false, undefined, { id: String(at) })).filter((post) => post.clipUrl));
  const spot = at ? posts.findIndex((post) => post.id === at) : -1;
  const shown = spot < 1 ? posts : by ? [...posts.slice(spot), ...posts.slice(0, spot)] : [posts[spot], ...posts.filter((_, i) => i !== spot)];
  return <ClipFeed key={`${by ?? ""}/${at ?? ""}/${beatId ?? ""}`} posts={shown} me={viewer.profile} beat={beat ? { id: beat.id, title: beat.title, song: beat.kind === "song" } : undefined} tab={by || beat ? "person" : following ? "following" : "foryou"} />;
}
