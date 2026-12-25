import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { TopBar } from "@/components/AppShell";
import { pageViewer } from "@/lib/session";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  const viewer = await pageViewer();
  if (viewer.signedIn) redirect(viewer.needsSetup ? "/setup" : "/");
  return (
    <>
      <TopBar title="log in" subtitle="back in." />
      <AuthForm mode="login" producer={(await searchParams).to === "beats"} />
    </>
  );
}
