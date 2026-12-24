import { ProfileHeader } from "@/components/Profile";
import { PostCard } from "@/components/Social";
import { ListingCard } from "@/components/Marketplace";
import { findProfileByUsername, isFollowing, listListings, listPosts } from "@/lib/queries";
import { attachListingComments } from "@/lib/scene";
import { pageViewer } from "@/lib/session";
import { notFound } from "next/navigation";

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const found = await findProfileByUsername(username, stage);
  if (!found) notFound();
  const user =
    viewer.profile?.id === found.id
      ? found
      : { ...found, payoutHandle: "", payoutMethod: "dm" as const };
  const following = viewer.profile ? await isFollowing(viewer.profile.id, user.id) : false;
  const posts = await listPosts(stage, viewer.profile?.id ?? null, user.username);
  const features = (await listListings(stage, "feature", viewer.profile?.id ?? null)).filter(
    (item) => item.userId === user.id,
  );
  const beats = await attachListingComments(
    (await listListings(stage, "beat", viewer.profile?.id ?? null)).filter((item) => item.userId === user.id),
    viewer.profile?.id ?? null,
  );
  return (
    <div className="space-y-4">
      <ProfileHeader user={user} me={viewer.profile} following={following} isAdmin={viewer.isAdmin} />
      {posts.map((post) => (
        <PostCard key={post.id} post={post} me={viewer.profile} />
      ))}
      {features.length > 0 && (
        <>
          <h2 className="pt-4 text-xl font-black">Features / opens</h2>
          <div className="grid gap-4">
            {features.map((item) => (
              <ListingCard key={item.id} item={item} me={viewer.profile} />
            ))}
          </div>
        </>
      )}
      {beats.length > 0 && (
        <>
          <h2 className="pt-4 text-xl font-black">Beats</h2>
          <div className="grid gap-4">
            {beats.map((item) => (
              <ListingCard key={item.id} item={item} me={viewer.profile} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
