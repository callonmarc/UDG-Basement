import { TopBar } from "@/components/AppShell";
import { SetupForm } from "@/components/SetupForm";
import { pageViewer } from "@/lib/session";

export default async function SetupPage() {
  const viewer = await pageViewer();
  if (!viewer.signedIn) {
    return (
      <>
        <TopBar title="Setup" subtitle="Sign in to Grok Build to enter the basement." />
        <p className="text-sm text-zinc-400">This app uses Grok Build sign-in. There is no separate login page.</p>
      </>
    );
  }
  return (
    <>
      <TopBar
        title={viewer.profile ? "Settings" : "Make your account"}
        subtitle="How you get paid is part of setup. Features and beats use this handle — we don't process cards."
      />
      <SetupForm
        profile={viewer.profile}
        heading={viewer.profile ? "Update your page" : "Name, role, payout"}
      />
    </>
  );
}
