import { ClipFeed } from "@/components/ClipFeed";
import { listPosts } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function ClipsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const following = tab === "following";
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const posts = (
    await listPosts(stage, viewer.profile?.id ?? null, undefined, "triller", following)
  ).filter((post) => post.clipUrl);
  return <ClipFeed posts={posts} me={viewer.profile} tab={following ? "following" : "foryou"} />;
}
