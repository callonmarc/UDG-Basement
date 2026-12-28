"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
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

/** One bar under the clip: an effect, the filter, the words or the song. */
export type Layer = {
  id: string;
  name: string;
  color: string;
  from: number;
  to: number;
  /** The song runs under everything, so it can be tapped but not moved. */
  still?: boolean;
};

export type CutMark = { index: number; on: boolean; active: boolean };

const SNAP = 7;
const LEAST = 0.3;

const lengthOf = (part: TimelinePart) => part.span / (part.speed || 1);

/** A finger sends far more moves than a screen can show. This does the work once per picture, always with the newest spot. */
function eachFrame(work: () => void) {
  let raf = 0;
  const run = () => {
    raf = 0;
    work();
  };
  return {
    ask: () => {
      raf ||= window.requestAnimationFrame(run);
    },
    flush: () => {
      if (!raf) return;
      window.cancelAnimationFrame(raf);
      run();
    },
  };
}

function fine(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, "0")}`;
}

/** The clip on top and everything stacked on it below, all against the same clock. */
export function ClipTimeline({
  parts,
  active,
  playing,
  videoRef,
  timeRef,
  onJump,
  onMove,
  onTrim,
  layers,
  picked,
  onLayer,
  onSpan,
  cuts,
  onCut,
  onSeek,
}: {
  parts: TimelinePart[];
  active: number;
  playing: number;
  videoRef: RefObject<HTMLVideoElement | null>;
  timeRef?: RefObject<HTMLElement | null>;
  onJump: (index: number, time: number) => void;
  /** Left out in a music video, where moving a part would take it off the song. */
  onMove?: (from: number, to: number) => void;
  /** `by` is in seconds since the drag began. */
  onTrim?: (edge: "start" | "end", by: number, step: "begin" | "drag" | "end") => void;
  layers: Layer[];
  picked: string;
  onLayer: (id: string) => void;
  onSpan: (id: string, from: number, to: number, step: "begin" | "drag" | "end") => void;
  cuts: CutMark[];
  onCut: (index: number) => void;
  onSeek: (time: number) => void;
}) {
  const lanes = useRef<HTMLDivElement>(null);
  const seeking = useRef<number | null>(null);
  const now = useRef(0);
  const [moving, setMoving] = useState("");
  const row = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLElement>(null);
  const [drop, setDrop] = useState<{ from: number; to: number; x: number } | null>(null);
  // While an end is dragged the strip keeps its scale, so the handle stays under the finger.
  const [held, setHeld] = useState<{ edge: "start" | "end"; total: number } | null>(null);
  const onTrimRef = useRef(onTrim);
  useEffect(() => {
    onTrimRef.current = onTrim;
  });
  const total = parts.reduce((sum, part) => sum + lengthOf(part), 0);
  const spare = held ? Math.max(0, held.total - total) : 0;
  const scale = Math.max(0.1, total + spare);
  const startOf = (index: number) => parts.slice(0, index).reduce((sum, part) => sum + lengthOf(part), 0);
  // The hole left by a trim sits beside the part, so everything after it is shifted.
  const hole = held ? startOf(held.edge === "start" ? active : active + 1) : Infinity;
  const spot = (time: number) => ((time + (spare > 0 && time >= hole - 0.001 ? spare : 0)) / scale) * 100;

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const part = parts[playing];
      if (part && head.current) {
        const heard = Math.min(1, Math.max(0, ((videoRef.current?.currentTime ?? 0) - part.start) / part.span));
        now.current = seeking.current ?? startOf(playing) + heard * lengthOf(part);
        // Moved this way, the page doesn't get laid out again for every step.
        head.current.style.transform = `translateX(${(spot(now.current) / 100) * (row.current?.offsetWidth ?? 0)}px)`;
        if (timeRef?.current) timeRef.current.textContent = `${clock(now.current)} / ${clock(total)}`;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  });

  // A long stack scrolls, so bring the picked bar into view.
  useEffect(() => {
    const box = lanes.current;
    const lane = picked ? box?.querySelector<HTMLElement>(`[data-layer="${CSS.escape(picked)}"]`) : null;
    if (!box || !lane) return;
    const top = lane.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + lane.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + lane.offsetHeight - box.clientHeight;
  }, [picked, layers.length]);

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
      const inside = Math.min(0.98, Math.max(0, (next.clientX - box.left) / box.width));
      onJump(index, part.start + inside * part.span);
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
    const drag = eachFrame(() => onTrimRef.current?.(edge, by, "drag"));
    setHeld({ edge, total });
    onTrim?.(edge, 0, "begin");
    const move = (next: PointerEvent) => {
      if (next.pointerId !== pointer) return;
      by = (next.clientX - startX) * perPixel;
      drag.ask();
    };
    const stop = (next: PointerEvent) => {
      if (next.pointerId !== pointer) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      drag.flush();
      setHeld(null);
      onTrimRef.current?.(edge, by, "end");
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  function follow(event: React.PointerEvent, move: (dx: number, x: number) => void, done: (tapped: boolean) => void) {
    const pointer = event.pointerId;
    const startX = event.clientX;
    let far = false;
    let x = startX;
    const drag = eachFrame(() => move(x - startX, x));
    const onMovePointer = (next: PointerEvent) => {
      if (next.pointerId !== pointer) return;
      x = next.clientX;
      if (Math.abs(x - startX) > 4) far = true;
      if (far) drag.ask();
    };
    const stop = (next: PointerEvent) => {
      if (next.pointerId !== pointer) return;
      window.removeEventListener("pointermove", onMovePointer);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      drag.flush();
      done(!far && next.type === "pointerup");
    };
    window.addEventListener("pointermove", onMovePointer);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  /** Moves a bar or pulls one end. It clicks onto cuts, the playhead and the ends of the clip. */
  function grab(event: React.PointerEvent, layer: Layer, mode: "from" | "to" | "move") {
    event.stopPropagation();
    const width = row.current?.offsetWidth ?? 0;
    if (!width) return;
    if (layer.still) {
      follow(event, () => undefined, (tapped) => tapped && onLayer(layer.id));
      return;
    }
    const perPixel = total / width;
    const stops = [0, total, now.current, ...parts.map((_, index) => startOf(index))];
    const snap = (time: number) => {
      const near = stops.reduce((best, stop) => (Math.abs(stop - time) < Math.abs(best - time) ? stop : best));
      return Math.abs(near - time) < SNAP * perPixel ? near : time;
    };
    const long = layer.to - layer.from;
    let from = layer.from;
    let to = layer.to;
    let begun = false;
    follow(
      event,
      (dx) => {
        if (!begun) {
          begun = true;
          setMoving(layer.id);
          onSpan(layer.id, from, to, "begin");
        }
        const by = dx * perPixel;
        if (mode === "from") from = Math.min(to - LEAST, Math.max(0, snap(layer.from + by)));
        else if (mode === "to") to = Math.max(from + LEAST, Math.min(total, snap(layer.to + by)));
        else {
          const want = layer.from + by;
          const front = snap(want);
          const back = snap(want + long) - long;
          from = Math.max(0, Math.min(total - long, front !== want ? front : back));
          to = from + long;
        }
        onSpan(layer.id, from, to, "drag");
      },
      (tapped) => {
        setMoving("");
        if (begun) onSpan(layer.id, from, to, "end");
        else if (tapped && mode === "move") onLayer(layer.id);
      },
    );
  }

  function nudge(event: React.KeyboardEvent, layer: Layer) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onLayer(layer.id);
    }
    const step = event.key === "ArrowLeft" ? -0.1 : event.key === "ArrowRight" ? 0.1 : 0;
    if (!step || layer.still) return;
    event.preventDefault();
    const from = Math.max(0, Math.min(total - (layer.to - layer.from), layer.from + step));
    onSpan(layer.id, layer.from, layer.to, "begin");
    onSpan(layer.id, from, from + layer.to - layer.from, "end");
  }

  function seek(event: React.PointerEvent) {
    const box = row.current?.getBoundingClientRect();
    if (!box?.width) return;
    const at = (x: number) => Math.min(total, Math.max(0, ((x - box.left) / box.width) * total));
    seeking.current = at(event.clientX);
    follow(
      event,
      (_, x) => {
        seeking.current = at(x);
      },
      () => {
        const time = seeking.current ?? 0;
        seeking.current = null;
        onSeek(time);
      },
    );
  }

  const every = total <= 9 ? 1 : total <= 20 ? 2 : 5;
  const ticks = Array.from({ length: Math.floor((total - every * 0.35) / every) + 1 }, (_, i) => i * every);
  const gap = spare > 0 ? <i style={{ flex: `${spare * 100} 1 0` }} aria-hidden /> : null;
  return (
    <div className="tray" data-plain>
      <div className="tray-ruler" onPointerDown={seek} aria-hidden>
        {ticks.map((time) => (
          <span key={time} style={{ left: `${spot(time)}%` }}>
            {clock(time)}
          </span>
        ))}
      </div>
    <div ref={row} className="clip-parts">
      {parts.map((part, index) => (
        <Fragment key={part.id}>
          {held?.edge === "start" && index === active ? gap : null}
          <div
            className={`clip-part ${onTrim && index === active ? "on" : ""} ${drop?.from === index ? "held" : ""}`}
            style={{ flexGrow: Math.max(0.1, lengthOf(part)) * 100 }}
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
            {onTrim && index === active ? (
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
      {cuts.map((cut) => (
        <button
          type="button"
          key={cut.index}
          className={`tray-cut ${cut.on ? "on" : ""} ${cut.active ? "active" : ""}`}
          style={{ left: `${spot(startOf(cut.index + 1))}%` }}
          aria-label={`Cut ${cut.index + 1}`}
          onClick={() => onCut(cut.index)}
        />
      ))}
    </div>
      {layers.length > 0 ? (
        <div ref={lanes} className="tray-lanes">
          {layers.map((layer) => {
            const left = spot(layer.from);
            const wide = spot(layer.to) - left;
            const place = wide > (moving === layer.id ? 48 : 26) ? "in" : left + wide < 62 ? "after" : "before";
            return (
              <div key={layer.id} className="tray-lane" data-layer={layer.id}>
                <div
                  className={`tray-bar ${place} ${picked === layer.id ? "on" : ""} ${layer.still ? "still" : ""}`}
                  style={{ left: `${left}%`, width: `${wide}%`, ["--bar" as keyof CSSProperties]: layer.color }}
                >
                  <button
                    type="button"
                    className="tray-bar-body"
                    aria-label={`${layer.name}, ${fine(layer.from)} to ${fine(layer.to)}`}
                    aria-pressed={picked === layer.id}
                    onPointerDown={(event) => grab(event, layer, "move")}
                    onKeyDown={(event) => nudge(event, layer)}
                  >
                    <span>{moving === layer.id ? `${fine(layer.from)} – ${fine(layer.to)}` : layer.name}</span>
                  </button>
                  {picked === layer.id && !layer.still ? (
                    <>
                      <button type="button" className="tray-end from" aria-label="Starts" onPointerDown={(event) => grab(event, layer, "from")} />
                      <button type="button" className="tray-end to" aria-label="Ends" onPointerDown={(event) => grab(event, layer, "to")} />
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
      <div className="tray-over" aria-hidden>
        <i ref={head} className="clip-head" />
      </div>
    </div>
  );
}
