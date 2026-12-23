import Link from "next/link";
import { TopBar } from "@/components/AppShell";
import { AdminDesk } from "@/components/AdminDesk";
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
      <TopBar title="admin" subtitle="disable accounts and take down posts, listings, and feedback." />
      <AdminDesk
        accounts={await listAdminAccounts()}
        posts={await recentAdminPosts()}
        listings={await recentAdminListings()}
        feedback={await recentAdminFeedback()}
      />
    </>
  );
}
