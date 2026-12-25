import type { Metadata } from "next";
import { TopBar } from "@/components/AppShell";
import { ContactForm } from "@/components/ContactForm";
import { CONTACT_TOPICS } from "@/lib/types";

export const metadata: Metadata = { title: "Talk to us · UDG Basement" };

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ about?: string }> }) {
  const { about } = await searchParams;
  return (
    <>
      <TopBar title="talk to us" subtitle="you don't need an account for this." />
      <ContactForm start={about === "song" ? CONTACT_TOPICS[0] : about === "account" ? CONTACT_TOPICS[2] : CONTACT_TOPICS[1]} />
    </>
  );
}
