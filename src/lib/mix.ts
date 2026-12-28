import { FX_FADE, type EditFxKey, type FxClip } from "./fx";
import type { ZoomMark } from "./record";
import { tapeStop, type TapeSpan } from "./tape";
import { TRANSITION_SEC, type TransitionDir, type TransitionKey } from "./transitions";

export type Speed = 0.5 | 0.75 | 1 | 1.5 | 2;

/** One recording. In a music video a shot also knows which part of the song it was filmed to. */
export type Shot = {
  id: string;
  file: File;
  url: string;
  duration: number;
  speed: Speed;
  mirror: boolean;
  zooms: ZoomMark[];
  /** Music videos: seconds from the start of the song part to this shot's first frame. */
  from?: number;
  /** Seconds at the front where the song was only leading in. They stay out of the clip unless someone trims back into them. */
  lead?: number;
};

/** A piece of a shot, in the order it plays. start and length are seconds of the shot's own video. */
export type Take = Omit<Shot, "id"> & {
  id: string;
  shotId: string;
  start: number;
  length: number;
  fx: FxClip[];
  inStyle: TransitionKey;
  outStyle: TransitionKey;
  inLen: number;
  outLen: number;
  inDir: TransitionDir;
  outDir: TransitionDir;
};

/** An effect on the finished clip. No end means it stays on. */
export type ClipEffect = { id: string; key: EditFxKey; amount: number; from: number; to: number | null; color: string };

export type SongHit = { at: number; strength: number };

const LEAST = 0.3;
const CUT_DEFAULTS = {
  inStyle: "cut" as TransitionKey,
  outStyle: "cut" as TransitionKey,
  inLen: TRANSITION_SEC,
  outLen: TRANSITION_SEC,
  inDir: "left" as TransitionDir,
  outDir: "left" as TransitionDir,
};

export function takeSpan(take: Take) {
  if (!take.duration) return Math.max(0.2, take.length);
  return Math.min(take.length, Math.max(0.2, take.duration - take.start));
}

/** Seconds the piece is on screen. */
export function takePlay(take: Take) {
  return takeSpan(take) / (take.speed || 1);
}

export function clipTimeAt(takes: Take[], index: number) {
  return takes.slice(0, index).reduce((sum, take) => sum + takePlay(take), 0);
}

export function piece(shot: Shot, from = 0, to = shot.duration / shot.speed): Take {
  return {
    ...shot,
    id: crypto.randomUUID(),
    shotId: shot.id,
    start: from * shot.speed,
    length: (to - from) * shot.speed,
    fx: [],
    ...CUT_DEFAULTS,
  };
}

/** Where in the song part a piece begins. */
export function takeSong(take: Take) {
  return (take.from ?? 0) + take.start / take.speed;
}

const shotBegins = (shot: Shot) => (shot.from ?? 0) + (shot.lead ?? 0);
const shotEnds = (shot: Shot) => (shot.from ?? 0) + shot.duration / shot.speed;

/** The piece of a shot that covers this part of the song. */
export function songPiece(shot: Shot, from: number, to: number): Take {
  const first = shot.from ?? 0;
  return piece(shot, Math.max(0, from - first), to - first);
}

/** Where the song jumps up in volume: kicks, snares and drops. Times count from `from`. */
export function songHits(buffer: AudioBuffer, from: number, length: number): SongHit[] {
  const data = buffer.getChannelData(0);
  const hop = Math.round(buffer.sampleRate * 0.02);
  const first = Math.floor(from * buffer.sampleRate);
  const loud: number[] = [];
  for (let at = first; at + hop < data.length && at < first + length * buffer.sampleRate; at += hop) {
    let sum = 0;
    for (let i = at; i < at + hop; i += 4) sum += data[i] * data[i];
    loud.push(Math.sqrt(sum / (hop / 4)));
  }
  const rise = loud.map((value, i) => Math.max(0, value - (loud[i - 1] + (loud[i - 2] ?? 0)) / 2 || 0));
  const top = Math.max(...rise, 0);
  if (top < 0.01) return [];
  return rise.flatMap((value, i) =>
    value > top * 0.2 && value >= (rise[i - 1] ?? 0) && value > (rise[i + 1] ?? 0)
      ? [{ at: (i * hop) / buffer.sampleRate, strength: value / top }]
      : [],
  );
}

/** Cuts land about every two seconds, moved onto the strongest hit nearby. */
function cutTimes(first: number, total: number, hits: SongHit[], bpm: number) {
  const beat = bpm > 0 ? 60 / bpm : 0;
  const pace = beat ? beat * Math.max(1, Math.round(2.1 / beat)) : 2.1;
  const times: number[] = [];
  let last = first;
  while (total - last > pace + 1.2) {
    const want = last + pace;
    let best = want;
    let score = 0;
    for (const hit of hits) {
      const off = Math.abs(hit.at - want);
      if (off > 0.75) continue;
      const value = hit.strength * (1 - off);
      if (value > score) {
        score = value;
        best = hit.at;
      }
    }
    times.push(best);
    last = best;
  }
  return times;
}

/**
 * Cuts the shots into one video. Each one was filmed to a known part of the song, so switching between them
 * keeps the lips on the words. Shots of the same part take turns, and shots of later parts follow on.
 */
export function mixShots(shots: Shot[], limit: number, hits: SongHit[], bpm: number, old: Take[] = []): Take[] {
  const stops = (shot: Shot) => Math.min(limit, shotEnds(shot));
  const able = shots.filter((shot) => stops(shot) - shotBegins(shot) > 0.05);
  if (able.length === 0) return [];
  const start = Math.min(...able.map(shotBegins));
  // A part nobody filmed ends the clip there. Filming it brings back whatever comes after.
  let last = able[0];
  let reach = start;
  for (const shot of [...able].sort((a, b) => shotBegins(a) - shotBegins(b))) {
    if (shotBegins(shot) > reach + 0.05) break;
    if (stops(shot) <= reach) continue;
    reach = stops(shot);
    last = shot;
  }
  // Nobody stops two takes at the same instant. A moment is dropped so either one can be the ending.
  const total = Math.min(...able.filter((shot) => Math.abs(shotBegins(shot) - shotBegins(last)) < 0.05 && stops(shot) > reach - 0.75).map(stops));
  const times = able.length > 1 ? cutTimes(start, total, hits, bpm) : [];
  const used = new Map<string, number>();
  const parts: { shot: Shot; from: number; to: number }[] = [];
  for (let from = start; from < total - 0.05; from = parts[parts.length - 1].to) {
    const before = parts.at(-1);
    const next = times.find((time) => time > from + LEAST) ?? total;
    const here = able.filter((shot) => shotBegins(shot) <= from + 0.05 && stops(shot) > from + 0.05);
    const whole = here.filter((shot) => stops(shot) >= next - 0.05);
    const pool = whole.length > 0 ? whole : [here.reduce((far, shot) => (stops(shot) > stops(far) ? shot : far))];
    const fresh = pool.filter((shot) => shot !== before?.shot);
    const shot = (fresh.length > 0 ? fresh : pool).reduce((best, item) => ((used.get(item.id) ?? 0) < (used.get(best.id) ?? 0) ? item : best));
    const to = Math.min(next, stops(shot));
    used.set(shot.id, (used.get(shot.id) ?? 0) + 1);
    if (before?.shot === shot) before.to = to;
    else parts.push({ shot, from, to });
  }
  const first = old[0];
  const end = old.at(-1);
  return parts.map(({ shot, from, to }, index) => {
    const part = songPiece(shot, from, to);
    if (!first || !end) return part;
    // A new take shouldn't throw away the transitions that were picked.
    const join = old.length > 1 ? { style: first.outStyle, len: first.outLen, dir: first.outDir } : null;
    if (index === 0) Object.assign(part, { inStyle: first.inStyle, inLen: first.inLen, inDir: first.inDir });
    else if (join) Object.assign(part, { inStyle: join.style, inLen: join.len, inDir: join.dir });
    if (index === parts.length - 1) Object.assign(part, { outStyle: end.outStyle, outLen: end.outLen, outDir: end.outDir });
    else if (join) Object.assign(part, { outStyle: join.style, outLen: join.len, outDir: join.dir });
    return part;
  });
}

/** Shows another shot in a piece, at the same moment of the song. */
export function swapShot(take: Take, shot: Shot): Take | null {
  const from = takeSong(take);
  const to = from + takePlay(take);
  if (shotEnds(shot) < to - 0.05 || (shot.from ?? 0) > from + 0.05) return null;
  const next = songPiece(shot, from, to);
  return { ...take, ...shot, from: shot.from, lead: shot.lead, id: next.id, shotId: shot.id, start: next.start, length: next.length };
}

/**
 * Drags one end of a piece by `by` seconds. In a music video the pieces are tied together, so moving a
 * cut makes one longer and its neighbor shorter, and everything after it stays on the song.
 */
export function trimTake(takes: Take[], index: number, edge: "start" | "end", by: number, tied: boolean): Take[] {
  const left = edge === "end" ? index : index - 1;
  const one = takes[left];
  const two = takes[left + 1];
  if (tied && one && two) {
    const from = takeSong(one);
    const cut = from + takePlay(one);
    const end = cut + takePlay(two);
    const ceiling = Math.min(end - LEAST, shotEnds(one));
    const next = Math.max(from + LEAST, two.from ?? 0, Math.min(ceiling, cut + by));
    return takes.map((take, i) => {
      if (i === left) return { ...take, length: (next - from) * take.speed };
      if (i === left + 1) return { ...take, start: (next - (take.from ?? 0)) * take.speed, length: (end - next) * take.speed };
      return take;
    });
  }
  return takes.map((take, i) => {
    if (i !== index) return take;
    const span = takeSpan(take);
    const stop = take.start + span;
    const least = Math.min(span, LEAST * take.speed);
    if (edge === "start") {
      const start = Math.min(stop - least, Math.max(0, take.start + by * take.speed));
      return { ...take, start, length: stop - start };
    }
    const most = Math.max(least, (take.duration || span) - take.start);
    return { ...take, length: Math.min(most, Math.max(least, span + by * take.speed)) };
  });
}

/**
 * Removes a piece. In a music video its neighbor plays on instead, so the song has no hole. When neither
 * neighbor was filmed that far, the clip ends there.
 */
export function cutOut(takes: Take[], index: number, tied: boolean): Take[] {
  const gone = takes[index];
  const rest = takes.filter((_, i) => i !== index);
  if (!tied || index === 0 || index === takes.length - 1) return rest;
  const from = takeSong(gone);
  const to = from + takePlay(gone);
  const before = takes[index - 1];
  const after = takes[index + 1];
  if (shotEnds(before) >= to - 0.05) {
    return rest.map((take) => (take === before ? { ...take, length: (to - (take.from ?? 0)) * take.speed - take.start } : take));
  }
  if ((after.from ?? 0) > from + 0.05) return takes.slice(0, index);
  return rest.map((take) =>
    take === after ? { ...take, start: startIn(take, from), length: takeSpan(take) + (take.start - startIn(take, from)) } : take,
  );
}

/** The second of a piece's own video that goes with a moment of the song. */
function startIn(take: Take, song: number) {
  return Math.max(0, song - (take.from ?? 0)) * take.speed;
}

/** Trimming can leave the clip shorter than something's own time, so it moves back inside. */
export function fitSpan(from: number, to: number | null, total: number) {
  const start = Math.min(from, Math.max(0, total - LEAST));
  return { from: start, to: to === null || to >= total - 0.02 ? null : Math.max(start + LEAST, to) };
}

export function tapeSpans(effects: ClipEffect[], total: number): TapeSpan[] {
  const stops = effects
    .filter((item) => item.key === "tape")
    .map((item) => ({ ...fitSpan(item.from, item.to, total), amount: item.amount }))
    .sort((a, b) => a.from - b.from);
  // The sound can only stop once at a time, so a second one cuts the first short.
  return stops.flatMap((item, index) => {
    const to = Math.min(item.to ?? total, (stops[index + 1]?.from ?? Infinity) - 0.05);
    return to - item.from > 0.1 ? [tapeStop(item.from, to, item.amount)] : [];
  });
}

/** Effects are set on the finished clip, but each piece draws its own. */
export function spreadEffects(takes: Take[], effects: ClipEffect[]): Take[] {
  const total = clipTimeAt(takes, takes.length);
  const placed = effects.map((item) => ({ ...item, ...fitSpan(item.from, item.to, total) }));
  return takes.map((take, index) => {
    const from = clipTimeAt(takes, index);
    const to = from + takePlay(take);
    const inside = (time: number) => take.start + (time - from) * take.speed;
    return {
      ...take,
      fx: placed
        .filter((item) => item.from < to && (item.to ?? total) > from)
        .map((item) => ({
          id: item.id,
          key: item.key,
          amount: item.amount,
          start: inside(item.from),
          end: inside(item.to ?? total + 1),
          fade: FX_FADE * take.speed,
        })),
    };
  });
}
