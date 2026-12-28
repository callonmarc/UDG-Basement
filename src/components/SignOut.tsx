"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { turnOffPush } from "@/lib/push-client";

export function SignOut() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    setBusy(true);
    // This phone shouldn't keep getting an account's messages after it signs out.
    await turnOffPush().catch(() => undefined);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <button type="button" disabled={busy} className="btn btn-ghost mt-2" onClick={onClick}>
      <span>{busy ? "…" : "log out"}</span>
    </button>
  );
}
