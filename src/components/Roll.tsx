"use client";

import { useState } from "react";

/** A number that turns over like a tape counter when it changes. It never moves when the page first opens. */
export function Roll({ value, zero = "0" }: { value: number; /** What stands there for none. */ zero?: string }) {
  const [seen, setSeen] = useState({ now: value, was: value });
  if (seen.now !== value) setSeen({ now: value, was: seen.now });
  const text = value ? String(value) : zero;
  if (seen.was === value || !text) return text;
  const old = (seen.was ? String(seen.was) : zero).padStart(text.length, " ");
  return (
    <span className={`roll ${value > seen.was ? "up" : "down"}`}>
      {[...text].map((digit, i) => {
        const was = old.slice(-text.length)[i];
        return (
          <span key={`${text.length - i} ${value}`} data-was={was} className={was === digit ? undefined : "turn"}>
            {digit}
          </span>
        );
      })}
    </span>
  );
}
