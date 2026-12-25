import type { Metadata } from "next";
import { TopBar } from "@/components/AppShell";
import { ResetForm } from "@/components/Recover";

export const metadata: Metadata = { title: "New password · UDG Basement", robots: { index: false } };

export default function ResetPage() {
  return (
    <>
      <TopBar title="new password" subtitle="pick one you'll remember." />
      <ResetForm />
    </>
  );
}
