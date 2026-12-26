import { usedIt } from "./install";

/** Counts a beat as played after three seconds of it. */
const ENOUGH = 3000;
const sent = new Set<string>();
let now = { id: "", at: 0, heard: 0 };

/** Call this while a beat is playing, as often as you like. */
export function countHeard(id: string) {
  if (sent.has(id)) return;
  const time = performance.now();
  if (now.id !== id) now = { id, at: time, heard: 0 };
  const gap = time - now.at;
  now.at = time;
  // A long gap was a pause.
  if (gap < 1500) now.heard += gap;
  if (now.heard < ENOUGH) return;
  sent.add(id);
  usedIt();
  void fetch(`/api/listings/${id}/play`, { method: "POST", keepalive: true }).catch(() => undefined);
}
