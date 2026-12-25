import type { Metadata } from "next";
import { TopBar } from "@/components/AppShell";
import { ConfirmEmail } from "@/components/Recover";

export const metadata: Metadata = { title: "Your email · UDG Basement", robots: { index: false } };

export default function EmailPage() {
  return (
    <>
      <TopBar title="your email" subtitle="so you can always get back in." />
      <ConfirmEmail />
    </>
  );
}
