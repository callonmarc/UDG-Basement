import Link from "next/link";
import { Empty, TopBar } from "@/components/AppShell";
import { Avatar } from "@/components/ui";
import { timeAgo } from "@/lib/format";
import { listActivity } from "@/lib/scene";
import { pageViewer } from "@/lib/session";

export default async function ActivityPage() {
  const viewer = await pageViewer();
  if (!viewer.profile) {
    return (
      <>
        <TopBar title="activity" subtitle="follows, likes, and notes." />
        <Link href="/login" className="text-sm" style={{ color: "var(--yellow)" }}>
          log in to see activity
        </Link>
      </>
    );
  }
  const items = await listActivity(viewer.profile.id);
  return (
    <>
      <TopBar title="activity" subtitle="follows, likes, comments, and collab asks." />
      <div className="space-y-2">
        {items.length === 0 ? <Empty title="no activity yet" hint="follows and likes land here." /> : null}
        {items.map((item) => (
          <Link key={item.id} href={item.href} className="card activity-row">
            <Avatar profile={item.actor} />
            <div>
              <p className="text-sm">
                <b>{item.actor.displayName}</b> {item.text}
              </p>
              <p className="muted text-xs">{timeAgo(item.createdAt)}</p>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
