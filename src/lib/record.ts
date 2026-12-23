import { FxStage, fxAt, type EditFx, type FrameOpts, type FxClip } from "./fx";
import { fileForRecording as fileFromBlob } from "./record-file";
import { LOOKS, type Look } from "./looks";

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

export function fileForRecording(blob: Blob): File {
  return fileFromBlob(blob);
}

export async function cameraStream(facing: CamFacing): Promise<MediaStream> {
  const tries: MediaStreamConstraints[] = [
    {
      audio: { echoCancellation: true, noiseSuppression: true },
      video: {
        facingMode: { ideal: facing },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
        frameRate: { ideal: 30 },
      },
    },
    {
      audio: true,
      video: { facingMode: { ideal: facing } },
    },
    { audio: true, video: true },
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

export async function mixSong(
  cam: MediaStream,
  song: HTMLAudioElement | null,
): Promise<{ stream: MediaStream; close: () => void }> {
  const video = cam.getVideoTracks()[0];
  const mic = cam.getAudioTracks()[0];
  if (!song || !video) return { stream: cam, close: () => undefined };
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return { stream: cam, close: () => undefined };
  try {
    const ctx = new Ctor();
    const dest = ctx.createMediaStreamDestination();
    if (mic) ctx.createMediaStreamSource(new MediaStream([mic])).connect(dest);
    const src = ctx.createMediaElementSource(song);
    const gain = ctx.createGain();
    gain.gain.value = 0.9;
    src.connect(gain);
    gain.connect(dest);
    gain.connect(ctx.destination);
    await ctx.resume();
    const audio = dest.stream.getAudioTracks()[0];
    const stream = new MediaStream(audio ? [video, audio] : [video]);
    return {
      stream,
      close: () => {
        void ctx.close().catch(() => undefined);
      },
    };
  } catch {
    return { stream: cam, close: () => undefined };
  }
}

const stages = new WeakMap<HTMLCanvasElement, FxStage>();

function stageFor(canvas: HTMLCanvasElement) {
  let stage = stages.get(canvas);
  if (!stage) {
    stage = new FxStage(canvas);
    stages.set(canvas, stage);
  }
  return stage;
}

export function drawCover(canvas: HTMLCanvasElement, video: HTMLVideoElement, opts: FrameOpts) {
  stageFor(canvas).draw(video, opts);
}

export function startCanvasPump(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  read: () => FrameOpts,
  rawCanvas?: HTMLCanvasElement,
): () => void {
  let raf = 0;
  const tick = () => {
    if (video.readyState >= 2) {
      const opts = read();
      drawCover(canvas, video, opts);
      if (rawCanvas) {
        drawCover(rawCanvas, video, { ...opts, look: LOOKS[0], intensity: 0, text: undefined });
      }
    }
    raf = window.requestAnimationFrame(tick);
  };
  raf = window.requestAnimationFrame(tick);
  return () => window.cancelAnimationFrame(raf);
}

export async function bakeClip(input: {
  takes: { url: string; start: number; length: number; speed: number; fx?: FxClip[] }[];
  look: Look;
  intensity: number;
  text: string;
  textPos: "top" | "mid" | "bottom";
  textColor: string;
  edit?: EditFx;
  reverse?: boolean;
  freeze?: boolean;
  ramp?: boolean;
}): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1280;
  if (!canvas.getContext("2d")) throw new Error("Couldn't edit this clip.");
  const video = document.createElement("video");
  video.playsInline = true;
  video.crossOrigin = "anonymous";
  const canvasStream = canvas.captureStream(30);
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  let audioTrack: MediaStreamTrack | undefined;
  let audioCtx: AudioContext | undefined;
  if (Ctor) {
    audioCtx = new Ctor();
    const dest = audioCtx.createMediaStreamDestination();
    try {
      const src = audioCtx.createMediaElementSource(video);
      src.connect(dest);
    } catch {
      /* some takes have no audio graph */
    }
    audioTrack = dest.stream.getAudioTracks()[0];
    await audioCtx.resume();
  }
  const mixed = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...(audioTrack ? [audioTrack] : []),
  ]);
  const mime = recorderMime();
  const chunks: Blob[] = [];
  const rec = mime ? new MediaRecorder(mixed, { mimeType: mime }) : new MediaRecorder(mixed);
  rec.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };
  const stopped = new Promise<void>((resolve, reject) => {
    rec.onstop = () => resolve();
    rec.onerror = () => reject(new Error("Couldn't edit this clip."));
  });
  rec.start(200);

  const draw = (fx?: FxClip[]) => {
    drawCover(canvas, video, {
      mirror: false,
      zoom: 1,
      look: input.look,
      intensity: input.intensity,
      text: input.text,
      textPos: input.textPos,
      textColor: input.textColor,
      edit: fx ? fxAt(fx, video.currentTime) : input.edit,
      instant: true,
    });
  };

  for (const take of input.takes) {
    video.src = take.url;
    video.playbackRate = take.speed || 1;
    await video.play().catch(() => undefined);
    await waitMeta(video);
    const end = take.start + Math.max(0.2, take.length);
    if (input.freeze) {
      video.currentTime = take.start;
      await waitSeek(video);
      const holdUntil = performance.now() + 1000;
      await new Promise<void>((resolve) => {
        const hold = () => {
          draw(take.fx);
          if (performance.now() >= holdUntil) resolve();
          else window.requestAnimationFrame(hold);
        };
        hold();
      });
    }
    if (input.reverse) {
      video.pause();
      for (let t = end; t >= take.start; t -= 1 / 24) {
        video.currentTime = Math.max(take.start, t);
        await waitSeek(video);
        draw(take.fx);
        await new Promise((resolve) => window.setTimeout(resolve, 1000 / 24));
      }
      continue;
    }
    video.currentTime = take.start;
    await video.play().catch(() => undefined);
    const started = performance.now();
    const span = Math.max(0.2, take.length / (take.speed || 1));
    await new Promise<void>((resolve) => {
      const step = () => {
        if (input.ramp) {
          const p = Math.min(1, (performance.now() - started) / (span * 1000));
          video.playbackRate = p < 0.5 ? 1.8 - p * 2.2 : 0.7 + (p - 0.5) * 2.2;
        }
        draw(take.fx);
        if (video.ended || video.currentTime >= end - 0.04) {
          video.pause();
          resolve();
          return;
        }
        window.requestAnimationFrame(step);
      };
      step();
    });
  }

  rec.stop();
  await stopped;
  canvasStream.getTracks().forEach((track) => track.stop());
  void audioCtx?.close().catch(() => undefined);
  const blob = new Blob(chunks, { type: rec.mimeType || "video/webm" });
  if (!blob.size) throw new Error("Couldn't edit this clip.");
  return fileForRecording(blob);
}

function waitMeta(video: HTMLVideoElement) {
  if (video.readyState >= 1) return Promise.resolve();
  return new Promise<void>((resolve) => {
    video.onloadedmetadata = () => resolve();
  });
}

function waitSeek(video: HTMLVideoElement) {
  return new Promise<void>((resolve) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    window.setTimeout(done, 200);
  });
}
