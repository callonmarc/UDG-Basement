"use client";

import { useEffect, useState } from "react";
import type { ChatPerson } from "@/lib/types";

/** People from the whole app that match, shortly after you stop typing. */
export function usePeople(query: string, meId: string) {
  const [found, setFound] = useState<{ query: string; people: ChatPerson[] }>({ query: "", people: [] });
  const q = query.trim().replace(/^@/, "");

  useEffect(() => {
    if (q.length < 2) return;
    let dead = false;
    const id = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (!res.ok || dead) return;
        const data = (await res.json()) as { people: ChatPerson[] };
        if (!dead) setFound({ query: q, people: data.people });
      } catch {
        /* offline: the list you already have still filters */
      }
    }, 250);
    return () => {
      dead = true;
      window.clearTimeout(id);
    };
  }, [q]);

  return found.query === q && q.length >= 2 ? found.people.filter((person) => person.id !== meId) : [];
}

export function matches(person: ChatPerson, query: string) {
  const q = query.trim().replace(/^@/, "").toLowerCase();
  return !q || person.displayName.toLowerCase().includes(q) || person.username.includes(q);
}
