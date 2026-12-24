import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { ComposeSpot } from "@/components/ComposeSpot";
import { FeedbackCard, FeedbackComposer } from "@/components/Feedback";
import { WorkTabs } from "@/components/WorkTabs";
import { feedbackCredit, listFeedback } from "@/lib/queries";
import { attachTrackComments } from "@/lib/scene";
import { pageViewer } from "@/lib/session";

export default async function FeedbackPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const tracks = await attachTrackComments(await listFeedback(stage, viewer.profile?.id ?? null));
  const credit = viewer.profile ? await feedbackCredit(viewer.profile.id) : null;
  return (
    <>
      <WorkTabs />
      <TopBar title="feedback" subtitle="Pick 20 or 30 seconds, Get opinions on your music" />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      <ComposeSpot>{viewer.profile && credit && <FeedbackComposer me={viewer.profile} credit={credit} />}</ComposeSpot>
      <div className="track-list">
        {tracks.map((track) => (
          <FeedbackCard key={track.id} item={track} me={viewer.profile} />
        ))}
        {tracks.length === 0 && <Empty title="no songs in the pile" hint="post one. first is free." />}
      </div>
    </>
  );
}
