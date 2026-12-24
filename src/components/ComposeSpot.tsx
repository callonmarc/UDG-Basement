"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/** Brings the form into view and opens it when someone picked it from the post button. */
export function ComposeSpot({ children }: { children: React.ReactNode }) {
  const spot = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const wanted = useSearchParams().has("new");

  useEffect(() => {
    const box = spot.current;
    if (!wanted || !box) return;
    box.querySelector<HTMLButtonElement>("[data-compose]")?.click();
    const id = window.setTimeout(() => {
      box.scrollIntoView({ block: "center", behavior: "smooth" });
      box.querySelector<HTMLElement>("input:not([type=file], [type=hidden]), textarea")?.focus({ preventScroll: true });
      // So going back or reloading doesn't open it again.
      window.history.replaceState(null, "", pathname);
    }, 60);
    return () => window.clearTimeout(id);
  }, [wanted, pathname]);

  return <div ref={spot}>{children}</div>;
}
