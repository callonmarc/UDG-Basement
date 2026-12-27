"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect } from "react";

const InApp = createContext(false);

/** True inside the iPhone app. Apple wants its own payments for anything sold in there, so nothing is. */
export const useInApp = () => useContext(InApp);

export function InAppProvider({ on, children }: { on: boolean; children: React.ReactNode }) {
  const router = useRouter();

  // The app moves between pages through here, so the song that's playing keeps going.
  useEffect(() => {
    if (!on) return;
    const page = window as Window & { udgGo?: (path: string) => void; udgFresh?: () => void };
    page.udgGo = (path) => router.push(path);
    page.udgFresh = () => router.refresh();
    return () => {
      delete page.udgGo;
      delete page.udgFresh;
    };
  }, [on, router]);

  return <InApp.Provider value={on}>{children}</InApp.Provider>;
}
