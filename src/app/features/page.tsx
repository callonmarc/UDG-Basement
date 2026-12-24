import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { ComposeSpot } from "@/components/ComposeSpot";
import { FeatureBoard } from "@/components/FeatureBoard";
import { ListingComposer } from "@/components/Marketplace";
import { WorkTabs } from "@/components/WorkTabs";
import { listListings } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function FeaturesPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const items = await listListings(stage, "feature", viewer.profile?.id ?? null);
  return (
    <>
      <WorkTabs />
      <TopBar title="features" subtitle="Find Collaborators" />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <ComposeSpot>{viewer.profile && <ListingComposer kind="feature" me={viewer.profile} />}</ComposeSpot>
      {items.length === 0 ? <Empty title="no features yet" hint="post one." /> : <FeatureBoard items={items} me={viewer.profile} />}
    </>
  );
}
