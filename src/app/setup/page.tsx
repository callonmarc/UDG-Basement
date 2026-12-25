import Link from "next/link";
import { TopBar } from "@/components/AppShell";
import { DeleteAccount } from "@/components/DeleteAccount";
import { NotifySwitch } from "@/components/NotifySwitch";
import { SetupForm } from "@/components/SetupForm";
import { SignOut } from "@/components/SignOut";
import { countReports } from "@/lib/reports";
import { pageViewer } from "@/lib/session";

export default async function SetupPage() {
  const viewer = await pageViewer();
  if (!viewer.signedIn) {
    return (
      <>
        <TopBar title="account" subtitle="join or log in to post." />
        <div className="card">
          <p className="text-sm">You need an account to post, sell, or leave feedback.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/join" className="btn btn-yellow">
              join
            </Link>
            <Link href="/login" className="btn btn-blue">
              log in
            </Link>
          </div>
        </div>
      </>
    );
  }
  const reports = viewer.isAdmin ? await countReports() : 0;
  return (
    <>
      <TopBar
        title={viewer.profile?.onboarded ? "settings" : "account"}
        subtitle={viewer.profile?.onboarded ? "name, role, how you get paid." : "artist, producer, or fan first."}
      />
      <SetupForm profile={viewer.profile} heading={viewer.profile?.onboarded ? "your page" : "set it up"} />
      {viewer.profile?.onboarded ? <NotifySwitch /> : null}
      {viewer.isAdmin ? (
        <Link href="/admin" className="btn btn-ghost mb-3 mr-2">
          admin{reports ? ` · ${reports} to look at` : ""}
        </Link>
      ) : null}
      <SignOut />
      <p className="fine-links">
        <Link href="/terms">terms</Link>
        <Link href="/privacy">privacy</Link>
        <Link href="/contact">talk to us</Link>
        {viewer.isAdmin || viewer.simulated ? null : <DeleteAccount username={viewer.name} profileId={viewer.profile?.id ?? null} />}
      </p>
    </>
  );
}
