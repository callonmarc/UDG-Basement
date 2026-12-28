import type { Metadata } from "next";
import Link from "next/link";
import { Empty, JoinBanner, SetupBanner } from "@/components/AppShell";
import { ComposeSpot } from "@/components/ComposeSpot";
import { ListingComposer } from "@/components/Marketplace";
import { BeatBoard } from "@/components/BeatBoard";
import { PreviewBackfill } from "@/components/PreviewBackfill";
import { WorkTabs } from "@/components/WorkTabs";
import { getListing, listListings, listMissingPreviews } from "@/lib/queries";
import { attachListingComments } from "@/lib/scene";
import { pageViewer } from "@/lib/session";
import { listingPreview } from "@/lib/share";

type Ask = { searchParams: Promise<{ at?: string }> };

export async function generateMetadata({ searchParams }: Ask): Promise<Metadata> {
  const { at } = await searchParams;
  const item = at ? await getListing(String(at), null) : null;
  return item ? listingPreview(item) : { title: "Beats · UDG Basement" };
}

export default async function BeatsPage({ searchParams }: Ask) {
  const { at } = await searchParams;
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const items = await attachListingComments(await listListings(stage, "beat", viewer.profile?.id ?? null), viewer.profile?.id ?? null);
  const missing = viewer.profile ? await listMissingPreviews(viewer.profile.id, viewer.isAdmin) : [];
  return (
    <>
      <PreviewBackfill items={missing} />
      <WorkTabs />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <ComposeSpot>
        {viewer.profile && <ListingComposer kind="beat" me={viewer.profile} />}
        {items.some((item) => item.userId === viewer.profile?.id) ? (
          <Link href="/stats" className="row-link mb-2">
            <span>your stats</span>
          </Link>
        ) : null}
      </ComposeSpot>
      {items.length === 0 ? <Empty title="no beats yet" hint="upload one." /> : <BeatBoard key={at ?? ""} items={items} me={viewer.profile} at={at} />}
    </>
  );
}
