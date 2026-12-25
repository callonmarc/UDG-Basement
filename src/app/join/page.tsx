import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { TopBar } from "@/components/AppShell";
import { canEmail } from "@/lib/email";
import { pageViewer } from "@/lib/session";

export default async function JoinPage() {
  const viewer = await pageViewer();
  if (viewer.signedIn) redirect(viewer.needsSetup ? "/setup" : "/");
  return (
    <>
      <TopBar title="join" subtitle="make an account. this is yours." />
      <AuthForm mode="join" canEmail={canEmail()} />
    </>
  );
}
