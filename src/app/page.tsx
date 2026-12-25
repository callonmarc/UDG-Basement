import Link from "next/link";
import { Video } from "lucide-react";
import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { ClipTile } from "@/components/ClipTile";
import { ComposeSpot } from "@/components/ComposeSpot";
import { EmailNudge } from "@/components/EmailBox";
import { Feed } from "@/components/Feed";
import { BeatLine, FeatureLine } from "@/components/Marketplace";
import { PreviewBackfill } from "@/components/PreviewBackfill";
import { LineList } from "@/components/LineList";
import { Rail } from "@/components/Rail";
import { ShowStrip } from "@/components/ShowStrip";
import { PostComposer } from "@/components/Social";
import { getCypher } from "@/lib/cypher";
import { canEmail } from "@/lib/email";
import { isClip, timeLeft } from "@/lib/format";
import { listListings, countUnheard, listMissingPreviews, listPosts } from "@/lib/queries";
import { listShows } from "@/lib/scene";
import { pageViewer } from "@/lib/session";

export default async function Home({ searchParams }: { searchParams: Promise<{ feed?: string }> }) {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const role = viewer.profile?.role;
  const me = viewer.profile?.id ?? null;
  const following = Boolean(me) && (await searchParams).feed === "following";
  const [posts, clips, beats, requests, allShows, missing, cypher, songs] = await Promise.all([
    listPosts(stage, me, undefined, undefined, following),
    listPosts(stage, me, undefined, "triller"),
    listListings(stage, "beat", me),
    role === "Producer" ? listListings(stage, "feature", me) : [],
    listShows(stage, viewer.profile, role === "Fan" && viewer.profile?.location ? 50 : null),
    viewer.profile ? listMissingPreviews(viewer.profile.id, viewer.isAdmin) : [],
    getCypher(stage, me),
    countUnheard(stage, me),
  ]);
  const shows = allShows.slice(0, 6);
  const fresh = clips.filter(isClip).slice(0, 12);
  const playable = beats.filter((item) => item.fileUrl || item.previewUrl).slice(0, 4);
  const wanted = requests.filter((item) => item.userId !== me && item.project !== "offer").slice(0, 4);
  const subtitle =
    role === "Producer"
      ? "clips, people looking for a sound, then the room."
      : role === "Fan"
        ? "clips, shows near you, then the room."
        : "clips, new beats, then the room.";
  const beatRail = playable.length ? (
    <LineList title="new beats" href="/beats">
      {playable.map((item) => (
        <BeatLine key={item.id} item={item} />
      ))}
    </LineList>
  ) : null;
  const showRail = <ShowStrip shows={shows} />;
  return (
    <>
      <PreviewBackfill items={missing} />
      <TopBar title="home" subtitle={subtitle} />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      {me && !viewer.simulated && !viewer.hasEmail && !viewer.needsSetup && canEmail() ? <EmailNudge /> : null}
      <Rail title="fresh clips" href="/clips" more="watch all">
        <Link href={viewer.profile ? "/studio" : "/join"} className="clip-tile clip-new">
          <i aria-hidden>
            <Video size={22} />
          </i>
          <b>record yours</b>
        </Link>
        {fresh.map((post) => (
          <ClipTile key={post.id} post={post} href={`/clips?at=${post.id}`} by />
        ))}
      </Rail>
      {cypher || songs ? (
        <div className="home-now">
          {cypher ? (
            <Link href="/cypher">
              <b>the cypher</b>
              <span>
                {cypher.beat.title} · {cypher.entries.length ? `${cypher.entries.length} on it` : "nobody's on it yet"} · {timeLeft(cypher.endsAt)}
              </span>
            </Link>
          ) : null}
          {songs ? (
            <Link href="/feedback">
              <b>feedback</b>
              <span>
                {songs} {songs === 1 ? "song needs" : "songs need"} ears. hear one, drop one
              </span>
            </Link>
          ) : null}
        </div>
      ) : null}
      <ComposeSpot>{viewer.profile && <PostComposer me={viewer.profile} />}</ComposeSpot>
      {role === "Fan" ? showRail : null}
      {wanted.length ? (
        <LineList title="looking for a sound" href="/features">
          {wanted.map((item) => (
            <FeatureLine key={item.id} item={item} />
          ))}
        </LineList>
      ) : null}
      {beatRail}
      {role === "Fan" ? null : showRail}
      <div className="home-room">
        <h2>the room</h2>
        {me ? (
          <div className="home-pick" role="group" aria-label="Which posts">
            <Link href="/" scroll={false} aria-current={following ? undefined : "true"}>
              everyone
            </Link>
            <Link href="/?feed=following" scroll={false} aria-current={following ? "true" : undefined}>
              following
            </Link>
          </div>
        ) : null}
      </div>
      <div className="feed">
        <Feed posts={posts} me={viewer.profile} />
        {posts.length === 0 &&
          (following ? (
            <Empty title="quiet in here" hint="follow people and their posts show up here." />
          ) : (
            <Empty title="no posts yet" hint="be the first." />
          ))}
      </div>
    </>
  );
}
