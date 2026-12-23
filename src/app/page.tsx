import Link from "next/link";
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
      <TopBar title="home" subtitle="talk, record a clip, or drop one." />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <div className="home-shortcuts">
        <Link href="/beats">beats</Link>
        <Link href="/shows">shows</Link>
        <Link href="/discover">discover</Link>
      </div>
      {viewer.profile && <PostComposer me={viewer.profile} />}
      <div className="feed space-y-3">
        {posts.map((post) => (
          <PostCard key={post.id} post={post} me={viewer.profile} />
        ))}
        {posts.length === 0 && <Empty title="no posts yet" hint="be the first." />}
      </div>
    </>
  );
}
