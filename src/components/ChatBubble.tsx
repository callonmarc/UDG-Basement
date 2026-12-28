"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { MoreHorizontal } from "lucide-react";
import { buzz } from "@/lib/native";
import { messageWords, money, youtubeId } from "@/lib/format";
import type { DirectMessage } from "@/lib/types";
import { ChatSound } from "./ChatSound";
import { useInApp } from "./InApp";

const LINK = /(https?:\/\/[^\s<>"']+[^\s<>"'.,!?)\]])/g;
const ONLY_EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|\s){1,12}$/u;

function Words({ text }: { text: string }) {
  return text.split(LINK).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow">
        {part.replace(/^https?:\/\/(www\.)?/, "")}
      </a>
    ) : (
      part
    ),
  );
}

export function isBigEmoji(message: DirectMessage) {
  return message.kind === "text" && !message.reply && ONLY_EMOJI.test(message.body) && /\p{Extended_Pictographic}/u.test(message.body);
}

export function ChatBubble({
  message,
  name,
  first,
  last,
  onMenu,
  onReply,
  onHeart,
  onPicture,
}: {
  message: DirectMessage;
  name: string;
  /** Where it sits in a run of messages from the same person. */
  first: boolean;
  last: boolean;
  onMenu: () => void;
  onReply: () => void;
  onHeart: () => void;
  onPicture: (url: string) => void;
}) {
  const app = useInApp();
  const row = useRef<HTMLDivElement>(null);
  const touch = useRef({ x: 0, y: 0, timer: 0, pull: 0, held: false, tapped: 0, down: false });
  const url = message.mediaUrl;
  const shared = message.shared;
  const plain = message.kind === "text";

  // A finger that's holding a message slides over the reactions. The chat shouldn't scroll under it.
  useEffect(() => {
    const box = row.current;
    const stay = (event: TouchEvent) => touch.current.held && event.cancelable && event.preventDefault();
    box?.addEventListener("touchmove", stay, { passive: false });
    return () => box?.removeEventListener("touchmove", stay);
  }, []);

  function drop() {
    window.clearTimeout(touch.current.timer);
    touch.current.down = false;
    if (row.current) row.current.style.transform = "";
    if (touch.current.pull > 52) onReply();
    touch.current.pull = 0;
  }

  return (
    <div
      ref={row}
      className={`chat-line ${message.mine ? "mine" : ""} ${first ? "first" : ""} ${last ? "last" : ""} ${message.reactions.length ? "reacted" : ""}`}
      onPointerDown={(event) => {
        if (event.pointerType === "mouse") return;
        const now = touch.current;
        window.clearTimeout(now.timer);
        Object.assign(now, { x: event.clientX, y: event.clientY, pull: 0, held: false, down: true });
        now.timer = window.setTimeout(() => {
          now.held = true;
          now.down = false;
          buzz("thud");
          onMenu();
        }, 420);
      }}
      onPointerMove={(event) => {
        const now = touch.current;
        if (!now.down) return;
        const dx = event.clientX - now.x;
        if (Math.hypot(dx, event.clientY - now.y) > 9) window.clearTimeout(now.timer);
        // The bars of a sound are for skipping around, but a pull anywhere answers the message.
        now.pull = dx > 14 && dx > Math.abs(event.clientY - now.y) * 1.5 ? Math.min(70, dx - 14) : 0;
        if (row.current) row.current.style.transform = now.pull ? `translateX(${now.pull}px)` : "";
      }}
      onPointerUp={drop}
      onPointerCancel={() => {
        touch.current.pull = 0;
        drop();
      }}
      onClickCapture={(event) => {
        // The finger that opened the menu shouldn't also press what's under it.
        if (!touch.current.held) return;
        touch.current.held = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      onContextMenu={(event) => {
        if ((event.target as Element).closest("a")) return;
        event.preventDefault();
        if (!touch.current.held) onMenu();
        window.clearTimeout(touch.current.timer);
      }}
    >
      <div className="chat-stack">
        {message.reply ? (
          <p className="chat-quote">
            <b>{message.reply.mine ? "you" : name}</b> {messageWords(message.reply)}
          </p>
        ) : null}
        <div
          className={`chat-bubble kind-${message.kind} ${isBigEmoji(message) ? "big" : ""}`}
          onClick={(event) => {
            if (!plain || (event.target as Element).closest("a")) return;
            const again = event.timeStamp - touch.current.tapped < 300;
            touch.current.tapped = again ? 0 : event.timeStamp;
            if (again) onHeart();
          }}
        >
          {plain ? <Words text={message.body} /> : null}
          {message.kind === "image" && url ? (
            <button type="button" onClick={() => onPicture(url)} aria-label="Open photo">
              <img src={url} alt="Photo" draggable={false} />
            </button>
          ) : null}
          {message.kind === "video" && url ? <video src={`${url}#t=0.1`} controls playsInline preload="metadata" /> : null}
          {message.kind === "audio" && message.body ? <b className="chat-song">{message.body}</b> : null}
          {(message.kind === "voice" || message.kind === "audio") && url ? <ChatSound src={url} seed={message.id} peaks={message.peaks} length={0} /> : null}
          {message.kind === "beat" && shared ? (
            <>
              <Link href={shared.href} className="chat-card">
                <span>
                  <b>{shared.title}</b>
                  <small>{shared.by}</small>
                </span>
                <em>{shared.kind === "song" ? "song" : app && shared.price ? "beat" : money(shared.price).toLowerCase()}</em>
              </Link>
              {shared.url ? <ChatSound src={shared.url} seed={message.id} start={shared.start} length={shared.length} /> : null}
            </>
          ) : null}
          {message.kind === "clip" && shared?.url ? (
            <Link href={shared.href} className="chat-clip">
              {youtubeId(shared.url) ? (
                <img src={`https://i.ytimg.com/vi/${youtubeId(shared.url)}/hqdefault.jpg`} alt="" />
              ) : (
                <video src={`${shared.url}#t=${shared.start + 0.1}`} muted playsInline preload="metadata" tabIndex={-1} />
              )}
              <span>
                <b>{shared.by}</b>
                {shared.title}
              </span>
            </Link>
          ) : null}
          {(message.kind === "beat" || message.kind === "clip") && !shared ? <i>this {messageWords(message)} isn&apos;t up anymore</i> : null}
        </div>
        {message.reactions.length ? (
          <button type="button" className="chat-reacts" onClick={onMenu} aria-label="Reactions">
            {message.reactions.map((item) => (
              <span key={item.mine ? "me" : "them"}>{item.emoji}</span>
            ))}
          </button>
        ) : null}
      </div>
      <button type="button" className="chat-more" onClick={onMenu} aria-label="Message options">
        <MoreHorizontal size={18} />
      </button>
    </div>
  );
}
