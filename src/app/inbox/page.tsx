import Link from "next/link";
import { Empty, TopBar } from "@/components/AppShell";
import { MarkSeen } from "@/components/MarkSeen";
import { NotifySwitch } from "@/components/NotifySwitch";
import { KeepFresh, RequestCard } from "@/components/RequestCard";
import { Avatar } from "@/components/ui";
import { timeAgo } from "@/lib/format";
import { listConversations, unreadCounts } from "@/lib/messages";
import { listInquiries } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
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
  const messages = (await searchParams).tab === "messages";
  const unread = await unreadCounts(viewer.profile.id);
  return (
    <>
      <div className="work-tabs" role="tablist" aria-label="Inbox">
        <Link href="/inbox" className={messages ? "" : "on"} role="tab" aria-selected={!messages}>
          requests{messages && unread.requests ? <i className="unread-dot" aria-label="unread" /> : null}
        </Link>
        <Link href="/inbox?tab=messages" className={messages ? "on" : ""} role="tab" aria-selected={messages}>
          messages{!messages && unread.messages ? <i className="unread-dot" aria-label="unread" /> : null}
        </Link>
      </div>
      <TopBar title={messages ? "messages" : "requests"} subtitle={messages ? "just you and them." : "bookings land here."} />
      <KeepFresh />
      <NotifySwitch quiet />
      {messages ? <Messages userId={viewer.profile.id} /> : <Requests userId={viewer.profile.id} />}
    </>
  );
}

async function Messages({ userId }: { userId: string }) {
  const chats = await listConversations(userId);
  if (chats.length === 0) return <Empty title="no messages" hint="open someone's page and tap message." />;
  return (
    <div className="space-y-2">
      {chats.map((chat) => (
        <Link key={chat.id} href={`/messages/${chat.person.username}`} className="card activity-row">
          <Avatar profile={chat.person} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm">
              <b>{chat.person.displayName}</b>
            </p>
            <p className={`truncate text-sm ${chat.unread ? "font-semibold" : "muted"}`}>
              {chat.mine ? "you: " : ""}
              {chat.last}
            </p>
          </div>
          <span className="muted text-xs">{timeAgo(chat.createdAt)}</span>
          {chat.unread ? <i className="unread-dot" aria-label="unread" /> : null}
        </Link>
      ))}
    </div>
  );
}

async function Requests({ userId }: { userId: string }) {
  const items = await listInquiries(userId);
  const selling = items.filter((item) => item.side === "selling");
  const buying = items.filter((item) => item.side === "buying");
  // Changes whenever something new shows up while the page is open.
  const stamp = items.map((item) => `${item.id}${item.status}${item.messages.length}`).join();
  return (
    <>
      <MarkSeen path="/api/unread" method="POST" stamp={stamp} />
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
