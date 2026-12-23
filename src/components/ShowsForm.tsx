"use client";

import { useState } from "react";
import { ErrorNote } from "./ui";

export function ShowsForm({ interested, signedIn }: { interested: boolean; signedIn: boolean }) {
  const [city, setCity] = useState("");
  const [note, setNote] = useState("");
  const [done, setDone] = useState(interested);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!signedIn) {
      setError("Finish setup first so we know who to ping.");
      return;
    }
    const res = await fetch("/api/shows", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ city, note }),
    });
    const payload = await res.json();
    if (!res.ok) {
      setError(payload.error ?? "Could not save.");
      return;
    }
    setDone(true);
  }

  return (
    <div className="surface p-6">
      <p className="eyebrow text-neon">Not live yet</p>
      <h2 className="display-heading mt-2 text-3xl text-white">The flyer wall is locked</h2>
      <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400">
        When the feed, feedback, and marketplace have a real scene, this is where you post shows, openers, and rooms
        looking for a bill. No fake venues until then.
      </p>
      {done ? (
        <p className="mt-6 text-sm font-bold text-neon">You&apos;re on the list for your city.</p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-3">
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            required
            placeholder="City"
            className="w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm"
          />
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="I throw / I play / I book…"
            className="w-full border border-[#3a3b35] bg-[#0c0d0c] px-3 py-2.5 text-sm"
          />
          <button className="accent-button min-h-11 px-5 text-sm font-black uppercase">Ping me when it opens</button>
          <ErrorNote>{error}</ErrorNote>
        </form>
      )}
    </div>
  );
}
