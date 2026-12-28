"use client";

import { useEffect } from "react";

const TYPING = "input, textarea, [contenteditable]";

/**
 * Keeps a held finger from picking out words, like in any app. `user-select: none` would do it too, but Safari
 * doesn't paint highlights on words that can't be picked, and that took the colored letters away.
 */
export function NoPick() {
  useEffect(() => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const where = touch ? ".in-app, .mobile-nav, .chat-line" : ".in-app";
    const kept = (node: EventTarget | null) => {
      const spot = node instanceof Element ? node : node instanceof Node ? node.parentElement : null;
      return Boolean(spot?.closest(where) && !spot.closest(TYPING));
    };
    const onStart = (event: Event) => {
      if (kept(event.target)) event.preventDefault();
    };
    const onChange = () => {
      const picked = window.getSelection();
      // While somebody types, the selection belongs to what they're typing in.
      if (!picked || picked.isCollapsed || document.activeElement?.matches(TYPING)) return;
      if (kept(picked.anchorNode)) picked.removeAllRanges();
    };
    document.addEventListener("selectstart", onStart);
    document.addEventListener("selectionchange", onChange);
    return () => {
      document.removeEventListener("selectstart", onStart);
      document.removeEventListener("selectionchange", onChange);
    };
  }, []);
  return null;
}
