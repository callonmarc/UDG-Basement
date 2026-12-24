import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { ComposeSpot } from "@/components/ComposeSpot";
import { ListingComposer } from "@/components/Marketplace";
import { BeatBoard } from "@/components/BeatBoard";
import { PreviewBackfill } from "@/components/PreviewBackfill";
import { WorkTabs } from "@/components/WorkTabs";
import { listListings, listMissingPreviews } from "@/lib/queries";
import { attachListingComments } from "@/lib/scene";
import { pageViewer } from "@/lib/session";

export default async function BeatsPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const items = await attachListingComments(await listListings(stage, "beat", viewer.profile?.id ?? null), viewer.profile?.id ?? null);
  const missing = viewer.profile ? await listMissingPreviews(viewer.profile.id, viewer.isAdmin) : [];
  return (
    <>
      <PreviewBackfill items={missing} />
      <WorkTabs />
      <TopBar title="beats" subtitle="upload the file. drag the 20 or 30 seconds they hear." />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <ComposeSpot>{viewer.profile && <ListingComposer kind="beat" me={viewer.profile} />}</ComposeSpot>
      {items.length === 0 ? <Empty title="no beats yet" hint="upload one." /> : <BeatBoard items={items} me={viewer.profile} />}
    </>
  );
}
