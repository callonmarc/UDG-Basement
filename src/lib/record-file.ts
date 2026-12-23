export function fileForRecording(blob: Blob): File {
  const mp4 = blob.type.includes("mp4");
  return new File([blob], mp4 ? "take.mp4" : "take.webm", {
    type: blob.type || (mp4 ? "video/mp4" : "video/webm"),
  });
}
