"use client";

import { useState } from "react";
import { clock } from "@/lib/format";

const HIGH = 72;

/** How many listeners were still there at every second of the clip. */
export function Dropoff({ heard, start, length }: { heard: number[]; start: number; length: number }) {
  const [at, setAt] = useState<number | null>(null);
  const all = heard.length;
  // The last second is lost to rounding, so close counts as the end.
  const ends = heard.map((seconds) => (seconds >= length - 1 ? length : seconds));
  const stayed = ends.filter((seconds) => seconds === length).length;
  const still = Array.from({ length: length + 1 }, (_, second) => ends.filter((seconds) => seconds >= second).length);
  const left = ends.filter((seconds) => seconds < length);
  const near = (second: number) => left.filter((seconds) => Math.abs(seconds - second) <= 1).length;
  const worst = left.length ? left.reduce((best, second) => (near(second) > near(best) ? second : best)) : null;

  // Steps, not slopes: nobody half leaves.
  const line = still.map((count, second) => `${second ? `H${second}` : "M0"} ${second ? "V" : ","}${HIGH - (count / all) * HIGH}`).join(" ");

  function point(event: React.PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setAt(Math.round(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * length));
  }

  return (
    <figure className="dropoff">
      <figcaption>
        <b>
          {stayed} of {all}
        </b>{" "}
        made it to the end
        {worst === null ? "" : `. ${near(worst) > 1 ? "the biggest drop is" : "someone left"} around ${clock(start + worst)}`}
      </figcaption>
      <div
        className="dropoff-plot"
        onPointerDown={point}
        onPointerMove={point}
        onPointerLeave={() => setAt(null)}
        role="img"
        aria-label={`${all} listened, ${stayed} stayed to the end`}
      >
        <svg viewBox={`0 0 ${length} ${HIGH}`} preserveAspectRatio="none" aria-hidden>
          <path d={`${line} V${HIGH} H0 Z`} className="dropoff-fill" />
          <path d={line} className="dropoff-line" />
        </svg>
        {at === null ? null : (
          <span className="dropoff-at" style={{ left: `${(at / length) * 100}%` }}>
            <small className={at > length / 2 ? "flip" : ""}>
              {clock(start + at)} · {still[at]} of {all} listening
            </small>
          </span>
        )}
      </div>
      <p className="dropoff-ends" aria-hidden>
        <span>{clock(start)}</span>
        <span>{clock(start + length)}</span>
      </p>
    </figure>
  );
}
