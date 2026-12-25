import type { Metadata } from "next";
import { Empty, JoinBanner, SetupBanner, TopBar } from "@/components/AppShell";
import { CypherRoom } from "@/components/Cypher";
import { getCypher } from "@/lib/cypher";
import { timeLeft } from "@/lib/format";
import { listListings } from "@/lib/queries";
import { pageViewer } from "@/lib/session";
import { preview } from "@/lib/share";

export const metadata: Metadata = preview({
  title: "the cypher on UDG",
  description: "one beat a week. everybody records on it, most likes takes it.",
  path: "/cypher",
  card: "?cypher",
});

export default async function CypherPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const me = viewer.profile?.id ?? null;
  const [cypher, beats] = await Promise.all([getCypher(stage, me), viewer.isAdmin ? listListings(stage, "beat", me) : null]);
  return (
    <>
      <TopBar title="the cypher" subtitle="one beat a week. everybody records on it, most likes takes it." />
      <JoinBanner signedIn={viewer.signedIn} />
      <SetupBanner needsSetup={viewer.needsSetup} />
      {cypher ? (
        <CypherRoom
          cypher={cypher}
          me={viewer.profile}
          left={timeLeft(cypher.endsAt)}
          beats={beats?.filter((item) => (item.fileUrl || item.previewUrl)) ?? null}
        />
      ) : (
        <Empty title="no beat yet" hint="post a beat and it can be the first one." />
      )}
    </>
  );
}
