import Link from "next/link";
import { TopBar } from "@/components/AppShell";
import { AdminDesk } from "@/components/AdminDesk";
import { StorageDesk } from "@/components/StorageDesk";
import { ShareButton } from "@/components/ShareButton";
import { listReports } from "@/lib/reports";
import {
  listAdminAccounts,
  recentAdminFeedback,
  recentAdminListings,
  recentAdminPosts,
} from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function AdminPage() {
  const viewer = await pageViewer();
  if (!viewer.signedIn) {
    return (
      <>
        <TopBar title="admin" subtitle="moderation for this app." />
        <Link href="/login" className="btn btn-yellow">
          log in
        </Link>
      </>
    );
  }
  if (!viewer.isAdmin) {
    return (
      <>
        <TopBar title="admin" subtitle="moderation for this app." />
        <p className="muted text-sm">This page is only for the app admin.</p>
      </>
    );
  }
  return (
    <>
      <TopBar title="admin" subtitle="reports first, then everything else." />
      <p className="mb-5 text-sm">
        the link for producers: <b>/producers</b>
        <ShareButton path="/producers" title="put your beats on UDG" label="share it" className="row-link ml-3 gap-2" />
      </p>
      <AdminDesk
        reports={await listReports()}
        accounts={await listAdminAccounts()}
        posts={await recentAdminPosts()}
        listings={await recentAdminListings()}
        feedback={await recentAdminFeedback()}
      />
      <div className="mt-6">
        <StorageDesk />
      </div>
    </>
  );
}
