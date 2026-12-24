import { ProfileHeader } from "@/components/Profile";
import { ProfileTabs } from "@/components/ProfileTabs";
import { isClip } from "@/lib/format";
import { POST_LIMIT, findProfileByUsername, isFollowing, listListings, listPosts } from "@/lib/queries";
import { attachListingComments } from "@/lib/scene";
import { pageViewer } from "@/lib/session";
import { notFound } from "next/navigation";

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const me = viewer.profile?.id ?? null;
  const found = await findProfileByUsername(username, stage);
  if (!found) notFound();
  const user = me === found.id ? found : { ...found, payoutHandle: "", payoutMethod: "dm" as const };
  const [following, posts, features, beats] = await Promise.all([
    me ? isFollowing(me, user.id) : false,
    listPosts(stage, me, user.username),
    listListings(stage, "feature", me).then((items) => items.filter((item) => item.userId === user.id)),
    listListings(stage, "beat", me).then((items) => attachListingComments(items.filter((item) => item.userId === user.id), me)),
  ]);
  return (
    <>
      <ProfileHeader
        user={user}
        me={viewer.profile}
        following={following}
        isAdmin={viewer.isAdmin}
        posts={posts.length >= POST_LIMIT ? `${POST_LIMIT}+` : String(posts.length)}
      />
      <ProfileTabs key={user.id} user={user} me={viewer.profile} posts={posts} clips={posts.filter(isClip)} beats={beats} features={features} />
    </>
  );
}
