"use client";

import { Fragment, useEffect, useRef, useState } from "react";

const STEP = 12;
/** Remembered while the app is open, so going back lands in the same place. */
const reached = new Map<string, number>();

/** A long list that comes in a few at a time as you scroll. Building it all at once made switching tabs slow. */
export function Growing<T extends { id: string }>({ name, items, children }: { /** One for each list in the app. */ name: string; items: T[]; children: (item: T) => React.ReactNode }) {
  const [count, setCount] = useState(() => reached.get(name) ?? STEP);
  const end = useRef<HTMLDivElement>(null);
  const more = count < items.length;

  useEffect(() => {
    if (!more || !end.current) return;
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        reached.set(name, count + STEP);
        setCount((now) => Math.max(now, count + STEP));
      },
      { rootMargin: "1500px 0px" },
    );
    watch.observe(end.current);
    return () => watch.disconnect();
  }, [more, count, name]);

  // A link can point at something further down than what's built.
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    const at = id ? items.findIndex((item) => id.endsWith(item.id)) : -1;
    if (at < count) return;
    const raf = window.requestAnimationFrame(() => {
      setCount((now) => Math.max(now, at + STEP));
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView()));
    });
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      {items.slice(0, count).map((item) => (
        <Fragment key={item.id}>{children(item)}</Fragment>
      ))}
      {more ? <div ref={end} style={{ height: 1 }} /> : null}
    </>
  );
}
