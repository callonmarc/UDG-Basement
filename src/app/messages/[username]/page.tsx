import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Chat } from "@/components/Chat";
import { MarkSeen } from "@/components/MarkSeen";
import { KeepFresh } from "@/components/RequestCard";
import { Avatar, NameLink } from "@/components/ui";
import { isBlocked, listDirectMessages } from "@/lib/messages";
import { findProfileByUsername } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function MessagesPage({ params }: { params: Promise<{ username: string }> }) {
  const viewer = await pageViewer();
  if (!viewer.profile) redirect(viewer.signedIn ? "/setup" : "/login");
  const person = await findProfileByUsername((await params).username, viewer.profile.stage);
  if (!person || person.id === viewer.profile.id) notFound();
  const [messages, blocked] = await Promise.all([
    listDirectMessages(viewer.profile.id, person.id),
    isBlocked(viewer.profile.id, person.id),
  ]);
  return (
    <>
      <KeepFresh seconds={8} />
      <MarkSeen path={`/api/messages/${person.username}`} method="PATCH" stamp={messages.at(-1)?.id ?? ""} />
      <div className="mb-4 flex items-center gap-3">
        <Link href="/inbox?tab=messages" className="btn btn-ghost" aria-label="All messages">
          ←
        </Link>
        <Avatar profile={person} />
        <div className="min-w-0">
          <NameLink profile={person} />
          <p className="muted text-xs">@{person.username}</p>
        </div>
      </div>
      <Chat username={person.username} name={person.displayName} messages={messages} blocked={blocked} />
    </>
  );
}
