import { Empty, TopBar } from "@/components/AppShell";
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
        <TopBar title="requests" subtitle="people hitting you for features and beats." />
        <Link href="/setup" className="text-sm" style={{ color: "var(--yellow)" }}>
          finish setup first
        </Link>
      </>
    );
  }
  const items = await listInquiries(viewer.profile.id);
  return (
    <>
      <TopBar title="requests" subtitle="bookings land here." />
      <div className="space-y-3">
        {items.length === 0 && <Empty title="no requests" hint="when someone books, it shows up here." />}
        {items.map((item) => (
          <article key={item.id} className="card">
            <div className="flex items-center gap-3">
              <Avatar profile={item.buyer} />
              <div>
                <NameLink profile={item.buyer} />
                <p className="muted text-xs">
                  {item.listingKind} · {item.listingTitle} · {timeAgo(item.createdAt)}
                </p>
              </div>
            </div>
            {item.note && <p className="mt-3 text-sm leading-6">{item.note}</p>}
          </article>
        ))}
      </div>
    </>
  );
}
