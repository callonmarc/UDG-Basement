import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { ComposeSpot } from "@/components/ComposeSpot";
import { Feed } from "@/components/Feed";
import { ListingCard } from "@/components/Marketplace";
import { PreviewBackfill } from "@/components/PreviewBackfill";
import { ShowStrip } from "@/components/ShowStrip";
import { PostComposer } from "@/components/Social";
import { listListings, listMissingPreviews, listPosts } from "@/lib/queries";
import { attachListingComments, listShows } from "@/lib/scene";
import { pageViewer } from "@/lib/session";

export default async function Home() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const role = viewer.profile?.role;
  const posts = await listPosts(stage, viewer.profile?.id ?? null);
  const beats =
    role === "Artist"
      ? await attachListingComments(await listListings(stage, "beat", viewer.profile?.id ?? null), viewer.profile?.id ?? null)
      : [];
  const requests =
    role === "Producer" ? await listListings(stage, "feature", viewer.profile?.id ?? null) : [];
  const shows = (await listShows(stage, viewer.profile, role === "Fan" && viewer.profile?.location ? 50 : null)).slice(0, 6);
  const missing = viewer.profile ? await listMissingPreviews(viewer.profile.id, viewer.isAdmin) : [];
  const subtitle =
    role === "Producer"
      ? "beat requests and people looking for a sound."
      : role === "Artist"
        ? "new beats, then the room."
        : role === "Fan"
          ? "shows near you, then the room."
          : "talk, record a clip, or drop one.";
  return (
    <>
      <PreviewBackfill items={missing} />
      <TopBar title="home" subtitle={subtitle} />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <ShowStrip shows={shows} />
      {role === "Artist" && beats.length > 0 ? (
        <section className="mb-5 space-y-3">
          <h2 className="text-sm font-semibold">new beats</h2>
          {beats.slice(0, 3).map((item) => (
            <ListingCard key={item.id} item={item} me={viewer.profile} />
          ))}
        </section>
      ) : null}
      {role === "Producer" && requests.length > 0 ? (
        <section className="mb-5 space-y-3">
          <h2 className="text-sm font-semibold">beat requests</h2>
          {requests.slice(0, 4).map((item) => (
            <ListingCard key={item.id} item={item} me={viewer.profile} />
          ))}
        </section>
      ) : null}
      <ComposeSpot>{viewer.profile && <PostComposer me={viewer.profile} />}</ComposeSpot>
      <div className="feed space-y-3">
        <Feed posts={posts} me={viewer.profile} />
        {posts.length === 0 && <Empty title="no posts yet" hint="be the first." />}
      </div>
    </>
  );
}
