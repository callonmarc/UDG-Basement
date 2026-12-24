"use client";

import { useEffect, useRef, type RefObject } from "react";
import { clock } from "@/lib/format";
import { clampFxClip, FX_LABEL, type FxClip } from "@/lib/fx";

const TRACK = ["#ff4d8d", "#64d2ff", "#ffd60a", "#bf5af2", "#ff9f0a", "#32d74b"];

export function FxTimeline({
  duration,
  videoRef,
  clips,
  selectedId,
  onSelect,
  onChange,
  onSeek,
  onScrubStart,
  onScrubEnd,
}: {
  duration: number;
  videoRef: RefObject<HTMLVideoElement | null>;
  clips: FxClip[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onChange: (id: string, next: FxClip) => void;
  onSeek: (time: number) => void;
  onScrubStart: () => void;
  onScrubEnd: (time: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const span = Math.max(0.25, duration || 0.25);
  const lanes: string[] = [];
  for (const clip of clips) {
    if (!lanes.includes(clip.key)) lanes.push(clip.key);
  }
  const rowOf = new Map<string, number>();
  const rowEnds: number[][] = lanes.map(() => []);
  for (const clip of [...clips].sort((a, b) => a.start - b.start)) {
    const lane = Math.max(0, lanes.indexOf(clip.key));
    const ends = rowEnds[lane];
    let row = ends.findIndex((end) => clip.start >= end - 0.001);
    if (row < 0) {
      row = ends.length;
      ends.push(clip.end);
    } else {
      ends[row] = clip.end;
    }
    rowOf.set(clip.id, row);
  }
  const rowCount = rowEnds.reduce((sum, ends) => sum + Math.max(1, ends.length), 0);
  const rowTop = (clip: FxClip) => {
    const lane = Math.max(0, lanes.indexOf(clip.key));
    const before = rowEnds.slice(0, lane).reduce((sum, ends) => sum + Math.max(1, ends.length), 0);
    return before + (rowOf.get(clip.id) ?? 0);
  };

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const next = videoRef.current?.currentTime ?? 0;
      if (headRef.current) headRef.current.style.left = `${(next / span) * 100}%`;
      if (timeRef.current) timeRef.current.textContent = `${clock(next)} / ${clock(span)}`;
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [span, videoRef]);

  function timeAt(clientX: number) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect?.width) return 0;
    return Math.min(span, Math.max(0, ((clientX - rect.left) / rect.width) * span));
  }

  function startDrag(event: React.PointerEvent, clip: FxClip, mode: "move" | "start" | "end") {
    event.preventDefault();
    event.stopPropagation();
    onSelect(clip.id);
    const origin = timeAt(event.clientX);
    const start = clip.start;
    const end = clip.end;
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);

    let latest = clip;
    const paint = (nextClip: FxClip) => {
      latest = nextClip;
      const node = trackRef.current?.querySelector(`[data-fx="${clip.id}"]`) as HTMLElement | null;
      if (!node) return;
      node.style.left = `${(nextClip.start / span) * 100}%`;
      node.style.width = `${Math.max(6, ((nextClip.end - nextClip.start) / span) * 100)}%`;
    };
    const move = (next: PointerEvent) => {
      const now = timeAt(next.clientX);
      const delta = now - origin;
      if (mode === "move") {
        const length = end - start;
        const nextStart = Math.min(Math.max(0, start + delta), Math.max(0, span - length));
        paint({ ...clip, start: nextStart, end: nextStart + length });
        return;
      }
      if (mode === "start") {
        paint(clampFxClip({ ...clip, start: Math.min(now, end - 0.25) }, span));
        return;
      }
      paint(clampFxClip({ ...clip, end: Math.max(now, start + 0.25) }, span));
    };
    const stop = () => {
      onChange(clip.id, latest);
      target.releasePointerCapture(event.pointerId);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  function scrub(event: React.PointerEvent) {
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    let at = timeAt(event.clientX);
    onScrubStart();
    onSeek(at);
    const move = (next: PointerEvent) => {
      at = timeAt(next.clientX);
      onSeek(at);
    };
    const stop = () => {
      onScrubEnd(at);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  return (
    <div className="fx-timeline">
      <div className="fx-timeline-head">
        <span>fx timeline</span>
        <span ref={timeRef}>{clock(0)} / {clock(span)}</span>
      </div>
      <div
        ref={trackRef}
        className="fx-timeline-board"
        style={{ height: `${Math.max(4.4, 2.1 + rowCount * 1.85)}rem` }}
        onPointerDown={scrub}
      >
        <i ref={headRef} className="fx-playhead" style={{ left: "0%" }} />
        {clips.length === 0 ? <p>tap an effect, then drag its edges to trim</p> : null}
        {clips.map((clip) => {
          const left = (clip.start / span) * 100;
          const width = Math.max(6, ((clip.end - clip.start) / span) * 100);
          const lane = Math.max(0, lanes.indexOf(clip.key));
          const row = rowTop(clip);
          return (
            <div
              key={clip.id}
              data-fx={clip.id}
              className={`fx-clip ${selectedId === clip.id ? "on" : ""}`}
              style={{
                left: `${left}%`,
                width: `${width}%`,
                top: `${1.7 + row * 1.85}rem`,
                background: TRACK[lane % TRACK.length],
              }}
              onPointerDown={(event) => startDrag(event, clip, "move")}
            >
              <button
                type="button"
                className="fx-handle start"
                aria-label={`Trim ${FX_LABEL[clip.key]} start`}
                onPointerDown={(event) => startDrag(event, clip, "start")}
              />
              <span>{FX_LABEL[clip.key]}</span>
              <button
                type="button"
                className="fx-handle end"
                aria-label={`Trim ${FX_LABEL[clip.key]} end`}
                onPointerDown={(event) => startDrag(event, clip, "end")}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
