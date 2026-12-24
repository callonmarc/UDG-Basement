/**
 * Puts a video on the phone. Phones only do that through the share menu, and only right after a tap,
 * so "tap" means it was too long ago and the person has to tap once more.
 */
export async function saveVideo(video: Blob): Promise<"saved" | "closed" | "tap"> {
  const type = video.type.split(";")[0] || "video/mp4";
  const name = `udg-${new Date().toISOString().slice(0, 10)}.${type.includes("webm") ? "webm" : "mp4"}`;
  const file = new File([video], name, { type });
  if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "saved";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "closed";
      if (error instanceof DOMException && error.name === "NotAllowedError") return "tap";
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "saved";
}
