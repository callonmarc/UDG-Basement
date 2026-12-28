import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { BeatPulse } from "@/components/BeatPulse";
import { GlassLight } from "@/components/GlassLight";
import { InAppProvider } from "@/components/InApp";
import { NoPick } from "@/components/NoPick";
import { LetterPaint } from "@/components/LetterPaint";
import { inApp } from "@/lib/in-app";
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

export async function generateViewport(): Promise<Viewport> {
  return {
    themeColor: "#000000",
    colorScheme: "dark",
    viewportFit: "cover",
    // Pages zoom, apps don't. Only in the iPhone app, so nobody on the website loses it.
    ...((await inApp()) ? { maximumScale: 1, userScalable: false } : {}),
  };
}

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [viewer, app] = await Promise.all([pageViewer(), inApp()]);
  return (
    <html lang="en" className={app ? "in-app" : undefined}>
      <body>
        <InAppProvider on={app}>
          <AppShell viewer={viewer}>{children}</AppShell>
        </InAppProvider>
        <NoPick />
        <GlassLight />
        <LetterPaint />
        <BeatPulse />
      </body>
    </html>
  );
}
