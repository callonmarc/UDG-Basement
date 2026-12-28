import { readable } from "./media";
import { FxStage, fxAt, fxSets, type EditFx, type FrameOpts, type FxClip, spanAmount, textAt, type ClipText } from "./fx";
import { cutLength, joinStyle, type TransitionDir, type TransitionKey } from "./transitions";
import { fileForRecording as fileFromBlob } from "./record-file";
import type { Look } from "./looks";
import { stickersAt, type Sticker } from "./stickers";
import { tapeBus, tapeDrag, tapeOn, tapeTime, type TapeSpan } from "./tape";

export type CamFacing = "user" | "environment";

export type ZoomRange = { min: number; max: number; step: number; hardware: boolean };

type ZoomCaps = MediaTrackCapabilities & {
  zoom?: { min: number; max: number; step?: number };
};

export function recorderMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const types = ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

/** Browsers default to a low bitrate that turns blocky when the camera moves. */
export function recorderOptions(videoBitsPerSecond: number): MediaRecorderOptions {
  const mimeType = recorderMime();
  return { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond, audioBitsPerSecond: 128_000 };
}

/** Milliseconds between saves while recording. iPhones on iOS 26 can stop writing the picture when it's off or very short. */
const SAVE_EVERY = 1000;

export function startRecorder(rec: MediaRecorder) {
  rec.start(SAVE_EVERY);
}

/**
 * Fresh recordings often say their length is Infinity until something seeks past the end. iPhones can also give the
 * length of only the first part of one, so a length well under `expected` gets checked by jumping to where the end should be.
 */
export async function measureDuration(url: string, expected = 0): Promise<number> {
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  const real = () => (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0);
  const until = (events: string[], ms: number, ready: () => boolean) =>
    new Promise<void>((resolve) => {
      const done = () => {
        window.clearTimeout(id);
        events.forEach((name) => video.removeEventListener(name, check));
        resolve();
      };
      const check = (event: Event) => {
        if (event.type === "error" || ready()) done();
      };
      const id = window.setTimeout(done, ms);
      events.forEach((name) => video.addEventListener(name, check));
    });
  try {
    const loaded = until(["loadedmetadata", "error"], 3000, () => video.readyState >= 1);
    video.src = url;
    await loaded;
    if (!real() && video.readyState >= 1) {
      const known = until(["durationchange", "error"], 2000, () => real() > 0);
      video.currentTime = 1e7;
      await known;
    }
    if (expected && real() && real() < expected - 0.4) {
      const more = until(["seeked", "durationchange", "error"], 1500, () => real() > expected - 0.4 || !video.seeking);
      video.preload = "auto";
      video.currentTime = expected;
      await more;
      return Math.max(real(), video.currentTime);
    }
    return real() || expected;
  } finally {
    video.removeAttribute("src");
    video.load();
  }
}

/** Digital zoom isn't in the camera's own video, so takes remember how it moved. */
export type ZoomMark = { at: number; zoom: number };

export function zoomAt(marks: ZoomMark[] | undefined, time: number) {
  if (!marks?.length) return 1;
  let index = 0;
  while (index + 1 < marks.length && marks[index + 1].at <= time) index += 1;
  const from = marks[index];
  const to = marks[index + 1];
  if (!to || time <= from.at || to.at - from.at > 0.25) return from.zoom;
  return from.zoom + ((to.zoom - from.zoom) * (time - from.at)) / (to.at - from.at);
}

export function fileForRecording(blob: Blob): File {
  return fileFromBlob(blob);
}

const MIC = { echoCancellation: true, noiseSuppression: true };

/** Just the mic, for a camera that's already open. */
export async function micTrack() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: MIC });
  return stream.getAudioTracks()[0];
}

/**
 * Some phones stop saving the camera partway through a take. Drawing the camera and recording the drawing gets around
 * that, but it costs more, so it's only used on a phone that has done it.
 */
export function steadyTrack(video: HTMLVideoElement) {
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth || 720;
  canvas.height = video.videoHeight || 1280;
  canvas.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d", { alpha: false });
  let id = 0;
  // Drawn when the camera has a new picture. A timer of its own would skip some and double others.
  const framed = "requestVideoFrameCallback" in video;
  const paint = () => {
    ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
    id = framed ? video.requestVideoFrameCallback(paint) : window.requestAnimationFrame(paint);
  };
  paint();
  const track = canvas.captureStream(30).getVideoTracks()[0];
  return {
    track,
    close: () => {
      if (framed) video.cancelVideoFrameCallback(id);
      else window.cancelAnimationFrame(id);
      track.stop();
      canvas.remove();
    },
  };
}

const CUTS_SHORT = "udg-cuts-short";

export function cutsShort() {
  try {
    return window.localStorage.getItem(CUTS_SHORT) === "1";
  } catch {
    return false;
  }
}

export function markCutsShort() {
  try {
    window.localStorage.setItem(CUTS_SHORT, "1");
  } catch {
    /* private tabs can't keep it */
  }
}

/** Seconds between asking a waiting video to play and it moving. Phones take a moment, which showed as a freeze on every cut. */
let wake = 0.1;
export const wakeTime = () => wake;

/** Starts a video that's waiting for its cut, and learns how long this phone takes to do it. */
export function rollVideo(video: HTMLVideoElement) {
  const from = video.currentTime;
  const asked = performance.now();
  void video.play().catch(() => undefined);
  const look = () => {
    const passed = (performance.now() - asked) / 1000;
    if (passed > 0.6) return;
    if (video.currentTime > from + 0.004) wake = Math.min(0.3, Math.max(0.03, wake * 0.6 + passed * 0.4));
    else window.requestAnimationFrame(look);
  };
  window.requestAnimationFrame(look);
}

/** How early the next take starts rolling, so it's already moving when its cut comes. Only when it was filmed that early. */
export const RUN_IN = 0.3;

/** Leave `sound` off and the mic stays closed. An open mic makes iPhones turn the song down and stutter it, like on a call. */
export async function cameraStream(facing: CamFacing, sound = true): Promise<MediaStream> {
  // A clip is 720 x 1280, so a phone held upright gains nothing from a bigger picture, only lag.
  const phone = window.matchMedia("(pointer: coarse)").matches;
  const audio = sound && MIC;
  const size = { facingMode: { ideal: facing }, width: { ideal: phone ? 1280 : 1920 }, height: { ideal: phone ? 720 : 1080 } };
  const tries: MediaStreamConstraints[] = [
    // In dim light a phone drops to 15 pictures a second to let more light in, and that looks laggy.
    { audio, video: { ...size, frameRate: { ideal: 30, min: 24 } } },
    { audio, video: { ...size, frameRate: { ideal: 30 } } },
    {
      audio: sound,
      video: { facingMode: { ideal: facing } },
    },
    { audio: sound, video: true },
  ];
  let last: unknown;
  for (const constraints of tries) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      await setTrackZoom(stream, zoomRange(stream).min);
      return stream;
    } catch (error) {
      last = error;
    }
  }
  throw last instanceof Error ? last : new Error("camera");
}

export function zoomRange(stream: MediaStream | null): ZoomRange {
  const track = stream?.getVideoTracks()[0];
  const caps = track?.getCapabilities?.() as ZoomCaps | undefined;
  if (caps?.zoom && caps.zoom.max > caps.zoom.min) {
    return {
      min: caps.zoom.min,
      max: Math.min(caps.zoom.max, caps.zoom.min * 4),
      step: caps.zoom.step || 0.1,
      hardware: true,
    };
  }
  return { min: 1, max: 3, step: 0.05, hardware: false };
}

export async function setTrackZoom(stream: MediaStream | null, zoom: number): Promise<void> {
  const track = stream?.getVideoTracks()[0];
  if (!track) return;
  const range = zoomRange(stream);
  if (!range.hardware) return;
  const next = Math.min(range.max, Math.max(range.min, zoom));
  try {
    await track.applyConstraints({
      advanced: [{ zoom: next }] as unknown as MediaTrackConstraintSet[],
    });
  } catch {
    /* phone kept its own zoom */
  }
}

function audioCtor() {
  return window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
}

let studioCtx: AudioContext | null = null;
const songBuffers = new Map<string, AudioBuffer>();

export function unlockAudio() {
  const Ctor = audioCtor();
  if (!Ctor) return null;
  if (!studioCtx || studioCtx.state === "closed") studioCtx = new Ctor();
  if (studioCtx.state === "suspended") void studioCtx.resume().catch(() => undefined);
  return studioCtx;
}

/** iPhones mute this kind of sound with the side switch unless the page says it's playing music. */
export function sayMusic(on: boolean) {
  const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = on ? "playback" : "auto";
}

/**
 * How much faster a video should run to catch up to its song. It picks one speed and keeps it until the two
 * line up, because every change of speed is a tiny stutter on a phone.
 */
export function catchUp() {
  let speed = 0;
  return (late: number) => {
    const off = Math.abs(late);
    if (off < 0.015) speed = 0;
    else if (off > 0.05 && (speed === 0 || Math.sign(speed) !== Math.sign(late))) speed = Math.sign(late) * (off > 0.12 ? 0.12 : 0.06);
    return speed;
  };
}

let songEpoch = 0;
let songLive = true;

export function setSongLive(on: boolean) {
  songLive = on;
  if (on) return;
  songEpoch += 1;
  document.querySelectorAll("audio").forEach((node) => {
    node.pause();
  });
}

async function playSong(song: HTMLAudioElement) {
  const epoch = songEpoch;
  await song.play().catch(() => undefined);
  if (epoch !== songEpoch) song.pause();
}

export async function hearSong(song: HTMLAudioElement | null) {
  if (!song || !songLive) return;
  unlockAudio();
  song.muted = false;
  song.defaultMuted = false;
  song.volume = 1;
  if (!song.paused) return;
  await playSong(song);
}

export function holdSong(song: HTMLAudioElement | null, time?: number) {
  songEpoch += 1;
  if (!song) return;
  song.pause();
  if (time == null || !Number.isFinite(time)) return;
  if (Math.abs(song.currentTime - time) > 0.04) {
    try {
      song.currentTime = Math.max(0, time);
    } catch {
      /* song metadata is not ready yet */
    }
  }
}

export async function cueSong(song: HTMLAudioElement | null, time: number, rate = 1) {
  if (!song || !songLive) return;
  unlockAudio();
  song.muted = false;
  song.defaultMuted = false;
  song.volume = 1;
  song.playbackRate = rate || 1;
  if (Math.abs(song.currentTime - time) > 0.08) {
    try {
      song.currentTime = Math.max(0, time);
    } catch {
      /* song metadata is not ready yet */
    }
  }
  if (!song.paused) return;
  await playSong(song);
}

export function releaseSong(song: HTMLAudioElement | null) {
  holdSong(song);
}

export function hushSongs() {
  songEpoch += 1;
  document.querySelectorAll("audio").forEach((node) => {
    node.pause();
  });
}

export async function playPreview(song: HTMLAudioElement | null) {
  if (!song) return;
  unlockAudio();
  song.muted = false;
  song.defaultMuted = false;
  song.volume = 1;
  await playSong(song);
}

/** Songs picked off the phone. The finished clip has the song in it, so the song itself never gets uploaded. */
const songFiles = new Map<string, File>();

/** A link to a song that only works on this phone, until the page closes. */
export function keepSong(file: File): string {
  for (const [url, kept] of songFiles) {
    if (kept.name === file.name && kept.size === file.size && kept.lastModified === file.lastModified) return url;
  }
  const url = URL.createObjectURL(file);
  songFiles.set(url, file);
  return url;
}

export const keptSong = (url: string) => songFiles.get(url) ?? null;

/** Seconds between a sound being made and it coming out of the phone. Bluetooth takes longer. Not every browser says. */
const soundDelay = (ctx: AudioContext) => Math.min(0.4, Math.max(0, ctx.outputLatency || ctx.baseLatency || 0));

/** Pass the file when there is one. Pages aren't allowed to fetch files that only live in the browser. */
export async function decodeSong(url: string, file?: Blob): Promise<AudioBuffer | null> {
  const cached = songBuffers.get(url);
  if (cached) return cached;
  const ctx = unlockAudio();
  if (!ctx || !url) return null;
  try {
    const res = file ?? songFiles.get(url) ?? (await fetch(readable(url)));
    if (res instanceof Response && !res.ok) return null;
    const data = await res.arrayBuffer();
    const buffer = await ctx.decodeAudioData(data.slice(0));
    songBuffers.set(url, buffer);
    return buffer;
  } catch {
    return null;
  }
}

/** The song for a take. Without a `cam` it's only played, for when the phone's own camera does the filming. */
export async function mixSong(
  cam: MediaStream | null,
  songUrl: string,
  start: number,
  rate: number,
): Promise<{
  stream: MediaStream;
  /** Starts the song after `wait` seconds. Gives back the time it's heard, like Date.now(). */
  start: (wait?: number) => number;
  hear: (on: boolean) => void;
  monitored: boolean;
  close: () => void;
}> {
  const video = cam?.getVideoTracks()[0];
  const mic = cam?.getAudioTracks()[0];
  const idle = { stream: cam ?? new MediaStream(), start: () => Date.now(), hear: () => undefined, monitored: false, close: () => undefined };
  if (!songUrl || (cam && !video)) return idle;
  const ctx = unlockAudio();
  const buffer = ctx ? await decodeSong(songUrl) : null;
  if (!ctx || !buffer) return idle;
  try {
    await ctx.resume();
    const dest = ctx.createMediaStreamDestination();
    const micSrc = mic ? ctx.createMediaStreamSource(new MediaStream([mic])) : null;
    const micGain = ctx.createGain();
    micGain.gain.value = 0.35;
    micSrc?.connect(micGain);
    micGain.connect(dest);
    const songGain = ctx.createGain();
    songGain.gain.value = 1;
    songGain.connect(dest);
    const monitor = ctx.createGain();
    monitor.gain.value = 0;
    songGain.connect(monitor);
    monitor.connect(ctx.destination);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate || 1;
    source.connect(songGain);
    const offset = Math.min(Math.max(0, start), Math.max(0, buffer.duration - 0.05));
    let started = false;
    const audio = dest.stream.getAudioTracks()[0];
    const stream = new MediaStream([video, audio].filter((track) => track !== undefined));
    return {
      stream,
      start: (wait = 0) => {
        if (!started) source.start(wait ? ctx.currentTime + wait : 0, offset);
        started = true;
        return Date.now() + (wait + soundDelay(ctx)) * 1000;
      },
      hear: (on) => {
        monitor.gain.value = on ? 1 : 0;
      },
      monitored: true,
      close: () => {
        monitor.gain.value = 0;
        try {
          source.stop();
        } catch {
          /* song already stopped */
        }
        try {
          source.disconnect();
          songGain.disconnect();
          monitor.disconnect();
          micSrc?.disconnect();
          micGain.disconnect();
        } catch {
          /* mix already closed */
        }
      },
    };
  } catch {
    return idle;
  }
}

/** Plays the sound of a tape stop over the preview. The real sound runs on, muted, so it's still in time after. */
export function tapeVoice() {
  let on: TapeSpan | null = null;
  let node: AudioBufferSourceNode | null = null;
  const quiet = () => {
    try {
      node?.stop();
      node?.disconnect();
    } catch {
      /* it already ended */
    }
    node = null;
    on = null;
  };
  return {
    quiet,
    /** True while the sound underneath has to be silent. `spot` turns a moment of the clip into a moment of the sound. */
    follow(span: TapeSpan | undefined, at: number, url: string, spot: (time: number) => number, speed = 1) {
      if (!span) {
        if (on) quiet();
        return false;
      }
      if (on && on.from === span.from && on.to === span.to && on.slow === span.slow) return true;
      quiet();
      on = span;
      const ctx = unlockAudio();
      const buffer = songBuffers.get(url);
      const drag = tapeDrag(span, at);
      if (!ctx || !buffer || drag > 0.95) return true;
      const left = span.slow * (1 - drag);
      const now = ctx.currentTime;
      node = ctx.createBufferSource();
      node.buffer = buffer;
      node.playbackRate.setValueAtTime(speed * (1 - drag), now);
      node.playbackRate.linearRampToValueAtTime(0.001, now + left);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(1, now + left * 0.8);
      gain.gain.linearRampToValueAtTime(0, now + left * 0.98);
      node.connect(gain);
      gain.connect(ctx.destination);
      node.start(now, Math.min(Math.max(0, spot(tapeTime(span, at))), buffer.duration));
      node.stop(now + left);
      return true;
    },
  };
}

const stages = new WeakMap<HTMLCanvasElement, FxStage>();

function stageFor(canvas: HTMLCanvasElement, surface: "gl" | "2d" = "gl") {
  let stage = stages.get(canvas);
  if (!stage) {
    stage = new FxStage(canvas, surface);
    stages.set(canvas, stage);
  }
  return stage;
}

export function drawCover(canvas: HTMLCanvasElement, video: HTMLVideoElement | HTMLCanvasElement, opts: FrameOpts) {
  stageFor(canvas).draw(video, opts);
}

/** Builds what the effects and cuts need before they're on screen. */
export function warmStage(canvas: HTMLCanvasElement, sets: string[][], cuts: TransitionKey[] = []) {
  return stageFor(canvas).prepare(sets, cuts);
}

export function startCanvasPump(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  read: () => FrameOpts | null,
  pace: "camera" | "screen" = "screen",
  /** Which video is on screen now, for a preview that switches between two. */
  live: () => HTMLVideoElement | null = () => video,
  /** True while something is moving that needs every frame, like a finger dragging text. */
  busy: () => boolean = () => false,
): () => void {
  const paint = () => {
    const source = live();
    if (!source || source.readyState < 2) return;
    const opts = read();
    if (opts) drawCover(canvas, source, opts);
  };
  // A camera makes about 30 pictures a second. Drawing more often than that is wasted work.
  if (pace === "camera" && "requestVideoFrameCallback" in video) {
    let id = 0;
    const onFrame = () => {
      paint();
      id = video.requestVideoFrameCallback(onFrame);
    };
    id = video.requestVideoFrameCallback(onFrame);
    return () => video.cancelVideoFrameCallback(id);
  }
  let raf = 0;
  let last = 0;
  // Each picture of the video gets drawn once, when it comes. Drawing on a timer of its own shows some twice and
  // skips others, which looks like stutter.
  let watched: HTMLVideoElement | null = null;
  let watch = 0;
  let fresh = false;
  const unwatch = () => watched?.cancelVideoFrameCallback?.(watch);
  const seen = () => {
    fresh = true;
    if (watched) watch = watched.requestVideoFrameCallback(seen);
  };
  const tick = (now: number) => {
    const source = live();
    if (source !== watched) {
      unwatch();
      watched = source;
      fresh = true;
      if (source && "requestVideoFrameCallback" in source) watch = source.requestVideoFrameCallback(seen);
    }
    const told = source && "requestVideoFrameCallback" in source && !source.paused && !source.seeking;
    if (fresh || busy() || now - last > (told ? 40 : 1000 / 30 - 5)) {
      last = now;
      fresh = false;
      paint();
    }
    raf = window.requestAnimationFrame(tick);
  };
  raf = window.requestAnimationFrame(tick);
  return () => {
    window.cancelAnimationFrame(raf);
    unwatch();
  };
}

type BakeInput = {
  takes: {
    url: string;
    start: number;
    length: number;
    speed: number;
    fx?: FxClip[];
    inStyle?: TransitionKey;
    outStyle?: TransitionKey;
    inLen?: number;
    outLen?: number;
    inDir?: TransitionDir;
    outDir?: TransitionDir;
    mirror?: boolean;
    zooms?: ZoomMark[];
  }[];
  look: Look;
  intensity: number;
  /** The part of the clip the filter is on for. */
  lookSpan: { from: number; to: number | null };
  text: ClipText;
  stickers: Sticker[];
  tapes: TapeSpan[];
  edit?: EditFx;
  reverse?: boolean;
  freeze?: boolean;
  ramp?: boolean;
  songUrl?: string;
  songStart?: number;
  /** Drops the sound of the takes. In a music video they only hold the song again, out of a phone speaker. */
  mute?: boolean;
  mark?: string;
  onProgress?: (ratio: number) => void;
};

/** Plays the edit into a finished video. Call it straight from a tap, or phones won't let the takes play with sound. */
export async function bakeClip(input: BakeInput): Promise<File> {
  const tidy: (() => void)[] = [];
  // A locked screen stops the video halfway.
  const awake = navigator.wakeLock?.request("screen").catch(() => null);
  try {
    return await bake(input, tidy);
  } finally {
    tidy.forEach((undo) => undo());
    void unlockAudio()?.resume().catch(() => undefined);
    void awake?.then((lock) => lock?.release()).catch(() => undefined);
  }
}

async function bake(input: BakeInput, tidy: (() => void)[]): Promise<File> {
  unlockAudio();
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1280;
  canvas.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none";
  document.body.appendChild(canvas);
  const graded = input.look.id !== "none" && input.intensity > 0;
  const effected = Boolean(input.edit && Object.values(input.edit).some((value) => value > 0)) || input.takes.some((take) => take.fx?.length);
  const styles = input.takes.flatMap((take) => [take.inStyle ?? "cut", take.outStyle ?? "cut"]);
  const blended = styles.some((style) => style !== "cut");
  const surface = graded || effected || blended || input.reverse || input.freeze || input.ramp ? "gl" : "2d";
  const probe = document.createElement("canvas");
  if (!probe.getContext("webgl") && !probe.getContext("2d")) throw new Error("Couldn't edit this clip.");
  let video = document.createElement("video");
  video.playsInline = true;
  video.muted = Boolean(input.mute);
  video.setAttribute("playsinline", "true");
  if (!input.takes[0]?.url.startsWith("blob:")) video.crossOrigin = "anonymous";
  let nextVideo = document.createElement("video");
  nextVideo.playsInline = true;
  nextVideo.crossOrigin = "anonymous";
  nextVideo.muted = true;
  for (const node of [video, nextVideo]) {
    node.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none";
    node.preload = "auto";
    document.body.appendChild(node);
    // Loading inside the tap is what lets it play with sound later on.
    node.load();
    tidy.push(() => {
      node.pause();
      node.remove();
      node.removeAttribute("src");
      node.load();
    });
  }
  const canvasStream = canvas.captureStream(30);
  tidy.push(() => {
    canvasStream.getTracks().forEach((track) => track.stop());
    canvas.remove();
  });
  const audioCtx = unlockAudio();
  let audioTrack: MediaStreamTrack | undefined;
  let songSource: AudioBufferSourceNode | undefined;
  let songZero = 0;
  let sound: ReturnType<typeof tapeBus> | undefined;
  // Stopping the song to load the next take chops the beat the cut lands on. So with a song, the next take
  // gets ready in the second video while this one plays, and the song runs straight through.
  const relay = Boolean(input.songUrl) && !input.reverse && !input.freeze && !input.ramp;
  if (audioCtx) {
    await audioCtx.resume().catch(() => undefined);
    const dest = audioCtx.createMediaStreamDestination();
    if (input.tapes.length) sound = tapeBus(audioCtx, dest);
    const out = sound?.input ?? dest;
    // In a music video nobody hears the takes. Left muted, phones start them without a fuss.
    if (!input.mute) try {
      const takeGain = audioCtx.createGain();
      takeGain.gain.value = input.songUrl ? 0.22 : 1;
      takeGain.connect(out);
      audioCtx.createMediaElementSource(video).connect(takeGain);
      if (relay) audioCtx.createMediaElementSource(nextVideo).connect(takeGain);
    } catch {
      /* some takes have no audio graph */
    }
    if (input.songUrl) {
      const buffer = await decodeSong(input.songUrl);
      if (buffer) {
        songSource = audioCtx.createBufferSource();
        tidy.push(() => songSource?.disconnect());
        songSource.buffer = buffer;
        const songGain = audioCtx.createGain();
        songGain.gain.value = 1;
        songSource.connect(songGain);
        songGain.connect(out);
        const offset = Math.min(Math.max(0, input.songStart || 0), Math.max(0, buffer.duration - 0.05));
        // The clock is stopped here, so the song waits for the first frame.
        await audioCtx.suspend().catch(() => undefined);
        songSource.start(0, offset);
        songZero = audioCtx.currentTime;
      }
    }
    audioTrack = dest.stream.getAudioTracks()[0];
  }
  const mixed = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...(audioTrack ? [audioTrack] : []),
  ]);
  const chunks: Blob[] = [];
  const rec = new MediaRecorder(mixed, recorderOptions(5_000_000));
  rec.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  const stopped = new Promise<void>((resolve, reject) => {
    rec.onstop = () => resolve();
    rec.onerror = () => reject(new Error("Couldn't edit this clip."));
  });
  stopped.catch(() => undefined);
  tidy.push(() => {
    if (rec.state !== "inactive") rec.stop();
  });
  // Loading and seeking happen with the recorder and the song both on hold, so they never end up in the clip.
  const hold = async () => {
    if (rec.state === "recording") rec.pause();
    await audioCtx?.suspend().catch(() => undefined);
  };
  const roll = async () => {
    await Promise.race([
      audioCtx?.resume().catch(() => undefined),
      new Promise((resolve) => window.setTimeout(resolve, 800)),
    ]);
    if (rec.state === "inactive") startRecorder(rec);
    else if (rec.state === "paused") rec.resume();
  };
  const total = input.takes.reduce((sum, take) => sum + Math.max(0.2, take.length / (take.speed || 1)) + (input.freeze ? 1 : 0), 0);
  const report = (time: number) => input.onProgress?.(Math.min(1, Math.max(0, time / total)));

  const wound = new Set<TapeSpan>();
  let markTime = 0;
  let current = input.takes[0];
  let upcoming: (typeof input.takes)[number] | undefined;
  const draw = (
    fx?: FxClip[],
    join?: { style: TransitionKey; progress: number; nextFx?: FxClip[]; mode: "in" | "out" | "join"; dir?: TransitionDir },
    time = markTime,
  ) => {
    report(time);
    // Lined up a moment early, so a busy phone can't make the sound start late.
    const tape = tapeOn(input.tapes, time + 0.3) ?? tapeOn(input.tapes, time);
    if (tape && audioCtx && !wound.has(tape)) {
      wound.add(tape);
      sound?.stop(tape, songSource ? songZero : audioCtx.currentTime - time);
    }
    stageFor(canvas, surface).draw(video, {
      mirror: Boolean(current.mirror),
      zoom: zoomAt(current.zooms, video.currentTime),
      nextMirror: Boolean(upcoming?.mirror),
      nextZoom: zoomAt(upcoming?.zooms, nextVideo.currentTime),
      look: input.look,
      intensity: input.intensity * spanAmount(input.lookSpan.from, input.lookSpan.to, time),
      text: textAt(input.text, time),
      stickers: stickersAt(input.stickers, time),
      tape: { spans: input.tapes, at: time },
      edit: fx ? fxAt(fx, video.currentTime) : input.edit,
      instant: true,
      next: join ? nextVideo : undefined,
      nextEdit: join?.nextFx ? fxAt(join.nextFx, nextVideo.currentTime) : undefined,
      transition: join ? { style: join.style, progress: join.progress, mode: join.mode, dir: join.dir } : undefined,
      mark: input.mark,
      time,
    });
  };

  // Anything still being built when it's needed would show up as a freeze in the video.
  if (surface === "gl") {
    await stageFor(canvas, surface).prepare([...new Map(input.takes.flatMap((take) => fxSets(take.fx ?? [], graded)).map((set) => [set.join("+"), set])).values(), ...(graded ? [["look"]] : [])], styles);
  }

  let primed = false;
  let priming: Promise<void> | undefined;
  /** Loads a take and waits, silent, on its first frame. */
  const prime = async (node: HTMLVideoElement, take: (typeof input.takes)[number], early = 0) => {
    primed = false;
    node.muted = true;
    if (node.src !== take.url) node.src = take.url;
    node.playbackRate = take.speed || 1;
    await tryPlay(node);
    await waitMeta(node);
    node.pause();
    await seekTo(node, take.start - early * (take.speed || 1));
    primed = true;
  };

  for (let index = 0; index < input.takes.length; index += 1) {
    const take = input.takes[index];
    const following = input.takes[index + 1];
    const handover = relay && index > 0;
    if (!handover) await hold();
    else if (!primed) {
      await hold();
      await priming;
    }
    current = take;
    upcoming = following;
    if (handover) {
      video.pause();
      [video, nextVideo] = [nextVideo, video];
      // Turning the sound on while it plays can make a phone pause it.
      if (!input.mute) video.muted = false;
    } else {
      video.crossOrigin = take.url.startsWith("blob:") ? "" : "anonymous";
      video.src = take.url;
      video.playbackRate = take.speed || 1;
      await tryPlay(video);
      await waitMeta(video);
      video.pause();
    }
    const end = take.start + Math.max(0.2, take.length);
    const span = Math.max(0.2, take.length / (take.speed || 1));
    const inLen = cutLength(take.inLen, span);
    const outLen = cutLength(take.outLen, span);
    const inStyle = index === 0 ? (take.inStyle ?? "cut") : "cut";
    const outStyle = following ? joinStyle(take.outStyle ?? "cut", following.inStyle ?? "cut") : (take.outStyle ?? "cut");
    const outDir = take.outDir ?? following?.inDir ?? "left";
    // With only the song to hear, the next take can already be rolling when its cut comes.
    const early = following && relay && input.mute && outStyle === "cut" ? Math.min(RUN_IN, following.start / (following.speed || 1)) : 0;
    let rolling = false;
    if (following && relay) {
      priming = prime(nextVideo, following, early);
      priming.catch(() => undefined);
      if (!handover) await priming;
    } else if (following && outStyle !== "cut") {
      nextVideo.src = following.url;
      nextVideo.playbackRate = following.speed || 1;
      // It waits on its first frame. Playing it early would show footage twice.
      await tryPlay(nextVideo);
      await waitMeta(nextVideo);
      nextVideo.pause();
      await seekTo(nextVideo, following.start);
    }
    if (input.reverse) await seekTo(video, end);
    else if (!handover) await seekTo(video, take.start);
    if (input.freeze) {
      await roll();
      const holdStarted = performance.now();
      const holdUntil = holdStarted + 1000;
      await new Promise<void>((resolve) => {
        const hold = () => {
          draw(take.fx, undefined, markTime + (performance.now() - holdStarted) / 1000);
          if (performance.now() >= holdUntil) resolve();
          else window.requestAnimationFrame(hold);
        };
        hold();
      });
      markTime += 1;
    }
    if (input.reverse) {
      await roll();
      for (let t = end; t >= take.start; t -= 1 / 24) {
        video.currentTime = Math.max(take.start, t);
        await waitSeek(video);
        draw(take.fx, undefined, markTime + (end - t) / (take.speed || 1));
        await new Promise((resolve) => window.setTimeout(resolve, 1000 / 24));
      }
      markTime += span;
      continue;
    }
    draw(take.fx, undefined, markTime);
    if (input.mute && index === 0) {
      // The song waits for the picture to really be moving, or the clip opens on a frozen frame.
      await tryPlay(video);
      for (let waited = 0; waited < 500 && video.currentTime <= take.start + 0.004; waited += 16) await wait(16);
    }
    await roll();
    if (!(await tryPlay(video))) {
      // Some phones only let one video make sound. The song matters more than the take's own audio.
      video.muted = true;
      await tryPlay(video);
    }
    const started = performance.now();
    const chase = catchUp();
    let drawn = 0;
    let seenAt = -1;
    let stuck = 0;
    let looked = started;
    await new Promise<void>((resolve, reject) => {
      const step = () => {
        const now = performance.now();
        // Time away from the app doesn't count, since nothing runs then.
        stuck = video.currentTime === seenAt ? stuck + Math.min(100, now - looked) : 0;
        seenAt = video.currentTime;
        looked = now;
        if (stuck > 6000) {
          reject(new Error("The video stopped playing."));
          return;
        }
        if (stuck > 500 && video.paused && !video.ended) {
          if (stuck > 2000) video.muted = true;
          void video.play().catch(() => undefined);
        }
        const heard = relay && songSource && audioCtx ? audioCtx.currentTime - songZero - markTime : null;
        const over = video.ended || video.currentTime >= end - 0.04 || (heard !== null && heard >= span);
        // 30 even frames a second. Timers drift, which made posted clips stutter.
        if (!over && performance.now() - drawn < 1000 / 30 - 5) {
          window.requestAnimationFrame(step);
          return;
        }
        drawn = performance.now();
        if (input.ramp) {
          const p = Math.min(1, (performance.now() - started) / (span * 1000));
          video.playbackRate = p < 0.5 ? 1.8 - p * 2.2 : 0.7 + (p - 0.5) * 2.2;
        } else if (heard !== null) {
          // The picture catches up to the song by an amount too small to see.
          const rate = (take.speed || 1) * (1 + chase(heard - (video.currentTime - take.start) / (take.speed || 1)));
          if (Math.abs(video.playbackRate - rate) > 0.001) video.playbackRate = rate;
        }
        // With a song, everything goes by the song. The picture can start a moment after it.
        const played = Math.max(0, heard ?? (performance.now() - started) / 1000);
        let join: { style: TransitionKey; progress: number; nextFx?: FxClip[]; mode: "in" | "out" | "join"; dir?: TransitionDir } | undefined;
        if (inStyle !== "cut" && played < inLen) {
          join = { style: inStyle, progress: played / inLen, mode: "in", dir: take.inDir };
        } else if (following && outStyle !== "cut" && (primed || !relay) && video.currentTime >= end - outLen * (take.speed || 1)) {
          const left = Math.max(0, end - video.currentTime) / (take.speed || 1);
          join = { style: outStyle, progress: 1 - left / outLen, nextFx: following.fx, mode: "join", dir: outDir };
        } else if (!following && outStyle !== "cut" && played > span - outLen) {
          join = { style: outStyle, progress: (played - (span - outLen)) / outLen, mode: "out", dir: take.outDir };
        }
        draw(take.fx, join, markTime + played);
        if (following && relay && input.mute && primed && !rolling && span - played <= early + wake) {
          rolling = true;
          rollVideo(nextVideo);
        }
        if (over) {
          video.pause();
          resolve();
          return;
        }
        window.requestAnimationFrame(step);
      };
      step();
    });
    markTime += span;
  }
  try {
    songSource?.stop();
  } catch {
    /* song already ended */
  }

  if (rec.state !== "inactive") rec.stop();
  await Promise.race([stopped, wait(5000)]);
  const blob = new Blob(chunks, { type: rec.mimeType || "video/webm" });
  if (!blob.size) throw new Error("Couldn't edit this clip.");
  return fileForRecording(blob);
}

function wait(ms: number) {
  return new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

/** Some phones never answer when a video isn't allowed to play. */
function tryPlay(video: HTMLVideoElement) {
  return Promise.race([
    video.play().then(
      () => true,
      () => false,
    ),
    wait(3000).then(() => !video.paused),
  ]);
}

async function waitMeta(video: HTMLVideoElement) {
  if (video.readyState >= 1) return;
  await Promise.race([
    new Promise((resolve) => {
      video.addEventListener("loadedmetadata", resolve, { once: true });
      video.addEventListener("error", resolve, { once: true });
    }),
    wait(8000),
  ]);
  if (video.readyState < 1) throw new Error("A take didn't load.");
}

function waitSeek(video: HTMLVideoElement) {
  return new Promise<void>((resolve) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    window.setTimeout(done, 400);
  });
}

async function seekTo(video: HTMLVideoElement, time: number) {
  if (video.readyState >= 2 && Math.abs(video.currentTime - time) < 0.01) return;
  const landed = waitSeek(video);
  video.currentTime = time;
  await landed;
}
