import type { Metadata } from "next";
import Link from "next/link";
import { Empty, JoinBanner, SetupBanner } from "@/components/AppShell";
import { ComposeSpot } from "@/components/ComposeSpot";
import { SongComposer, SongList } from "@/components/Songs";
import { WorkTabs } from "@/components/WorkTabs";
import { listListings } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Songs · UDG Basement" };

export default async function SongsPage() {
  const viewer = await pageViewer();
  const me = viewer.profile?.id ?? null;
  const songs = await listListings(viewer.profile?.stage ?? "production", "song", me);
  return (
    <>
      <WorkTabs />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <ComposeSpot>
        {viewer.profile && !viewer.needsSetup ? <SongComposer /> : null}
        {songs.some((item) => item.userId === me) ? (
          <Link href="/stats" className="row-link mb-2">
            <span>your stats</span>
          </Link>
        ) : null}
      </ComposeSpot>
      {songs.length ? <SongList items={songs} /> : <Empty title="no songs yet" hint="drop the first one." />}
    </>
  );
}
