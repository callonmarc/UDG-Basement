import { JoinBanner, SetupBanner } from "@/components/AppShell";
import { ClipStudio } from "@/components/ClipStudio";
import { listListings } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function StudioPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const beats = viewer.profile
    ? (await listListings(stage, "beat", viewer.profile.id)).filter((item) => item.userId === viewer.profile?.id)
    : [];
  if (!viewer.profile) {
    return (
      <div className="p-4">
        <JoinBanner signedIn={viewer.signedIn} />
        <SetupBanner needsSetup={viewer.needsSetup} />
        <p className="muted text-sm">join first, then you can record.</p>
      </div>
    );
  }
  return <ClipStudio me={viewer.profile} beats={beats} />;
}
