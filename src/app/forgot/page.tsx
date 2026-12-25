import type { Metadata } from "next";
import { TopBar } from "@/components/AppShell";
import { ForgotForm } from "@/components/Recover";
import { canEmail } from "@/lib/email";

export const metadata: Metadata = { title: "Forgot password · UDG Basement" };
export const dynamic = "force-dynamic";

export default function ForgotPage() {
  return (
    <>
      <TopBar title="forgot it?" subtitle="we'll email you a link to pick a new password." />
      <ForgotForm on={canEmail()} />
    </>
  );
}
