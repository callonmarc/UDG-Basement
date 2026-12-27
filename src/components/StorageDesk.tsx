"use client";

import { useState } from "react";
import type { Move, Place, Storage } from "@/lib/leave";
import { sendToCloudflare } from "@/lib/client-upload";
import { readable } from "@/lib/media";
import { Ago, ErrorNote } from "./ui";

const mb = (bytes: number) => (bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB` : bytes >= 1024 ** 2 ? `${Math.round(bytes / 1024 ** 2)} MB` : `${Math.max(bytes ? 1 : 0, Math.round(bytes / 1024))} KB`);
const count = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;

async function ask<T>(method: "POST" | "PUT" | "DELETE", body: object): Promise<T> {
  const res = await fetch("/api/admin/storage", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "That didn't work. Try again.");
  return data;
}

/** Sends a tiny picture to Cloudflare and opens it again, the same way everybody's phone will. */
async function tryCloudflare() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 8;
  const picture = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!picture) throw new Error("This browser can't make the test picture.");
  const url = await sendToCloudflare(new File([picture], "test.png", { type: "image/png" }), "image").catch((problem) => {
    if (problem instanceof Error && !problem.message.startsWith("Upload failed")) throw problem;
    throw new Error("Cloudflare wouldn't take the file. Check the CORS policy, the bucket's name and the keys.");
  });
  const back = await fetch(readable(url)).catch(() => null);
  const same = back?.ok && (await back.blob()).size === picture.size;
  await ask("DELETE", { tried: url }).catch(() => undefined);
  if (!same) throw new Error(`Cloudflare took the file, but it won't open at ${new URL(url).host}. Check the custom domain and the CORS policy.`);
}

/** Finds uploads nothing uses anymore, and moves files over to Cloudflare. Nothing happens until the second tap. */
export function StorageDesk() {
  const [now, setNow] = useState<Storage | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState("");
  const [works, setWorks] = useState(false);
  const [said, setSaid] = useState("");
  const [error, setError] = useState("");

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setSaid("");
    setSure("");
    try {
      await work();
    } catch (problem) {
      setError(problem instanceof Error && problem.message ? problem.message : "That didn't work. Try again.");
    }
    setBusy(false);
  }

  const look = async () => setNow(await ask<Storage>("POST", {}));

  async function clear(place: Place) {
    const after = await ask<Storage>("DELETE", { urls: place.left.map((file) => file.url) });
    const then = after.places.find((item) => item.name === place.name);
    setSaid(`cleared ${count(place.files - (then?.files ?? 0))}, ${mb(place.bytes - (then?.bytes ?? 0))}.`);
    setNow(after);
  }

  async function test() {
    await tryCloudflare();
    setWorks(true);
    setSaid("Cloudflare works. new uploads are going there.");
  }

  async function move() {
    let moved = 0;
    const stuck: Move["stuck"] = [];
    for (;;) {
      const step = await ask<Move>("PUT", { skip: stuck.map((file) => file.name) });
      moved += step.moved;
      stuck.push(...step.stuck);
      setSaid(`moved ${count(moved)}, ${step.toMove} to go. keep this open.`);
      if (step.toMove <= stuck.length || (!step.moved && step.stuck.length !== 0)) break;
    }
    await look();
    setSaid(`moved ${count(moved)} to Cloudflare. the old copies are still in Vercel.`);
    if (stuck.length) setError(`${count(stuck.length)} didn't move and still ${stuck.length === 1 ? "plays" : "play"} from Vercel. ${stuck[0].why}`);
  }

  /** The first tap asks, the second one does it. */
  const twice = (name: string, work: () => Promise<void>) => (sure === name ? void run(work) : setSure(name));

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">storage</h2>
      <div className="card">
        {now ? (
          now.places.map((place) => (
            <div key={place.name} className="storage-place">
              <p className="text-sm">
                {now.places.length > 1 ? <b>{place.name}: </b> : null}
                {count(place.files)} saved, {mb(place.bytes)}.{" "}
                {place.left.length ? `nothing uses ${place.left.length} of them, ${mb(place.left.reduce((sum, file) => sum + file.size, 0))}.` : "nothing to clear."}
              </p>
              {place.left.length ? (
                <>
                  {now.cloudflare && place.name === "Vercel" ? (
                    <p className="muted mt-1 text-sm">old copies end up here after a move. make sure everything plays for a few days before you clear them.</p>
                  ) : null}
                  <ul className="storage-list" data-plain>
                    {place.left.map((file) => (
                      <li key={file.url}>
                        <span className="truncate">{file.name}</span>
                        <span className="muted">
                          {mb(file.size)} · <Ago at={file.at} />
                        </span>
                      </li>
                    ))}
                  </ul>
                  <button type="button" disabled={busy} className="btn btn-red mt-3" onClick={() => twice(place.name, () => clear(place))}>
                    {sure === place.name ? `sure? delete ${count(place.left.length)}` : "clear them out"}
                  </button>
                </>
              ) : null}
            </div>
          ))
        ) : (
          <p className="muted text-sm">finds uploads nobody ever posted, and shows you before anything gets deleted.</p>
        )}
        {said ? (
          <p className="mt-2 text-sm" role="status">
            {said}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} className="btn btn-ghost" onClick={() => void run(look)}>
            {busy ? "…" : now ? "check again" : "check for leftovers"}
          </button>
          {now?.cloudflare ? (
            <button type="button" disabled={busy} className="btn btn-ghost" onClick={() => void run(test)}>
              test Cloudflare
            </button>
          ) : null}
          {works && now?.toMove ? (
            <button type="button" disabled={busy} className="btn btn-yellow" onClick={() => twice("move", move)}>
              {sure === "move" ? `sure? move ${count(now.toMove)}` : "move files to Cloudflare"}
            </button>
          ) : null}
        </div>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </section>
  );
}
