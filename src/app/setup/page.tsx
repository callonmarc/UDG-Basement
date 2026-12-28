import Link from "next/link";
import { TopBar } from "@/components/AppShell";
import { BlockedList } from "@/components/Block";
import { DeleteAccount } from "@/components/DeleteAccount";
import { EmailBox } from "@/components/EmailBox";
import { NotifySwitch } from "@/components/NotifySwitch";
import { SetupForm } from "@/components/SetupForm";
import { SignOut } from "@/components/SignOut";
import { actorFromCookies } from "@/lib/auth";
import { listBlocked } from "@/lib/blocks";
import { canEmail } from "@/lib/email";
import { inApp } from "@/lib/in-app";
import { accountEmail } from "@/lib/recover";
import { countReports } from "@/lib/reports";
import { pageViewer } from "@/lib/session";

export default async function SetupPage() {
  const [viewer, app] = await Promise.all([pageViewer(), inApp()]);
  if (!viewer.signedIn) {
    return (
      <>
        <TopBar title="account" subtitle="join or log in to post." />
        <div className="card">
          <p className="text-sm">You need an account to post{app ? "" : ", sell,"} or leave feedback.</p>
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
  const accountId = (await actorFromCookies())?.accountId;
  const mail = accountId ? await accountEmail(accountId) : null;
  const blocked = viewer.profile ? await listBlocked(viewer.profile.id) : [];
  const reports = viewer.isAdmin ? await countReports() : 0;
  return (
    <>
      <TopBar
        title={viewer.profile?.onboarded ? "settings" : "account"}
        subtitle={viewer.profile?.onboarded ? app ? "name, role, your page." : "name, role, how you get paid." : "artist, producer, or fan first."}
      />
      <SetupForm profile={viewer.profile} heading={viewer.profile?.onboarded ? "your page" : "set it up"} />
      {mail && viewer.profile?.onboarded && (canEmail() || mail.email) ? <EmailBox email={mail.email} waiting={mail.waiting} username={viewer.name} /> : null}
      {viewer.profile?.onboarded ? <NotifySwitch /> : null}
      <BlockedList people={blocked} />
      {viewer.isAdmin ? (
        <Link href="/admin" className="btn btn-ghost mb-3 mr-2">
          <span>admin{reports ? ` · ${reports} to look at` : ""}</span>
        </Link>
      ) : null}
      <SignOut />
      <p className="fine-links">
        {app ? null : <Link href="/app">put it on your phone</Link>}
        <Link href="/terms">terms</Link>
        <Link href="/privacy">privacy</Link>
        <Link href="/contact">talk to us</Link>
        {viewer.isAdmin || viewer.simulated ? null : <DeleteAccount username={viewer.name} profileId={viewer.profile?.id ?? null} />}
      </p>
    </>
  );
}
