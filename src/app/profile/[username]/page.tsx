import type { Metadata } from "next";
import { CoverBackfill } from "@/components/CoverBackfill";
import { ProfileHeader } from "@/components/Profile";
import { ProfileTabs } from "@/components/ProfileTabs";
import { blockBetween } from "@/lib/blocks";
import { isClip, isVideoFile } from "@/lib/format";
import { POST_LIMIT, findProfileByUsername, isFollowing, listListings, listPosts } from "@/lib/queries";
import { countReports } from "@/lib/reports";
import { attachListingComments } from "@/lib/scene";
import { pageViewer } from "@/lib/session";
import { preview, short } from "@/lib/share";
import { notFound } from "next/navigation";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const user = await findProfileByUsername((await params).username, "production");
  if (!user) return {};
  return preview({
    title: `${user.displayName} (@${user.username}) on UDG`,
    description: short(user.bio || `${user.role}${user.location ? ` from ${user.location}` : ""}. clips, beats and features on UDG Basement.`, 160),
    path: `/profile/${user.username}`,
    card: `?person=${encodeURIComponent(user.username)}`,
  });
}

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const me = viewer.profile?.id ?? null;
  const found = await findProfileByUsername(username, stage);
  if (!found) notFound();
  const user = me === found.id ? found : { ...found, payoutHandle: "", payoutMethod: "dm" as const };
  const mine = me === user.id;
  const block = me && !mine ? await blockBetween(me, user.id) : null;
  if (block === "them") notFound();
  const [following, songs, posts, features, beats, saved, reports] = await Promise.all([
    me ? isFollowing(me, user.id) : false,
    listListings(stage, "song", me).then((items) => items.filter((item) => item.userId === user.id)),
    listPosts(stage, me, user.username),
    listListings(stage, "feature", me).then((items) => items.filter((item) => item.userId === user.id)),
    listListings(stage, "beat", me).then((items) => attachListingComments(items.filter((item) => item.userId === user.id), me)),
    mine ? savedBy(stage, user.id) : null,
    mine && viewer.isAdmin ? countReports() : 0,
  ]);
  const bare = mine
    ? posts.filter((post) => isClip(post) && !post.coverUrl && post.clipUrl && isVideoFile(post.clipUrl)).slice(0, 6)
    : [];
  return (
    <>
      <ProfileHeader
        user={user}
        me={viewer.profile}
        following={following}
        isAdmin={viewer.isAdmin}
        reports={reports}
        blocked={block === "me"}
        posts={posts.length >= POST_LIMIT ? `${POST_LIMIT}+` : String(posts.length)}
      />
      {block ? null : <ProfileTabs key={user.id} user={user} me={viewer.profile} songs={songs} posts={posts} clips={posts.filter(isClip)} beats={beats} features={features} saved={saved} />}
      <CoverBackfill clips={bare.map((post) => ({ id: post.id, url: post.clipUrl ?? "", at: post.startSecond + 0.5 }))} />
    </>
  );
}

async function savedBy(stage: string, id: string) {
  const [posts, songs, beats, features] = await Promise.all([
    listPosts(stage, id, undefined, undefined, false, undefined, { savedBy: id }),
    listListings(stage, "song", id, true),
    listListings(stage, "beat", id, true).then((items) => attachListingComments(items, id)),
    listListings(stage, "feature", id, true),
  ]);
  return { posts, listings: [...songs, ...beats, ...features] };
}
