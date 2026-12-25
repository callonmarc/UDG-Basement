"use client";

import { uploadMedia } from "./client-upload";

const RATE = 32000;
const FADE = 0.03;

export function wav(audio: AudioBuffer): Blob {
  const channels = audio.numberOfChannels;
  const bytes = audio.length * channels * 2;
  const view = new DataView(new ArrayBuffer(44 + bytes));
  const text = (at: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(at + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, audio.sampleRate, true);
  view.setUint32(28, audio.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, bytes, true);
  const data = Array.from({ length: channels }, (_, i) => audio.getChannelData(i));
  let at = 44;
  for (let i = 0; i < audio.length; i += 1) {
    for (const channel of data) {
      view.setInt16(at, Math.max(-1, Math.min(1, channel[i])) * 0x7fff, true);
      at += 2;
    }
  }
  return new Blob([view], { type: "audio/wav" });
}

/** Cuts the window out of the song, so the page never has to hand out the full file. */
export async function uploadPreview(song: Blob, start: number, seconds: number): Promise<string> {
  let cut: AudioBuffer;
  try {
    const full = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await song.arrayBuffer());
    const length = Math.min(seconds, full.duration);
    const from = Math.min(Math.max(0, start), full.duration - length);
    const context = new OfflineAudioContext(2, Math.max(1, Math.ceil(length * RATE)), RATE);
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = full;
    gain.gain.setValueAtTime(0, 0);
    gain.gain.linearRampToValueAtTime(1, FADE);
    gain.gain.setValueAtTime(1, Math.max(FADE, length - FADE));
    gain.gain.linearRampToValueAtTime(0, length);
    source.connect(gain).connect(context.destination);
    source.start(0, from, length);
    cut = await context.startRendering();
  } catch {
    throw new Error("Couldn't cut a preview from that file. Try an mp3 or wav.");
  }
  return uploadMedia(new File([wav(cut)], "preview.wav", { type: "audio/wav" }), "audio");
}

/** Where the loudest part starts, so nobody's preview is a quiet intro. Read at low quality to go easy on phones. */
export async function loudSpot(song: Blob, seconds: number): Promise<number> {
  const audio = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await song.arrayBuffer());
  const data = audio.getChannelData(0);
  const most = Math.floor(audio.duration - seconds);
  if (most <= 0) return 0;
  const power = Array.from({ length: Math.floor(audio.duration) }, (_, second) => {
    let sum = 0;
    for (let i = second * audio.sampleRate; i < (second + 1) * audio.sampleRate; i += 2) sum += data[i] * data[i];
    return sum;
  });
  const windows = Array.from({ length: most + 1 }, (_, at) => power.slice(at, at + seconds).reduce((sum, value) => sum + value, 0));
  const top = Math.max(...windows);
  // The first time it gets that loud, not the last.
  return Math.max(0, windows.findIndex((value) => value >= top * 0.94));
}
