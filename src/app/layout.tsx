import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { BeatPulse } from "@/components/BeatPulse";
import { LetterPaint } from "@/components/LetterPaint";
import { preview, siteUrl } from "@/lib/share";
import { pageViewer } from "@/lib/session";

export const metadata: Metadata = {
  ...preview({
    title: "UDG Basement",
    description: "Talk, record clips, features, beats, and 20-second feedback.",
    path: "/",
    card: "",
  }),
  metadataBase: new URL(siteUrl()),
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
        <BeatPulse />
      </body>
    </html>
  );
}
