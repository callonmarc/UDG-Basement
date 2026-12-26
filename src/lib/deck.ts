"use client";

import { calm } from "./motion";

/**
 * The turntable tricks: slowing to a stop, winding back up, scratching, and knowing where the kicks are.
 * The song itself always plays from its own <audio>, so it keeps going with the phone locked. This only holds a
 * second copy of the part that's playing, and everything still works without it.
 */
export type Part = { src: string; /** Seconds into the file. */ from: number; length: number };
export type Kick = { at: number; hard: number };
type Reel = { src: string; from: number; to: number; buffer: AudioBuffer; kicks: Kick[] };

const RATE = 32000;
const TOO_BIG = 25_000_000;
const STOP = 0.5;
const WIND = 0.32;

const reels = new Map<string, Reel>();
const loading = new Map<string, Promise<Reel | null>>();
let ctx: AudioContext | null = null;
let scratcher: Promise<boolean> | null = null;
let resting = 0;

/** Call this on a tap. Phones only let sound start from one. */
function wake() {
  if (typeof AudioContext === "undefined") return null;
  window.clearTimeout(resting);
  if (!ctx || ctx.state === "closed") {
    ctx = new AudioContext();
    scratcher = null;
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
  return ctx;
}

function rest() {
  window.clearTimeout(resting);
  resting = window.setTimeout(() => {
    if (!playing || playing.audio.paused) void ctx?.suspend().catch(() => undefined);
  }, 4000);
}

function covers(reel: Reel | undefined, part: Part) {
  return reel && reel.from <= part.from + 0.05 && reel.to >= part.from + part.length - 0.05 ? reel : undefined;
}

async function record(part: Part): Promise<Reel | null> {
  try {
    const stop = new AbortController();
    const res = await fetch(part.src, { signal: stop.signal });
    if (!res.ok) return null;
    if (Number(res.headers.get("content-length")) > TOO_BIG) {
      stop.abort();
      return null;
    }
    const whole = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await res.arrayBuffer());
    // A full song takes up a lot of memory, so only the part people hear is kept.
    const first = Math.floor(Math.max(0, part.from - 0.5) * RATE);
    const last = Math.min(whole.length, Math.ceil((part.from + part.length + 1) * RATE));
    if (last - first < RATE / 4) return null;
    const buffer = new AudioBuffer({ length: last - first, numberOfChannels: Math.min(2, whole.numberOfChannels), sampleRate: RATE });
    for (let c = 0; c < buffer.numberOfChannels; c += 1) buffer.copyToChannel(whole.getChannelData(c).subarray(first, last), c);
    // A short file is all there, whatever length was asked for.
    const to = last === whole.length ? Infinity : last / RATE;
    const from = first / RATE;
    return { src: part.src, from, to, buffer, kicks: findKicks(buffer).map((kick) => ({ ...kick, at: kick.at + from })) };
  } catch {
    return null;
  }
}

/** A whole song held in memory is too much for a phone. It just plays without the tricks. */
const LONGEST = 60;

function load(part: Part): Promise<Reel | null> {
  if (part.length > LONGEST) return Promise.resolve(null);
  const have = covers(reels.get(part.src), part);
  if (have) return Promise.resolve(have);
  const key = `${part.src} ${part.from} ${part.length}`;
  const busy = loading.get(key);
  if (busy) return busy;
  const work = record(part).then((reel) => {
    loading.delete(key);
    if (reel) {
      reels.delete(reel.src);
      reels.set(reel.src, reel);
      if (reels.size > 3) reels.delete([...reels.keys()][0]);
    }
    return reel;
  });
  loading.set(key, work);
  return work;
}

/** The bass jumps up on a kick. */
export function findKicks(buffer: Pick<AudioBuffer, "getChannelData" | "sampleRate">): Kick[] {
  const data = buffer.getChannelData(0);
  const hop = Math.round(buffer.sampleRate * 0.015);
  const soft = 1 - Math.exp((-2 * Math.PI * 140) / buffer.sampleRate);
  const loud: number[] = [];
  let one = 0;
  let two = 0;
  for (let at = 0; at + hop <= data.length; at += hop) {
    let sum = 0;
    for (let i = at; i < at + hop; i += 1) {
      one += (data[i] - one) * soft;
      two += (one - two) * soft;
      sum += two * two;
    }
    loud.push(Math.sqrt(sum / hop));
  }
  const rise = loud.map((value, i) => (i < 3 ? 0 : Math.max(0, value - Math.min(loud[i - 1], loud[i - 2], loud[i - 3]))));
  const top = rise.reduce((most, value) => Math.max(most, value), 0);
  if (top < 0.01) return [];
  const kicks: Kick[] = [];
  rise.forEach((value, i) => {
    if (value < top * 0.35 || value < (rise[i - 1] ?? 0) || value <= (rise[i + 1] ?? 0)) return;
    const at = (i * hop) / buffer.sampleRate;
    const last = kicks.at(-1);
    if (!last || at - last.at > 0.2) kicks.push({ at, hard: value / top });
    else if (value / top > last.hard) kicks[kicks.length - 1] = { at: last.at, hard: value / top };
  });
  return kicks;
}

let playing: { audio: HTMLAudioElement; part: Part } | null = null;
const followers = new Set<() => void>();

/** What's playing right now, so the letters can move with it. */
export function follow(audio: HTMLAudioElement, part: Part) {
  playing = { audio, part };
  audio.addEventListener("pause", rest);
  if (calm()) return;
  void load(part).then(() => followers.forEach((tell) => tell()));
  followers.forEach((tell) => tell());
}

export function onFollow(tell: () => void) {
  followers.add(tell);
  return () => {
    followers.delete(tell);
  };
}

export function nowKicks(): { audio: HTMLAudioElement; kicks: Kick[] } | null {
  if (!playing) return null;
  const reel = covers(reels.get(playing.part.src), playing.part);
  return reel ? { audio: playing.audio, kicks: reel.kicks } : null;
}

let hush: (() => void) | null = null;

function voice(on: AudioContext, reel: Reel, at: number) {
  const source = on.createBufferSource();
  const gain = on.createGain();
  source.buffer = reel.buffer;
  source.connect(gain);
  gain.connect(on.destination);
  source.onended = () => gain.disconnect();
  source.start(0, Math.max(0, at - reel.from));
  return { source, gain };
}

function reelOf(audio: HTMLAudioElement) {
  const at = audio.currentTime;
  const reel = [...reels.values()].find((item) => new URL(item.src, location.href).href === audio.src);
  return reel && at >= reel.from && at - reel.from < reel.buffer.duration ? reel : undefined;
}

/** Pauses like a tape running out of power. The song is paused right away, only the sound trails off. */
export function tapePause(audio: HTMLAudioElement) {
  hush?.();
  hush = null;
  const reel = calm() || audio.muted ? undefined : reelOf(audio);
  if (reel && ctx?.state === "running") {
    const { source, gain } = voice(ctx, reel, audio.currentTime);
    const now = ctx.currentTime;
    source.playbackRate.setValueAtTime(1, now);
    source.playbackRate.linearRampToValueAtTime(0.03, now + STOP);
    gain.gain.setValueAtTime(audio.volume, now);
    gain.gain.setValueAtTime(audio.volume, now + STOP * 0.65);
    gain.gain.linearRampToValueAtTime(0, now + STOP);
    source.stop(now + STOP);
    hush = () => source.stop();
  }
  audio.pause();
  rest();
}

/** Call right before play(). The tape gets up to speed and lands exactly where the song is by then. */
export function tapePlay(audio: HTMLAudioElement) {
  hush?.();
  hush = null;
  const on = wake();
  const reel = calm() ? undefined : reelOf(audio);
  if (!on || !reel) return;
  let over = false;
  let sound: AudioBufferSourceNode | null = null;
  const finish = () => {
    if (over) return;
    over = true;
    window.clearTimeout(giveUp);
    audio.removeEventListener("play", quiet);
    audio.removeEventListener("playing", wind);
    audio.removeEventListener("pause", cut);
    audio.muted = false;
  };
  const cut = () => {
    finish();
    try {
      sound?.stop();
    } catch {
      /* it hadn't started */
    }
  };
  // Muted only once "play" has gone out, since other players look at that to know they should stop.
  const quiet = () => {
    audio.muted = true;
  };
  const wind = () => {
    if (on.state !== "running" || !reelOf(audio)) {
      finish();
      return;
    }
    const now = on.currentTime;
    const { source, gain } = voice(on, reel, audio.currentTime + WIND * 0.44);
    sound = source;
    source.playbackRate.setValueAtTime(0.12, now);
    source.playbackRate.linearRampToValueAtTime(1, now + WIND);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(audio.volume, now + 0.04);
    gain.gain.setValueAtTime(audio.volume, now + WIND);
    gain.gain.linearRampToValueAtTime(0, now + WIND + 0.03);
    source.stop(now + WIND + 0.04);
    window.setTimeout(finish, WIND * 1000);
  };
  const giveUp = window.setTimeout(finish, 1200);
  audio.addEventListener("play", quiet, { once: true });
  audio.addEventListener("playing", wind, { once: true });
  audio.addEventListener("pause", cut);
  hush = cut;
}

/** Hands over the song to a finger. Nothing sounds until the copy is loaded, but moving still works. */
export function scratch(part: Part, at: number) {
  hush?.();
  hush = null;
  const on = wake();
  let node: AudioWorkletNode | null = null;
  let spot = at;
  let over = false;
  if (on && !calm()) {
    // A failed load isn't kept, so the next scratch tries again.
    scratcher ??= on.audioWorklet?.addModule("/scratch.js").then(
      () => true,
      () => {
        scratcher = null;
        return false;
      },
    );
    void Promise.all([load(part), scratcher]).then(([reel, ready]) => {
      if (over || !reel || !ready || on !== ctx) return;
      node = new AudioWorkletNode(on, "scratch", { numberOfInputs: 0, outputChannelCount: [2] });
      const song = Array.from({ length: reel.buffer.numberOfChannels }, (_, c) => reel.buffer.getChannelData(c).slice());
      node.port.postMessage({ song, rate: RATE, at: spot - reel.from }, song.map((data) => data.buffer));
      node.connect(on.destination);
      from = reel.from;
    });
  }
  let from = 0;
  return {
    move(to: number) {
      spot = to;
      node?.port.postMessage({ at: to - from });
    },
    stop() {
      over = true;
      const old = node;
      old?.port.postMessage({ stop: true });
      window.setTimeout(() => old?.disconnect(), 200);
      rest();
    },
  };
}

/** Loads a song before it's needed, on a finger going down. */
export function warm(part: Part) {
  wake();
  if (!calm()) void load(part);
}
