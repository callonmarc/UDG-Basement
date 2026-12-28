import Link from "next/link";
import { AudioLines, ChevronRight, Plus, Video } from "lucide-react";
import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { ClipTile } from "@/components/ClipTile";
import { ComposeSpot } from "@/components/ComposeSpot";
import { EmailNudge } from "@/components/EmailBox";
import { Feed } from "@/components/Feed";
import { FeatureLine } from "@/components/Marketplace";
import { LineList } from "@/components/LineList";
import { Shelf } from "@/components/Shelf";
import { Rail } from "@/components/Rail";
import { ShowStrip } from "@/components/ShowStrip";
import { PostComposer } from "@/components/Social";
import { canEmail } from "@/lib/email";
import { isClip } from "@/lib/format";
import { listListings, countUnheard, listPosts } from "@/lib/queries";
import { listShows } from "@/lib/scene";
import { pageViewer } from "@/lib/session";

export default async function Home({ searchParams }: { searchParams: Promise<{ feed?: string }> }) {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const role = viewer.profile?.role;
  const me = viewer.profile?.id ?? null;
  const following = Boolean(me) && (await searchParams).feed === "following";
  const [posts, clips, beats, requests, allShows, unheard, songs] = await Promise.all([
    listPosts(stage, me, undefined, undefined, following),
    listPosts(stage, me, undefined, "triller"),
    listListings(stage, "beat", me),
    role === "Producer" ? listListings(stage, "feature", me) : [],
    listShows(stage, viewer.profile, role === "Fan" && viewer.profile?.location ? 50 : null),
    countUnheard(stage, me),
    listListings(stage, "song", me),
  ]);
  const shows = allShows.slice(0, 6);
  const fresh = clips.filter(isClip).slice(0, 12);
  const playable = beats.filter((item) => item.fileUrl || item.previewUrl).slice(0, 10);
  const wanted = requests.filter((item) => item.userId !== me && item.project !== "offer").slice(0, 4);
  const clipRail = (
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
  );
  const songRail = (
    <Shelf title="new songs" href="/songs" items={songs.slice(0, 10)}>
      <Link href={viewer.profile ? "/songs?new=1" : "/join"} className="shelf-tile shelf-new">
        <span className="shelf-art">
          <Plus size={26} aria-hidden />
        </span>
        <span className="shelf-name">
          <b>{songs.length ? "drop yours" : "drop the first one"}</b>
        </span>
      </Link>
    </Shelf>
  );
  const beatRail = playable.length ? <Shelf title="new beats" href="/beats" items={playable} /> : null;
  const showRail = <ShowStrip shows={shows} />;
  const needEars = unheard ? (
    <Link href="/feedback" className="home-now">
      <i aria-hidden>
        <AudioLines size={21} />
      </i>
      <span>
        <b>feedback</b>
        <small>
          {unheard} {unheard === 1 ? "song needs" : "songs need"} ears. hear one, drop one
        </small>
      </span>
      <ChevronRight size={20} aria-hidden />
    </Link>
  ) : null;
  const lookingFor = wanted.length ? (
    <LineList title="looking for a sound" href="/features">
      {wanted.map((item) => (
        <FeatureLine key={item.id} item={item} />
      ))}
    </LineList>
  ) : null;
  // What goes in between the posts, in this order.
  const between = (
    role === "Fan" ? [clipRail, showRail, songRail, needEars, beatRail] : role === "Producer" ? [clipRail, lookingFor, songRail, needEars, beatRail, showRail] : [clipRail, songRail, needEars, beatRail, showRail]
  ).filter(Boolean);
  return (
    <>
      <TopBar title="home" subtitle="what everybody's saying, with clips and new music in between." />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      {me && !viewer.simulated && !viewer.hasEmail && !viewer.needsSetup && canEmail() ? <EmailNudge /> : null}
      <ComposeSpot>{viewer.profile && <PostComposer me={viewer.profile} />}</ComposeSpot>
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
        {posts.length === 0 &&
          (following ? (
            <Empty title="quiet in here" hint="follow people and their posts show up here." />
          ) : (
            <Empty title="no posts yet" hint="be the first." />
          ))}
        <Feed posts={posts} me={viewer.profile} between={between} />
      </div>
    </>
  );
}
