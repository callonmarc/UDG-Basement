import { SetupBanner, TopBar } from "@/components/AppShell";
import { ListingCard, ListingComposer } from "@/components/Marketplace";
import { listListings } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function BeatsPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const items = await listListings(stage, "beat", viewer.profile?.id ?? null);
  return (
    <>
      <TopBar title="Beats" subtitle="Lease it, give it away, or drop a free pack. Same payout setup as features." />
      <SetupBanner needsSetup={viewer.needsSetup} />
      {viewer.profile && <ListingComposer kind="beat" me={viewer.profile} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {items.map((item) => (
          <ListingCard key={item.id} item={item} me={viewer.profile} />
        ))}
      </div>
    </>
  );
}
