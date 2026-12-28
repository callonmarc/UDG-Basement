import { Skeleton } from "@/components/AppShell";

/** Shows the moment a tab is tapped, while the page's data is on its way. */
export default function Loading() {
  return (
    <div aria-label="Loading" role="status">
      <Skeleton />
    </div>
  );
}
