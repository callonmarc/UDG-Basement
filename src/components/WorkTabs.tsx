"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AudioLines, Drum, Mic } from "lucide-react";

const tabs = [
  ["/beats", "beats", "#32d74b", Drum],
  ["/features", "features", "#bf5af2", Mic],
  ["/feedback", "feedback", "#64d2ff", AudioLines],
] as const;

export function WorkTabs() {
  const pathname = usePathname();
  return (
    <div className="work-tabs" role="tablist" aria-label="Work">
      {tabs.map(([href, label, color, Icon]) => (
        <Link
          key={href}
          href={href}
          className={pathname === href ? "on" : ""}
          style={{ ["--tab" as string]: color }}
          role="tab"
          aria-selected={pathname === href}
        >
          <Icon size={18} aria-hidden />
          {label}
        </Link>
      ))}
    </div>
  );
}
