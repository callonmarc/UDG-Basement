import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TopBar } from "@/components/AppShell";
import { ShareButton } from "@/components/ShareButton";
import { StatLine } from "@/components/StatLine";
import { Ago, Avatar } from "@/components/ui";
import { pageViewer } from "@/lib/session";
import { listingPath } from "@/lib/format";
import { beatStats, whoHas } from "@/lib/stats";

export const metadata: Metadata = { title: "Your beat · UDG Basement" };

export default async function BeatStatsPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await pageViewer();
  if (!viewer.profile || viewer.needsSetup) redirect(viewer.signedIn ? "/setup" : "/login");
  const { id } = await params;
  const [[beat], people] = await Promise.all([beatStats(viewer.profile.id, id), whoHas(id, viewer.profile.id)]);
  if (!beat) notFound();
  return (
    <>
      <TopBar title={beat.title} subtitle={beat.playOnly ? "only plays on here." : beat.free ? "free to download." : "for sale."} />
      <StatLine plays={beat.plays} week={beat.week} downloads={beat.downloads} sold={beat.sold} clips={beat.clips} />
      <div className="row-acts mb-5">
        <Link href={listingPath(beat.kind, beat.id)} className="row-link">
          <span>see it</span>
        </Link>
        {beat.clips ? (
          <Link href={`/clips?beat=${beat.id}`} className="row-link">
            <span>clips</span>
          </Link>
        ) : null}
        <ShareButton path={listingPath(beat.kind, beat.id)} title={`${beat.title} on UDG`} label="share" className="row-link gap-2" />
      </div>
      {beat.playOnly && !people.length ? null : <h2 className="mb-2 text-lg font-bold">who has it</h2>}
      {beat.playOnly && !people.length ? null : people.length === 0 ? (
        <p className="muted text-sm">{beat.free ? "nobody yet. everybody who downloads it shows up here." : "nobody yet. everybody you mark paid shows up here."}</p>
      ) : (
        <ul className="holders">
          {people.map((person) => (
            <li key={person.username}>
              <Link href={`/profile/${person.username}`} className="holder">
                <Avatar profile={person} size={42} />
                <span>
                  <b>{person.displayName}</b>
                  <small>
                    {person.bought ? "bought it" : "downloaded it"} <Ago at={person.at} />
                    {person.location ? ` · ${person.location}` : ""}
                  </small>
                </span>
              </Link>
              <Link href={`/messages/${person.username}`} className="btn btn-ghost">
                <span>message</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
