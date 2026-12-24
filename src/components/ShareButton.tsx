"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";

/** Opens the phone's share menu, or copies the link where there isn't one. */
export function ShareButton({ path, title, className, label }: { path: string; title: string; className?: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = new URL(path, window.location.origin).toString();
    if (navigator.share) {
      // Closing the menu without picking anything also lands here.
      await navigator.share({ title, url }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("copy the link", url);
    }
  }

  return (
    <button type="button" className={className} onClick={() => void share()} aria-label={copied ? "Link copied" : "Share"}>
      {copied ? <Check size={18} aria-hidden /> : <Share2 size={18} aria-hidden />}
      {copied ? <span>copied</span> : label ? <span>{label}</span> : null}
    </button>
  );
}
