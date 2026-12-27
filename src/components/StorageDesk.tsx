"use client";

import { useState } from "react";
import type { Storage } from "@/lib/leave";
import { Ago, ErrorNote } from "./ui";

const mb = (bytes: number) => (bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB` : bytes >= 1024 ** 2 ? `${Math.round(bytes / 1024 ** 2)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const count = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;

/** Finds uploads nothing uses anymore. Nothing goes until the second tap. */
export function StorageDesk() {
  const [now, setNow] = useState<Storage | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");

  async function ask(method: "POST" | "DELETE") {
    setBusy(true);
    setError("");
    setSaid("");
    try {
      const res = await fetch("/api/admin/storage", {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(method === "DELETE" ? { urls: now?.left.map((file) => file.url) } : {}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      if (method === "DELETE" && now) setSaid(`cleared ${count(now.files - data.files)}, ${mb(now.bytes - data.bytes)}.`);
      setNow(data);
    } catch (problem) {
      setError(problem instanceof Error && problem.message ? problem.message : "That didn't work. Try again.");
    }
    setSure(false);
    setBusy(false);
  }

  const size = now ? now.left.reduce((sum, file) => sum + file.size, 0) : 0;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">storage</h2>
      <div className="card">
        {now ? (
          <>
            <p className="text-sm">
              {count(now.files)} saved, {mb(now.bytes)}.{" "}
              {now.left.length ? `nothing uses ${now.left.length} of them, ${mb(size)}.` : "nothing to clear."}
            </p>
            {now.left.length ? (
              <ul className="storage-list" data-plain>
                {now.left.map((file) => (
                  <li key={file.url}>
                    <span className="truncate">{file.name}</span>
                    <span className="muted">
                      {mb(file.size)} · <Ago at={file.at} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <p className="muted text-sm">finds uploads nobody ever posted, and shows you before anything gets deleted.</p>
        )}
        {said ? (
          <p className="mt-2 text-sm" role="status">
            {said}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="btn btn-ghost" onClick={() => void ask("POST")}>
            {busy ? "…" : now ? "check again" : "check for leftovers"}
          </button>
          {now?.left.length ? (
            <button type="button" disabled={busy} className="btn btn-red" onClick={() => (sure ? void ask("DELETE") : setSure(true))}>
              {sure ? `sure? delete ${count(now.left.length)}` : "clear them out"}
            </button>
          ) : null}
        </div>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </section>
  );
}
