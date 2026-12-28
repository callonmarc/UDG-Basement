"use client";

import Link from "next/link";
import { useState } from "react";
import { BellOff } from "lucide-react";
import type { ChatPerson, Conversation } from "@/lib/types";
import { matches, usePeople } from "./PeopleSearch";
import { Ago, Avatar } from "./ui";

export function ChatList({ chats, people, meId }: { chats: Conversation[]; people: ChatPerson[]; meId: string }) {
  const [query, setQuery] = useState("");
  const found = usePeople(query, meId);
  const mine = chats.filter((chat) => matches(chat.person, query));
  const known = new Set(chats.map((chat) => chat.person.id));
  const close = people.filter((person) => matches(person, query));
  const others = [...close, ...found.filter((person) => !known.has(person.id) && !close.some((item) => item.id === person.id))];

  return (
    <>
      <input
        type="search"
        className="chat-find"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="find someone to message"
        aria-label="Find someone to message"
      />
      {mine.map((chat) => (
        <Link key={chat.id} href={`/messages/${chat.person.username}`} className={`chat-row ${chat.unread ? "new" : ""}`}>
          <Avatar profile={chat.person} size={52} />
          <span className="chat-row-words">
            <b>
              <span>{chat.person.displayName}</span>
              {chat.muted ? <BellOff size={13} aria-label="muted" /> : null}
            </b>
            <span>
              {chat.mine ? "you: " : ""}
              {chat.last}
            </span>
          </span>
          <span className="chat-row-end">
            <Ago at={chat.createdAt} />
            {chat.unread ? <b className="unread-count" aria-label={`${chat.unread} new`}>{chat.unread > 99 ? "99+" : chat.unread}</b> : null}
          </span>
        </Link>
      ))}
      {others.length > 0 ? <h2 className="chat-list-title">{query.trim() ? "more people" : "say what's up to"}</h2> : null}
      {others.map((person) => (
        <Link key={person.id} href={`/messages/${person.username}`} className="chat-row">
          <Avatar profile={person} size={52} />
          <span className="chat-row-words">
            <b>
              <span>{person.displayName}</span>
            </b>
            <span>@{person.username}</span>
          </span>
        </Link>
      ))}
      {mine.length + others.length === 0 ? (
        <p className="muted mt-4 text-sm">{query.trim() ? "nobody by that name." : "no messages yet. search for somebody and say what's up."}</p>
      ) : null}
    </>
  );
}
