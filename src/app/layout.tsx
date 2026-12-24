import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { LetterPaint } from "@/components/LetterPaint";
import { pageViewer } from "@/lib/session";

export const metadata: Metadata = {
  title: "UDG Basement",
  description: "Talk, record clips, features, beats, and 20-second feedback.",
  applicationName: "UDG Basement",
  appleWebApp: {
    capable: true,
    title: "UDG",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
  viewportFit: "cover",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await pageViewer();
  return (
    <html lang="en">
      <body>
        <AppShell viewer={viewer}>{children}</AppShell>
        <LetterPaint />
      </body>
    </html>
  );
}
