import { TopBar } from "@/components/AppShell";
import { SearchBox } from "@/components/SearchBox";
import { UserCard } from "@/components/Social";
import { listProfiles } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function DiscoverPage() {
  const viewer = await pageViewer();
  const stage = viewer.profile?.stage ?? "production";
  const people = await listProfiles(stage);
  return (
    <>
      <TopBar title="Discover" subtitle="Find artists, producers, writers, DJs, and engineers in the room." />
      <SearchBox />
      <h2 className="mb-3 text-xl font-black">People in the room</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        {people.map((user) => (
          <UserCard key={user.id} user={user} />
        ))}
      </div>
    </>
  );
}
