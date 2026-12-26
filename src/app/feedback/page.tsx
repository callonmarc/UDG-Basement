import { JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { ComposeSpot } from "@/components/ComposeSpot";
import { FeedbackComposer, FeedbackRoom } from "@/components/Feedback";
import { feedbackCredit, listFeedback } from "@/lib/queries";
import { attachTrackComments } from "@/lib/scene";
import { pageViewer } from "@/lib/session";

export default async function FeedbackPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const tracks = await attachTrackComments(await listFeedback(stage, viewer.profile?.id ?? null), viewer.profile?.id ?? null);
  const credit = viewer.profile ? await feedbackCredit(viewer.profile.id) : null;
  const { tab } = await searchParams;
  return (
    <>
      <TopBar title="feedback" subtitle="play somebody's part, say what you think." />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <ComposeSpot>{viewer.profile && credit && <FeedbackComposer me={viewer.profile} credit={credit} />}</ComposeSpot>
      <FeedbackRoom key={tab ?? ""} tracks={tracks} me={viewer.profile} tab={viewer.profile && tab === "yours" ? "yours" : "hear"} />
    </>
  );
}
