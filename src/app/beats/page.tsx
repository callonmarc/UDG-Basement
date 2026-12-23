import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { ListingCard, ListingComposer } from "@/components/Marketplace";
import { listListings } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function BeatsPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const items = await listListings(stage, "beat", viewer.profile?.id ?? null);
  return (
    <>
      <TopBar title="beats" subtitle="lease it or give it away." />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      {viewer.profile && <ListingComposer kind="beat" me={viewer.profile} />}
      <div className="grid gap-3 lg:grid-cols-2">
        {items.map((item) => (
          <ListingCard key={item.id} item={item} me={viewer.profile} />
        ))}
      </div>
      {items.length === 0 && <Empty title="no beats up" hint="drop a paid lease or a free pack." />}
    </>
  );
}
