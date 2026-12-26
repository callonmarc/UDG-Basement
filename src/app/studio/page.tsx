import { JoinBanner, SetupBanner } from "@/components/AppShell";
import { ClipStudio } from "@/components/ClipStudio";
import { listListings } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ beat?: string; song?: string }> }) {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const me = viewer.profile?.id;
  const [beats, songs] = me
    ? await Promise.all([listListings(stage, "beat", me), listListings(stage, "song", me).then((items) => items.filter((item) => item.userId === me))])
    : [[], []];
  if (!viewer.profile || viewer.needsSetup) {
    return (
      <div className="p-4">
        <JoinBanner signedIn={viewer.signedIn} />
        <SetupBanner needsSetup={viewer.needsSetup} />
        <p className="muted text-sm">join first, then you can record.</p>
      </div>
    );
  }
  const { beat: beatId, song: songId } = await searchParams;
  const pick = songs.find((item) => item.id === songId) ?? beats.find((item) => item.id === beatId && (item.fileUrl || item.previewUrl));
  return <ClipStudio key={pick?.id ?? ""} me={viewer.profile} beats={beats} songs={songs} hopOn={pick} />;
}
