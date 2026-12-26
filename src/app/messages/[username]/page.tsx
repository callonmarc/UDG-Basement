import { notFound, redirect } from "next/navigation";
import { Chat } from "@/components/Chat";
import { blockBetween } from "@/lib/blocks";
import { isMuted, readChat } from "@/lib/messages";
import { findProfileByUsername } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function MessagesPage({ params }: { params: Promise<{ username: string }> }) {
  const viewer = await pageViewer();
  if (!viewer.profile) redirect(viewer.signedIn ? "/setup" : "/login");
  const me = viewer.profile;
  const person = await findProfileByUsername((await params).username, me.stage);
  if (!person || person.id === me.id) notFound();
  const [start, block, muted] = await Promise.all([readChat(me.id, person.id), blockBetween(me.id, person.id), isMuted(me.id, person.id)]);
  const { id, username, displayName, avatarHue, avatarUrl } = person;
  return <Chat key={id} person={{ id, username, displayName, avatarHue, avatarUrl }} start={start} blocked={block === "me"} muted={muted} />;
}
