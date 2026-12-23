import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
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
      <TopBar title="feedback" subtitle="20 seconds they picked. then a comment or emoji. then you can post another." />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      {viewer.profile && credit && <FeedbackComposer me={viewer.profile} credit={credit} />}
      <div className="space-y-3">
        {tracks.map((track) => (
          <FeedbackCard key={track.id} item={track} me={viewer.profile} />
        ))}
        {tracks.length === 0 && <Empty title="no songs in the pile" hint="post one. first is free." />}
      </div>
    </>
  );
}
