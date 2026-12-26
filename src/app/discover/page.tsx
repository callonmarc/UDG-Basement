import { Empty, TopBar } from "@/components/AppShell";
import { SearchBox } from "@/components/SearchBox";
import { UserCard } from "@/components/Social";
import { listProfiles } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function DiscoverPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const people = await listProfiles(stage, viewer.profile?.id ?? null);
  return (
    <>
      <TopBar title="search" subtitle="people who actually signed up." />
      <SearchBox />
      <div className="grid gap-3 lg:grid-cols-2">
        {people.map((user) => (
          <UserCard key={user.id} user={user} />
        ))}
      </div>
      {people.length === 0 && <Empty title="nobody here yet" hint="set up an account and you're first." />}
    </>
  );
}
