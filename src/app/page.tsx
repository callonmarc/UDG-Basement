import { SetupBanner, TopBar } from "@/components/AppShell";
import { PostCard, PostComposer, UserCard } from "@/components/Social";
import { listPosts, listProfiles } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function Home() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const posts = await listPosts(stage, viewer.profile?.id ?? null);
  const people = await listProfiles(stage);
  return (
    <>
      <TopBar title="Home" subtitle="Talk. Drop a triller. The wall is for the scene, not the algorithm." />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <div className="space-y-4">
        {viewer.profile && <PostComposer me={viewer.profile} />}
        {posts.map((post) => (
          <PostCard key={post.id} post={post} me={viewer.profile} />
        ))}
      </div>
      <section className="mt-8">
        <h2 className="mb-3 text-xl font-black">People in the room</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {people.slice(0, 4).map((user) => (
            <UserCard key={user.id} user={user} />
          ))}
        </div>
      </section>
    </>
  );
}
