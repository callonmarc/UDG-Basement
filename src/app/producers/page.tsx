import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { TopBar } from "@/components/AppShell";
import { canEmail } from "@/lib/email";
import { pageViewer } from "@/lib/session";
import { preview } from "@/lib/share";

export const metadata: Metadata = preview({
  title: "put your beats on UDG",
  description: "sell them or give them away. artists pay you direct and UDG doesn't take a cut.",
  path: "/producers",
  card: "?producers",
});

/** The link to send a producer. It ends with their beats going up. */
export default async function ProducersPage() {
  const viewer = await pageViewer();
  if (viewer.signedIn) redirect(viewer.needsSetup ? "/setup" : "/beats?new=pack");
  return (
    <>
      <TopBar title="put your beats on UDG" subtitle="make an account, then drop them all in at once." />
      <ul className="pitch">
        <li>sell them or give them away</li>
        <li>artists pay you direct. UDG doesn&apos;t take a cut</li>
        <li>see your plays, and everybody who downloads one</li>
      </ul>
      <AuthForm mode="join" producer canEmail={canEmail()} />
    </>
  );
}
