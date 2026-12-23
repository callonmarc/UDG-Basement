import { SetupBanner, TopBar } from "@/components/AppShell";
import { ListingCard, ListingComposer } from "@/components/Marketplace";
import { listListings } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function FeaturesPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const items = await listListings(stage, "feature", viewer.profile?.id ?? null);
  return (
    <>
      <TopBar title="Features" subtitle="Sell a verse, post a free open, find someone who actually fits the record." />
      <SetupBanner needsSetup={viewer.needsSetup} />
      {viewer.profile && <ListingComposer kind="feature" me={viewer.profile} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {items.map((item) => (
          <ListingCard key={item.id} item={item} me={viewer.profile} />
        ))}
      </div>
    </>
  );
}
