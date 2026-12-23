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
      setError("finish setup first.");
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
    <div className="card">
      <p className="tag tag-blue">not live</p>
      <h2 className="mt-3 text-xl font-semibold">shows later</h2>
      <p className="muted mt-2 max-w-xl text-sm leading-6">
        once the room is moving, this is flyers and openers. leave your city.
      </p>
      {done ? (
        <p className="mt-5 text-sm font-semibold" style={{ color: "var(--green)" }}>
          you&apos;re on the list.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-5 space-y-3">
          <input value={city} onChange={(e) => setCity(e.target.value)} required placeholder="city" />
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="i throw / i play / i book" />
          <button className="btn btn-blue">ping me</button>
          <ErrorNote>{error}</ErrorNote>
        </form>
      )}
    </div>
  );
}
