import Link from "next/link";
import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { ComposeSpot } from "@/components/ComposeSpot";
import { ShowCard, ShowComposer } from "@/components/ShowsBoard";
import { listShows } from "@/lib/scene";
import { pageViewer } from "@/lib/session";

export default async function ShowsPage({ searchParams }: { searchParams: Promise<{ radius?: string }> }) {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const params = await searchParams;
  const radius = params.radius === "all" || (!params.radius && !viewer.profile?.location) ? null : Number(params.radius || 50);
  const shows = await listShows(stage, viewer.profile, radius == null || Number.isFinite(radius) ? radius : 50);
  return (
    <>
      <TopBar title="shows" subtitle="flyer, date, city, and who is going." />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <div className="beat-filters">
        <Link href="/shows?radius=25" className={params.radius === "25" ? "on" : ""}>
          25 mi
        </Link>
        <Link href="/shows?radius=50" className={params.radius === "50" || (!params.radius && radius === 50) ? "on" : ""}>
          50 mi
        </Link>
        <Link href="/shows?radius=100" className={params.radius === "100" ? "on" : ""}>
          100 mi
        </Link>
        <Link href="/shows?radius=all" className={params.radius === "all" ? "on" : ""}>
          all
        </Link>
      </div>
      {viewer.profile && !viewer.profile.location ? (
        <p className="muted mb-3 text-sm">add your city in settings to filter shows by miles.</p>
      ) : null}
      <ComposeSpot>{viewer.profile ? <ShowComposer me={viewer.profile} /> : null}</ComposeSpot>
      <div className="space-y-3">
        {shows.map((show) => (
          <ShowCard key={show.id} show={show} me={viewer.profile} />
        ))}
        {shows.length === 0 && <Empty title="no shows in this radius" hint="post one, or widen the miles." />}
      </div>
    </>
  );
}
