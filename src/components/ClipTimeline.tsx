"use client";

import { Fragment, useEffect, useRef, useState, type RefObject } from "react";
import { clock } from "@/lib/format";
import { Filmstrip } from "./Filmstrip";

export type TimelinePart = {
  id: string;
  url: string;
  mirror: boolean;
  duration: number;
  /** Where the part starts in its own video, and how much of it is used. */
  start: number;
  span: number;
  speed: number;
  label: string;
};

const lengthOf = (part: TimelinePart) => part.span / (part.speed || 1);

/** The whole clip in one strip. Tap to jump there, drag the ends of the picked part to trim it. */
export function ClipTimeline({
  parts,
  active,
  playing,
  videoRef,
  timeRef,
  onJump,
  onMove,
  onTrim,
}: {
  parts: TimelinePart[];
  active: number;
  playing: number;
  videoRef: RefObject<HTMLVideoElement | null>;
  timeRef: RefObject<HTMLElement | null>;
  onJump: (index: number, time: number) => void;
  /** Left out in a music video, where moving a part would take it off the song. */
  onMove?: (from: number, to: number) => void;
  /** `by` is in seconds since the drag began. */
  onTrim: (edge: "start" | "end", by: number, step: "begin" | "drag" | "end") => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLElement>(null);
  const [drop, setDrop] = useState<{ from: number; to: number; x: number } | null>(null);
  // While an end is dragged the strip keeps its scale, so the handle stays under the finger.
  const [held, setHeld] = useState<{ edge: "start" | "end"; total: number } | null>(null);
  const total = parts.reduce((sum, part) => sum + lengthOf(part), 0);
  const spare = held ? Math.max(0, held.total - total) : 0;

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const part = parts[playing];
      const block = row.current?.querySelectorAll<HTMLElement>(".clip-part")[playing];
      if (part && block) {
        const heard = Math.min(1, Math.max(0, ((videoRef.current?.currentTime ?? 0) - part.start) / part.span));
        const before = parts.slice(0, playing).reduce((sum, item) => sum + lengthOf(item), 0);
        if (head.current) head.current.style.transform = `translateX(${block.offsetLeft + heard * block.offsetWidth}px)`;
        if (timeRef.current) timeRef.current.textContent = `${clock(before + heard * lengthOf(part))} / ${clock(total)}`;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [parts, playing, total, timeRef, videoRef]);

  function press(event: React.PointerEvent<HTMLButtonElement>, index: number) {
    const block = event.currentTarget.parentElement;
    if (!block) return;
    const pointer = event.pointerId;
    const startX = event.clientX;
    let to = index;
    let dragging = false;
    const finish = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      block.style.transform = "";
      setDrop(null);
    };
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointer || !row.current || !onMove) return;
      const dx = next.clientX - startX;
      if (!dragging && (Math.abs(dx) < 8 || parts.length < 2)) return;
      dragging = true;
      block.style.transform = `translateX(${dx}px)`;
      const left = row.current.getBoundingClientRect().left;
      const others = [...row.current.querySelectorAll<HTMLElement>(".clip-part")].filter((item) => item !== block);
      to = others.filter((item) => next.clientX > left + item.offsetLeft + item.offsetWidth / 2).length;
      const beside = others[to] ?? others[others.length - 1];
      setDrop({ from: index, to, x: others[to] ? beside.offsetLeft : beside.offsetLeft + beside.offsetWidth });
    };
    const up = (next: PointerEvent) => {
      if (next.pointerId !== pointer) return;
      finish();
      if (dragging) {
        if (to !== index) onMove?.(index, to);
        return;
      }
      const box = block.getBoundingClientRect();
      const part = parts[index];
      const spot = Math.min(0.98, Math.max(0, (next.clientX - box.left) / box.width));
      onJump(index, part.start + spot * part.span);
    };
    const cancel = (next: PointerEvent) => {
      if (next.pointerId === pointer) finish();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  }

  function pull(event: React.PointerEvent, edge: "start" | "end") {
    event.preventDefault();
    event.stopPropagation();
    const block = row.current?.querySelectorAll<HTMLElement>(".clip-part")[active];
    if (!block) return;
    const pointer = event.pointerId;
    const startX = event.clientX;
    const perPixel = lengthOf(parts[active]) / Math.max(1, block.offsetWidth);
    let by = 0;
    setHeld({ edge, total });
    onTrim(edge, 0, "begin");
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointer) return;
      by = (next.clientX - startX) * perPixel;
      onTrim(edge, by, "drag");
    };
    const stop = (next: PointerEvent) => {
      if (next.pointerId !== pointer) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      setHeld(null);
      onTrim(edge, by, "end");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  const gap = spare > 0 ? <i style={{ flex: `${spare} 1 0` }} aria-hidden /> : null;
  return (
    <div ref={row} className="clip-parts">
      {parts.map((part, index) => (
        <Fragment key={part.id}>
          {held?.edge === "start" && index === active ? gap : null}
          <div
            className={`clip-part ${index === active ? "on" : ""} ${drop?.from === index ? "held" : ""}`}
            style={{ flexGrow: Math.max(0.1, lengthOf(part)) }}
          >
            <button
              type="button"
              className="clip-part-body"
              aria-label={`Part ${index + 1}, ${clock(lengthOf(part))}`}
              aria-pressed={index === active}
              onPointerDown={(event) => press(event, index)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onJump(index, part.start);
                }
                const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
                if (step && index + step >= 0 && index + step < parts.length) onMove?.(index, index + step);
              }}
            >
              <span
                className="clip-part-film"
                style={{
                  left: `${(-part.start / part.span) * 100}%`,
                  width: `${((part.duration || part.span) / part.span) * 100}%`,
                }}
              >
                <Filmstrip url={part.url} duration={part.duration} mirror={part.mirror} />
              </span>
              {part.label ? <b>{part.label}</b> : null}
            </button>
            {index === active ? (
              <>
                <button type="button" className="clip-grab start" aria-label="Trim start" onPointerDown={(event) => pull(event, "start")} />
                <button type="button" className="clip-grab end" aria-label="Trim end" onPointerDown={(event) => pull(event, "end")} />
              </>
            ) : null}
          </div>
          {held?.edge === "end" && index === active ? gap : null}
        </Fragment>
      ))}
      {drop && drop.to !== drop.from ? <i className="clip-drop" style={{ left: drop.x }} aria-hidden /> : null}
      <i ref={head} className="clip-head" aria-hidden />
    </div>
  );
}

/** When some text or an effect shows, out of the whole clip. */
export function TimeRange({
  total,
  from,
  to,
  onChange,
}: {
  total: number;
  from: number;
  to: number;
  onChange: (from: number, to: number) => void;
}) {
  const track = useRef<HTMLDivElement>(null);

  function press(event: React.PointerEvent, mode: "from" | "to" | "move") {
    event.preventDefault();
    event.stopPropagation();
    const box = track.current?.getBoundingClientRect();
    if (!box?.width) return;
    const startX = event.clientX;
    const least = Math.min(0.3, total);
    const move = (next: PointerEvent) => {
      const by = ((next.clientX - startX) / box.width) * total;
      if (mode === "from") onChange(Math.min(to - least, Math.max(0, from + by)), to);
      else if (mode === "to") onChange(from, Math.max(from + least, Math.min(total, to + by)));
      else {
        const start = Math.min(total - (to - from), Math.max(0, from + by));
        onChange(start, start + (to - from));
      }
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  return (
    <div>
      <div ref={track} className="take-trim-track text-range">
        <i
          className="take-trim-window"
          style={{ left: `${(from / total) * 100}%`, width: `${((to - from) / total) * 100}%` }}
          onPointerDown={(event) => press(event, "move")}
        >
          <button type="button" className="take-trim-handle start" aria-label="Starts" onPointerDown={(event) => press(event, "from")} />
          <button type="button" className="take-trim-handle end" aria-label="Ends" onPointerDown={(event) => press(event, "to")} />
        </i>
      </div>
      <p className="muted mt-1 text-center text-xs">
        shows {clock(from)} – {clock(to)}
      </p>
    </div>
  );
}
