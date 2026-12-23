"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  ["/beats", "beats"],
  ["/features", "features"],
  ["/feedback", "feedback"],
] as const;

export function WorkTabs() {
  const pathname = usePathname();
  return (
    <div className="work-tabs" role="tablist" aria-label="Work">
      {tabs.map(([href, label]) => (
        <Link key={href} href={href} className={pathname === href ? "on" : ""} role="tab" aria-selected={pathname === href}>
          {label}
        </Link>
      ))}
    </div>
  );
}
