import { Empty, TopBar } from "@/components/AppShell";
import { SearchBox } from "@/components/SearchBox";
import { PeopleList } from "@/components/Social";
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
      <div className="people">
        <PeopleList people={people} />
      </div>
      {people.length === 0 && <Empty title="nobody here yet" hint="set up an account and you're first." />}
    </>
  );
}
