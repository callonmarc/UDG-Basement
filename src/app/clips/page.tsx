import { ClipFeed } from "@/components/ClipFeed";
import { listPosts } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function ClipsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; by?: string; at?: string }>;
}) {
  const { tab, by, at } = await searchParams;
  const following = tab === "following";
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const posts = (
    await listPosts(stage, viewer.profile?.id ?? null, by ? String(by) : undefined, "triller", following)
  ).filter((post) => post.clipUrl);
  // Start on the one that was tapped. On someone's own page the rest keep their order from there.
  const spot = at ? posts.findIndex((post) => post.id === at) : -1;
  const shown = spot < 1 ? posts : by ? [...posts.slice(spot), ...posts.slice(0, spot)] : [posts[spot], ...posts.filter((_, i) => i !== spot)];
  return <ClipFeed key={`${by ?? ""}/${at ?? ""}`} posts={shown} me={viewer.profile} tab={by ? "person" : following ? "following" : "foryou"} />;
}
