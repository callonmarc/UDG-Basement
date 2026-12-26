"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  ["/beats", "beats"],
  ["/features", "features"],
  ["/songs", "songs"],
] as const;

/** The page's title doubles as the way to the other side. */
export function WorkTabs() {
  const pathname = usePathname();
  return (
    <nav className="money-tabs" aria-label="Money maker">
      {TABS.map(([href, label]) =>
        pathname === href ? (
          <h1 key={href}>
            <Link href={href} aria-current="page">
              {label}
            </Link>
          </h1>
        ) : (
          <Link key={href} href={href}>
            {label}
          </Link>
        ),
      )}
    </nav>
  );
}
