export function recorderMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const types = ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export function fileForRecording(blob: Blob): File {
  const mp4 = blob.type.includes("mp4");
  return new File([blob], mp4 ? "take.mp4" : "take.webm", {
    type: blob.type || (mp4 ? "video/mp4" : "video/webm"),
  });
}

export async function cameraStream(facing: "user" | "environment"): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
    video: {
      facingMode: { ideal: facing },
      width: { ideal: 720 },
      height: { ideal: 1280 },
      aspectRatio: { ideal: 9 / 16 },
    },
  });
}

export async function mixSong(cam: MediaStream, song: HTMLAudioElement | null): Promise<{ stream: MediaStream; close: () => void }> {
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
