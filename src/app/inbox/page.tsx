import Link from "next/link";
import { Empty, TopBar } from "@/components/AppShell";
import { ChatList } from "@/components/ChatList";
import { MarkSeen } from "@/components/MarkSeen";
import { NotifySwitch } from "@/components/NotifySwitch";
import { KeepFresh, RequestCard } from "@/components/RequestCard";
import { Ago, Avatar } from "@/components/ui";
import { listConversations, listNewPeople, unreadCounts } from "@/lib/messages";
import { listInquiries } from "@/lib/queries";
import { listActivity } from "@/lib/scene";
import { pageViewer } from "@/lib/session";

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const viewer = await pageViewer();
  if (!viewer.profile) {
    return (
      <>
        <TopBar title="inbox" subtitle="activity, requests and messages." />
        <Link href="/setup" className="text-sm" style={{ color: "var(--yellow)" }}>
          finish setup first
        </Link>
      </>
    );
  }
  const { tab } = await searchParams;
  const side = tab === "messages" || tab === "activity" ? tab : "requests";
  const unread = await unreadCounts(viewer.profile.id);
  return (
    <>
      <div className="work-tabs" role="tablist" aria-label="Inbox">
        {(["activity", "requests", "messages"] as const).map((name) => (
          <Link
            key={name}
            href={name === "requests" ? "/inbox" : `/inbox?tab=${name}`}
            className={side === name ? "on" : ""}
            replace
            role="tab"
            aria-selected={side === name}
          >
            <span>{name}</span>
            {side !== name && unread[name] ? <i className="unread-dot" aria-label="unread" /> : null}
          </Link>
        ))}
      </div>
      <TopBar title={side} subtitle={SUBTITLES[side]} />
      <KeepFresh />
      <NotifySwitch quiet />
      {side === "activity" ? (
        <Activity userId={viewer.profile.id} />
      ) : side === "messages" ? (
        <Messages userId={viewer.profile.id} />
      ) : (
        <Requests userId={viewer.profile.id} />
      )}
    </>
  );
}

const SUBTITLES = {
  activity: "follows, likes, comments, and collab asks.",
  requests: "bookings land here.",
  messages: "just you and them.",
};

async function Activity({ userId }: { userId: string }) {
  const items = await listActivity(userId);
  return (
    <div className="space-y-2">
      <MarkSeen path="/api/unread?side=activity" method="POST" stamp={items[0]?.id ?? ""} />
      {items.length === 0 ? <Empty title="no activity yet" hint="follows and likes land here." /> : null}
      {items.map((item) => (
        <Link key={item.id} href={item.href} className="card activity-row">
          <Avatar profile={item.actor} />
          <div>
            <p className="text-sm">
              <b>{item.actor.displayName}</b> {item.text}
            </p>
            <p className="muted text-xs">
              <Ago at={item.createdAt} />
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
}

async function Messages({ userId }: { userId: string }) {
  const [chats, people] = await Promise.all([listConversations(userId), listNewPeople(userId)]);
  return <ChatList chats={chats} people={people} meId={userId} />;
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
