import { redirect } from "next/navigation";

/** Activity lives in the inbox now. Old links still work. */
export default function ActivityPage() {
  redirect("/inbox?tab=activity");
}
