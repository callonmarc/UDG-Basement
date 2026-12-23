import { TopBar } from "@/components/AppShell";
import { Avatar, NameLink } from "@/components/ui";
import { listInquiries } from "@/lib/queries";
import { pageViewer } from "@/lib/session";
import { timeAgo } from "@/lib/format";
import Link from "next/link";

export default async function InboxPage() {
  const viewer = await pageViewer();
  if (!viewer.profile) {
    return (
      <>
        <TopBar title="Requests" subtitle="People hitting you for features and beats land here." />
        <Link href="/setup" className="text-sm font-bold text-neon">
          Finish setup first.
        </Link>
      </>
    );
  }
  const items = await listInquiries(viewer.profile.id);
  return (
    <>
      <TopBar title="Requests" subtitle="When someone books a feature or grabs a beat, it shows up here with their note." />
      <div className="space-y-3">
        {items.length === 0 && <p className="text-sm text-zinc-500">No requests yet.</p>}
        {items.map((item) => (
          <article key={item.id} className="surface p-4">
            <div className="flex items-center gap-3">
              <Avatar profile={item.buyer} />
              <div>
                <NameLink profile={item.buyer} />
                <p className="text-xs text-zinc-500">
                  {item.listingKind} · {item.listingTitle} · {timeAgo(item.createdAt)}
                </p>
              </div>
            </div>
            {item.note && <p className="mt-3 text-sm leading-6 text-zinc-200">{item.note}</p>}
          </article>
        ))}
      </div>
    </>
  );
}
