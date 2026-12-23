import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { PostCard, PostComposer } from "@/components/Social";
import { listPosts } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function Home() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const posts = await listPosts(stage, viewer.profile?.id ?? null);
  return (
    <>
      <TopBar title="home" subtitle="talk, or drop a clip on the wall." />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <div className="feed space-y-3">
        {viewer.profile && <PostComposer me={viewer.profile} />}
        {posts.map((post) => (
          <PostCard key={post.id} post={post} me={viewer.profile} />
        ))}
        {posts.length === 0 && <Empty title="nothing on the wall yet" hint="post something. this is the feed." />}
      </div>
    </>
  );
}
