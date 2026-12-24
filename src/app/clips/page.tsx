import { ClipFeed } from "@/components/ClipFeed";
import { getListing, listPosts } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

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
  const spot = at ? posts.findIndex((post) => post.id === at) : -1;
  const shown = spot < 1 ? posts : by ? [...posts.slice(spot), ...posts.slice(0, spot)] : [posts[spot], ...posts.filter((_, i) => i !== spot)];
  return <ClipFeed key={`${by ?? ""}/${at ?? ""}/${beatId ?? ""}`} posts={shown} me={viewer.profile} beat={beat ? { id: beat.id, title: beat.title } : undefined} tab={by || beat ? "person" : following ? "following" : "foryou"} />;
}
