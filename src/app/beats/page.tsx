import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { ListingCard, ListingComposer } from "@/components/Marketplace";
import { WorkTabs } from "@/components/WorkTabs";
import { listListings } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function BeatsPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const items = await listListings(stage, "beat", viewer.profile?.id ?? null);
  return (
    <>
      <WorkTabs />
      <TopBar title="beats" subtitle="upload the file. drag the 20 or 30 seconds they hear." />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      {viewer.profile && <ListingComposer kind="beat" me={viewer.profile} />}
      <div className="grid gap-3 lg:grid-cols-2">
        {items.map((item) => (
          <ListingCard key={item.id} item={item} me={viewer.profile} />
        ))}
      </div>
      {items.length === 0 && <Empty title="no beats yet" hint="upload one." />}
    </>
  );
}
