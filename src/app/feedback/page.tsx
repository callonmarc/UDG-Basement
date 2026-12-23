import { SetupBanner, TopBar } from "@/components/AppShell";
import { FeedbackCard, FeedbackComposer } from "@/components/Feedback";
import { feedbackCredit, listFeedback } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function FeedbackPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const tracks = await listFeedback(stage, viewer.profile?.id ?? null);
  const credit = viewer.profile ? await feedbackCredit(viewer.profile.id) : null;
  return (
    <>
      <TopBar
        title="Feedback"
        subtitle="Post one song. Then listen to the 20 seconds someone else picked and leave a comment or emoji before you post another."
      />
      <SetupBanner needsSetup={viewer.needsSetup} />
      {viewer.profile && credit && <FeedbackComposer me={viewer.profile} credit={credit} />}
      <div className="space-y-4">
        {tracks.map((track) => (
          <FeedbackCard key={track.id} item={track} me={viewer.profile} />
        ))}
      </div>
    </>
  );
}
