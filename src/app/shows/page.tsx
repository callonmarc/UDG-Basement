import { TopBar } from "@/components/AppShell";
import { ShowsForm } from "@/components/ShowsForm";
import { hasShowInterest } from "@/lib/queries";
import { pageViewer } from "@/lib/session";

export default async function ShowsPage() {
  const viewer = await pageViewer();
  const interested = viewer.profile ? await hasShowInterest(viewer.profile.id) : false;
  return (
    <>
      <TopBar
        title="Shows"
        subtitle="Venue promos come on after the room is actually moving. Leave your city so we know where to start."
      />
      <ShowsForm interested={interested} signedIn={Boolean(viewer.profile)} />
    </>
  );
}
