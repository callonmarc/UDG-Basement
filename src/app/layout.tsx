import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { pageViewer } from "@/lib/session";

export const metadata: Metadata = {
  title: "UDG Basement — underground music community",
  description: "Talk, trillers, features, beats, and honest 20-second feedback.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await pageViewer();
  return (
    <html lang="en">
      <body>
        <AppShell viewer={viewer}>{children}</AppShell>
      </body>
    </html>
  );
}
