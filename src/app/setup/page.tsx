import { TopBar } from "@/components/AppShell";
import { SetupForm } from "@/components/SetupForm";
import { pageViewer } from "@/lib/session";

export default async function SetupPage() {
  const viewer = await pageViewer();
  if (!viewer.signedIn) {
    return (
      <>
        <TopBar title="account" subtitle="sign in with grok build. no extra login." />
      </>
    );
  }
  return (
    <>
      <TopBar
        title={viewer.profile ? "settings" : "account"}
        subtitle="name, role, how you get paid."
      />
      <SetupForm profile={viewer.profile} heading={viewer.profile ? "your page" : "set it up"} />
    </>
  );
}
