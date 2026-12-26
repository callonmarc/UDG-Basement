import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { TopBar } from "@/components/AppShell";
import { StatLine } from "@/components/StatLine";
import { pageViewer } from "@/lib/session";
import { beatStats, countOf } from "@/lib/stats";

export const metadata: Metadata = { title: "Your beats · UDG Basement" };

export default async function StatsPage() {
  const viewer = await pageViewer();
  if (!viewer.profile || viewer.needsSetup) redirect(viewer.signedIn ? "/setup" : "/login");
  const beats = await beatStats(viewer.profile.id);
  const music = beats.some((beat) => beat.kind === "song");
  const title = music ? "your music" : "your beats";
  const sum = (name: "plays" | "week" | "downloads" | "sold" | "clips") => beats.reduce((all, beat) => all + beat[name], 0);
  if (beats.length === 0) {
    return (
      <>
        <TopBar title="your beats" subtitle="who's playing them, and who has them." />
        <div className="you-empty">
          <p>nothing up yet</p>
          <Link href="/beats?new=pack" className="btn btn-yellow">
            put some up
          </Link>
        </div>
      </>
    );
  }
  return (
    <>
      <TopBar title={title} subtitle="who's playing them, and who has them." />
      <StatLine plays={sum("plays")} week={sum("week")} downloads={sum("downloads")} sold={sum("sold")} clips={sum("clips")} />
      <div className="track-rows">
        {beats.map((beat) => (
          <article key={beat.id} className="track-row">
            <div className="track-top">
              <div className="track-words">
                <h3>
                  <Link href={`/stats/${beat.id}`} className="row-open">
                    {beat.title}
                  </Link>
                </h3>
                <p className="row-facts">
                  <span>{beat.playOnly ? "song" : beat.free ? countOf(beat.downloads, "download") : `${beat.sold} sold`}</span>
                  {beat.free || !beat.downloads ? null : <span>{countOf(beat.downloads, "download")}</span>}
                  {beat.clips ? <span>{countOf(beat.clips, "clip")}</span> : null}
                </p>
              </div>
              <b className="row-price">
                {beat.plays.toLocaleString("en-US")} <small className="muted">{beat.plays === 1 ? "play" : "plays"}</small>
              </b>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
