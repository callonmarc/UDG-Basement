import { fileForRecording as fileFromBlob } from "./record-file";
import type { Look } from "./looks";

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

export function drawCover(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  opts: {
    mirror: boolean;
    zoom: number;
    look: Look;
    intensity: number;
    text?: string;
    textPos?: "top" | "mid" | "bottom";
    textColor?: string;
  },
) {
  const { width, height } = ctx.canvas;
  const vw = video.videoWidth || width;
  const vh = video.videoHeight || height;
  const zoom = Math.max(1, opts.zoom);
  const scale = Math.max(width / vw, height / vh) * zoom;
  const dw = vw * scale;
  const dh = vh * scale;
  const dx = (width - dw) / 2;
  const dy = (height - dh) / 2;
  ctx.save();
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  if (opts.mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  const filter = opts.look.id === "none" || opts.intensity <= 0 ? "none" : opts.look.filter;
  ctx.filter = filter;
  ctx.drawImage(video, dx, dy, dw, dh);
  ctx.filter = "none";
  const vig = opts.look.vignette * opts.intensity;
  if (vig > 0) {
    const g = ctx.createRadialGradient(width / 2, height / 2, height * 0.25, width / 2, height / 2, height * 0.72);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${vig})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
  if (opts.text?.trim()) {
    const y = opts.textPos === "top" ? height * 0.16 : opts.textPos === "bottom" ? height * 0.82 : height * 0.5;
    ctx.save();
    ctx.font = `700 ${Math.round(width * 0.07)}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(0,0,0,.65)";
    ctx.fillStyle = opts.textColor || "#fff";
    ctx.strokeText(opts.text.trim(), width / 2, y, width * 0.86);
    ctx.fillText(opts.text.trim(), width / 2, y, width * 0.86);
    ctx.restore();
  }
}

export function startCanvasPump(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  read: () => {
    mirror: boolean;
    zoom: number;
    look: Look;
    intensity: number;
    text?: string;
    textPos?: "top" | "mid" | "bottom";
    textColor?: string;
  },
): () => void {
  const ctx = canvas.getContext("2d");
  let raf = 0;
  const tick = () => {
    if (ctx && video.readyState >= 2) drawCover(ctx, video, read());
    raf = window.requestAnimationFrame(tick);
  };
  raf = window.requestAnimationFrame(tick);
  return () => window.cancelAnimationFrame(raf);
}

export async function bakeClip(input: {
  takes: { url: string; start: number; length: number; speed: number }[];
  look: Look;
  intensity: number;
  text: string;
  textPos: "top" | "mid" | "bottom";
  textColor: string;
}): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't edit this clip.");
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

  const draw = () => {
    drawCover(ctx, video, {
      mirror: false,
      zoom: 1,
      look: input.look,
      intensity: input.intensity,
      text: input.text,
      textPos: input.textPos,
      textColor: input.textColor,
    });
  };

  for (const take of input.takes) {
    video.src = take.url;
    video.playbackRate = take.speed || 1;
    await video.play().catch(() => undefined);
    await waitMeta(video);
    video.currentTime = take.start;
    await video.play().catch(() => undefined);
    const end = take.start + Math.max(0.2, take.length);
    await new Promise<void>((resolve) => {
      const step = () => {
        draw();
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
