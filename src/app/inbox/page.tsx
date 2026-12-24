import { Empty, TopBar } from "@/components/AppShell";
import { KeepFresh, RequestCard } from "@/components/RequestCard";
import { listInquiries } from "@/lib/queries";
import { pageViewer } from "@/lib/session";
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
  const selling = items.filter((item) => item.side === "selling");
  const buying = items.filter((item) => item.side === "buying");
  return (
    <>
      <TopBar title="requests" subtitle="bookings land here." />
      <KeepFresh />
      {items.length === 0 && <Empty title="no requests" hint="when someone books, it shows up here." />}
      {selling.length > 0 ? (
        <section className="mb-5 space-y-3">
          <h2 className="text-sm font-semibold">for you</h2>
          {selling.map((item) => (
            <RequestCard key={item.id} item={item} />
          ))}
        </section>
      ) : null}
      {buying.length > 0 ? (
        <section className="mb-5 space-y-3">
          <h2 className="text-sm font-semibold">you sent</h2>
          {buying.map((item) => (
            <RequestCard key={item.id} item={item} />
          ))}
        </section>
      ) : null}
    </>
  );
}
