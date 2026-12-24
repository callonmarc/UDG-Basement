import { JoinBanner, SetupBanner } from "@/components/AppShell";
import { ClipStudio } from "@/components/ClipStudio";
import { listListings } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ beat?: string }> }) {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const beats = viewer.profile ? await listListings(stage, "beat", viewer.profile.id) : [];
  if (!viewer.profile || viewer.needsSetup) {
    return (
      <div className="p-4">
        <JoinBanner signedIn={viewer.signedIn} />
        <SetupBanner needsSetup={viewer.needsSetup} />
        <p className="muted text-sm">join first, then you can record.</p>
      </div>
    );
  }
  const wanted = (await searchParams).beat;
  const beat = beats.find((item) => item.id === wanted && (item.fileUrl || item.previewUrl));
  return <ClipStudio key={beat?.id ?? ""} me={viewer.profile} beats={beats} hopOn={beat} />;
}
