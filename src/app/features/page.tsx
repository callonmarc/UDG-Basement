import type { Metadata } from "next";
import { Empty, JoinBanner, SetupBanner } from "@/components/AppShell";
import { ComposeSpot } from "@/components/ComposeSpot";
import { FeatureBoard } from "@/components/FeatureBoard";
import { ListingComposer } from "@/components/Marketplace";
import { WorkTabs } from "@/components/WorkTabs";
import { getListing, listListings } from "@/lib/queries";
import { pageViewer } from "@/lib/session";
import { listingPreview } from "@/lib/share";

type Ask = { searchParams: Promise<{ at?: string }> };

export async function generateMetadata({ searchParams }: Ask): Promise<Metadata> {
  const { at } = await searchParams;
  const item = at ? await getListing(String(at), null) : null;
  return item ? listingPreview(item) : { title: "Features · UDG Basement" };
}

export default async function FeaturesPage({ searchParams }: Ask) {
  const { at } = await searchParams;
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const items = await listListings(stage, "feature", viewer.profile?.id ?? null);
  return (
    <>
      <WorkTabs />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <ComposeSpot>{viewer.profile && <ListingComposer kind="feature" me={viewer.profile} />}</ComposeSpot>
      {items.length === 0 ? <Empty title="no features yet" hint="post one." /> : <FeatureBoard key={at ?? ""} items={items} me={viewer.profile} at={at} />}
    </>
  );
}
