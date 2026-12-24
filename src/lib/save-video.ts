export function videoFile(video: Blob) {
  const type = video.type.split(";")[0] || "video/mp4";
  const name = `udg-${new Date().toISOString().slice(0, 10)}.${type.includes("webm") ? "webm" : "mp4"}`;
  return new File([video], name, { type });
}

/** Phones put videos in the camera roll through their share menu. Computers just download them. */
export function canShareVideo(file: File) {
  try {
    return window.matchMedia("(pointer: coarse)").matches && Boolean(navigator.canShare?.({ files: [file] }));
  } catch {
    return false;
  }
}
