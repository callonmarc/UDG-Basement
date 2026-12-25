"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Send, X } from "lucide-react";
import type { ChatPerson } from "@/lib/types";
import { matches, usePeople } from "./PeopleSearch";
import { ShareButton } from "./ShareButton";
import { Avatar } from "./ui";

/** Passes a beat or clip on to people in their messages. */
export function SendTo({ item, link, title, meId, className, children }: { item: { listingId: string } | { postId: string }; link: string; title: string; meId: string; className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-label="Send to someone">
        {children}
      </button>
      {open ? createPortal(<Sheet item={item} link={link} title={title} meId={meId} onClose={() => setOpen(false)} />, document.body) : null}
    </>
  );
}

function Sheet({ item, link, title, meId, onClose }: { item: object; link: string; title: string; meId: string; onClose: () => void }) {
  const [people, setPeople] = useState<ChatPerson[] | null>(null);
  const [query, setQuery] = useState("");
  const [sent, setSent] = useState<Record<string, "busy" | "sent">>({});
  const [error, setError] = useState("");
  const found = usePeople(query, meId);
  const close = (people ?? []).filter((person) => matches(person, query));
  const shown = [...close, ...found.filter((person) => !close.some((other) => other.id === person.id))];

  useEffect(() => {
    let dead = false;
    fetch("/api/messages")
      .then((res) => (res.ok ? res.json() : { people: [] }))
      .then((data) => !dead && setPeople(data.people))
      .catch(() => !dead && setPeople([]));
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      dead = true;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  async function send(person: ChatPerson) {
    setError("");
    setSent((now) => ({ ...now, [person.id]: "busy" }));
    let problem = "No connection. Try again.";
    try {
      const res = await fetch(`/api/messages/${person.username}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: crypto.randomUUID(), ...item }),
      });
      if (res.ok) {
        setSent((now) => ({ ...now, [person.id]: "sent" }));
        return;
      }
      problem = (await res.json()).error ?? "Could not send.";
    } catch {
      /* said below */
    }
    setError(problem);
    setSent((now) => Object.fromEntries(Object.entries(now).filter(([id]) => id !== person.id)));
  }

  return (
    <div className="sheet-shade" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="low-sheet send-to" role="dialog" aria-label="Send to">
        <div className="low-sheet-top">
          <b>send to</b>
          <button type="button" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <ShareButton path={link} title={title} label="share it outside UDG" className="sheet-line" />
        <input type="search" className="chat-find" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="find someone" aria-label="Find someone" />
        {error ? <p className="chat-error">{error}</p> : null}
        <div className="send-to-list">
          {shown.map((person) => (
            <div key={person.id} className="chat-row">
              <Avatar profile={person} size={42} />
              <span className="chat-row-words">
                <b>{person.displayName}</b>
                <span>@{person.username}</span>
              </span>
              <button type="button" className={`btn ${sent[person.id] ? "btn-ghost" : "btn-yellow"}`} disabled={Boolean(sent[person.id])} onClick={() => void send(person)}>
                {sent[person.id] === "sent" ? "sent" : sent[person.id] ? "…" : <><Send size={15} /> send</>}
              </button>
            </div>
          ))}
          {people && shown.length === 0 ? <p className="muted text-sm">{query.trim() ? "nobody by that name." : "search for somebody."}</p> : null}
        </div>
      </div>
    </div>
  );
}
