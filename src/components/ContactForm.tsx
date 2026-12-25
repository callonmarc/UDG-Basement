"use client";

import { useState } from "react";
import { CONTACT_TOPICS, type ContactTopic } from "@/lib/types";
import { ErrorNote } from "./ui";

export function ContactForm({ start }: { start: ContactTopic }) {
  const [topic, setTopic] = useState<ContactTopic>(start);
  const [state, setState] = useState<"" | "busy" | "sent">("");
  const [error, setError] = useState("");
  const song = topic === CONTACT_TOPICS[0];

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setState("busy");
    setError("");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ topic, link: form.get("link"), note: form.get("note"), contact: form.get("contact"), mine: form.get("mine") === "on" }),
      });
      if (res.ok) return setState("sent");
      setError((await res.json()).error ?? "Could not send it.");
    } catch {
      setError("No connection. Try again.");
    }
    setState("");
  }

  if (state === "sent") {
    return (
      <div role="status">
        <h2 className="text-xl font-semibold">got it</h2>
        <p className="muted mt-1 text-sm">{song ? "we'll check it out, and take it down if it's yours." : "we'll read it. if you left a way to reach you, we'll use it."}</p>
      </div>
    );
  }
  return (
    <form onSubmit={send} className="contact-form">
      <label>
        what&apos;s it about
        <select value={topic} onChange={(event) => setTopic(event.target.value as ContactTopic)}>
          {CONTACT_TOPICS.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      {song ? (
        <label>
          which one
          <input name="link" required maxLength={500} placeholder="paste the link, or the name and who posted it" />
        </label>
      ) : null}
      <label>
        {song ? "how it's yours" : "what's going on"}
        <textarea name="note" required rows={5} maxLength={2000} placeholder={song ? "your name, what you made, and where the original is" : ""} />
      </label>
      <label>
        how do we reach you{song ? "" : " (optional)"}
        <input name="contact" required={song} maxLength={200} placeholder="email, phone or @" />
      </label>
      {song ? (
        <label className="contact-check">
          <input type="checkbox" name="mine" required />
          <span>it&apos;s mine or i speak for whoever owns it, they didn&apos;t ok this, and everything here is true.</span>
        </label>
      ) : null}
      <ErrorNote>{error}</ErrorNote>
      <button disabled={state === "busy"} className="btn btn-yellow">
        {state === "busy" ? "…" : "send"}
      </button>
    </form>
  );
}
