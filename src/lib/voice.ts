import { closePlayer } from "./player";
import { wav } from "./preview";

const RATE = 24000;
const BARS = 40;
export const VOICE_MOST = 120;

/** Stops everything that's making sound, so it doesn't end up in the recording. */
export function hushAll(except?: HTMLMediaElement) {
  closePlayer();
  for (const media of document.querySelectorAll<HTMLMediaElement>("audio, video")) {
    if (media !== except && !media.paused) media.pause();
  }
}

export type VoiceTake = {
  /** 0 to 1, how loud it is right now. */
  level: () => number;
  stop: () => Promise<Blob>;
  cancel: () => void;
};

export async function startVoice(): Promise<VoiceTake> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    throw new Error("This browser can't record.");
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    throw new Error("Can't reach the mic. Allow it for UDG in your settings.");
  }
  const recorder = new MediaRecorder(stream);
  const parts: Blob[] = [];
  recorder.ondataavailable = (event) => event.data.size && parts.push(event.data);
  const context = new AudioContext();
  const meter = context.createAnalyser();
  meter.fftSize = 512;
  context.createMediaStreamSource(stream).connect(meter);
  void context.resume().catch(() => undefined);
  const wave = new Uint8Array(meter.fftSize);
  const close = () => {
    stream.getTracks().forEach((track) => track.stop());
    void context.close().catch(() => undefined);
  };
  recorder.start(500);
  return {
    level: () => {
      meter.getByteTimeDomainData(wave);
      return Math.min(1, wave.reduce((most, value) => Math.max(most, Math.abs(value - 128)), 0) / 90);
    },
    stop: () =>
      new Promise((resolve) => {
        const done = () => {
          close();
          resolve(new Blob(parts, { type: recorder.mimeType }));
        };
        if (recorder.state === "inactive") return done();
        recorder.onstop = done;
        recorder.stop();
      }),
    cancel: () => {
      if (recorder.state !== "inactive") recorder.stop();
      close();
    },
  };
}

/** Every phone records a different kind of file, and not every phone plays the others'. All of them play this one. */
export async function finishVoice(take: Blob): Promise<{ file: File; seconds: number; peaks: string }> {
  let sound: AudioBuffer;
  try {
    const raw = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await take.arrayBuffer());
    const context = new OfflineAudioContext(1, Math.max(1, Math.min(raw.length, RATE * (VOICE_MOST + 1))), RATE);
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = raw;
    const loudest = raw.getChannelData(0).reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    // Quiet voices come up a bit.
    gain.gain.value = Math.min(4, 0.9 / Math.max(0.05, loudest));
    source.connect(gain).connect(context.destination);
    source.start();
    sound = await context.startRendering();
  } catch {
    throw new Error("Didn't catch that. Try again.");
  }
  if (sound.duration < 0.4) throw new Error("Too short. Talk, then tap send.");
  const data = sound.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / BARS));
  let peaks = "";
  for (let bar = 0; bar < BARS; bar += 1) {
    let most = 0;
    for (let i = bar * step; i < Math.min(data.length, (bar + 1) * step); i += 8) most = Math.max(most, Math.abs(data[i]));
    peaks += Math.min(9, Math.round(most * 10));
  }
  return { file: new File([wav(sound)], "voice.wav", { type: "audio/wav" }), seconds: Math.max(1, Math.round(sound.duration)), peaks };
}

const PICTURE_MOST = 1600;

/** Phone photos are huge. This keeps them sharp enough to open full screen. */
export async function shrinkPicture(file: File): Promise<File> {
  if (file.type === "image/gif") return file;
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const shrink = Math.min(1, PICTURE_MOST / Math.max(image.naturalWidth, image.naturalHeight));
    if (shrink === 1 && file.size < 1_500_000) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * shrink));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * shrink));
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const small = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    return small ? new File([small], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch {
    throw new Error("Can't open that picture. Try a jpg or png.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
