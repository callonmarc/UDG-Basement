import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { TopBar } from "@/components/AppShell";
import { PhoneSteps } from "@/components/PhoneSteps";
import { inApp } from "@/lib/in-app";
import { pageViewer } from "@/lib/session";
import { preview } from "@/lib/share";

export const metadata: Metadata = preview({
  title: "put UDG on your phone",
  description: "add it to your home screen and it opens like an app.",
  path: "/app",
  card: "",
});

/** The link to send somebody who can't figure out the home screen part. */
export default async function PhonePage() {
  if (await inApp()) redirect("/");
  const [viewer, asked] = await Promise.all([pageViewer(), headers()]);
  return (
    <>
      <TopBar title="get UDG on your phone" subtitle="it goes on your home screen and opens like an app." />
      <PhoneSteps agent={asked.get("user-agent") ?? ""} member={Boolean(viewer.profile) && !viewer.needsSetup} />
    </>
  );
}
