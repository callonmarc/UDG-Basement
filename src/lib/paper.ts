import { buzz } from "./native";
import { calm } from "./motion";

/** Comes down like a rubber stamp and stays a little crooked, never the same way twice. */
export function stamp(node: HTMLElement | null) {
  if (!node || calm()) return;
  const tilt = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 3.5);
  node.style.rotate = `${tilt}deg`;
  node.animate(
    [
      { scale: 1.75, rotate: `${tilt * 2.6}deg`, opacity: 0.2 },
      { scale: 0.9, rotate: `${tilt}deg`, opacity: 1, offset: 0.55 },
      { scale: 1.05, rotate: `${tilt}deg`, offset: 0.78 },
      { scale: 1, rotate: `${tilt}deg` },
    ],
    { duration: 240, easing: "cubic-bezier(.5,0,.9,.6)" },
  );
}

export function unstamp(node: HTMLElement | null) {
  if (node) node.style.rotate = "";
}

/** A big stamp over the page for a moment. It belongs to the body, so it survives going to another page. */
export function stampWord(word: string) {
  buzz("done");
  if (calm()) return;
  const node = document.createElement("div");
  node.className = "stamp-word";
  node.dataset.plain = "";
  node.setAttribute("aria-hidden", "true");
  node.textContent = word;
  document.body.append(node);
  const tilt = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 8);
  const at = `translate(-50%, -50%) rotate(${tilt}deg)`;
  const run = node.animate(
    [
      { transform: `${at} scale(2.6)`, opacity: 0 },
      { transform: `${at} scale(.93)`, opacity: 1, offset: 0.16 },
      { transform: `${at} scale(1)`, opacity: 1, offset: 0.24 },
      { transform: `${at} scale(1)`, opacity: 1, offset: 0.72 },
      { transform: `${at} scale(1)`, opacity: 0 },
    ],
    { duration: 950, fill: "both" },
  );
  run.onfinish = () => node.remove();
}

/** A picture of the element to tear up: video turned into its last frame, nothing in it that plays or loads. */
function copyOf(node: HTMLElement) {
  const copy = node.cloneNode(true) as HTMLElement;
  const real = node.querySelectorAll("video");
  copy.querySelectorAll("video").forEach((video, i) => {
    const still = document.createElement("canvas");
    const from = real[i];
    still.width = from.videoWidth || 9;
    still.height = from.videoHeight || 16;
    still.className = video.className;
    still.style.cssText = `${video.style.cssText};width:${from.clientWidth}px;height:${from.clientHeight}px;object-fit:${getComputedStyle(from).objectFit}`;
    try {
      still.getContext("2d")?.drawImage(from, 0, 0);
    } catch {
      /* not loaded yet, so it's just black */
    }
    video.replaceWith(still);
  });
  copy.querySelectorAll("audio, iframe").forEach((item) => item.remove());
  copy.removeAttribute("id");
  copy.querySelectorAll("[id]").forEach((item) => item.removeAttribute("id"));
  return copy;
}

/** A torn edge from top to bottom around `middle`, as "x y" points in percent. */
function tear(middle: number) {
  let x = middle - 5 + Math.random() * 10;
  return Array.from({ length: 15 }, (_, i) => {
    x = Math.min(middle + 13, Math.max(middle - 13, x + (Math.random() - 0.5) * 7));
    return `${x.toFixed(1)}% ${((i / 14) * 100).toFixed(1)}%`;
  });
}

/**
 * Tears an element in half and drops it off the page. The spot it leaves closes up. Call the returned function to
 * put it back if it couldn't be deleted. `through` is what the tear should go through, if that's only part of it.
 */
export function rip(node: HTMLElement | null, close = true, through: Element | null = node): () => void {
  if (!node || calm() || !node.parentElement) return () => undefined;
  const box = node.getBoundingClientRect();
  const part = (through ?? node).getBoundingClientRect();
  const edge = tear(((part.left + part.width / 2 - box.left) / box.width) * 100);
  const halves = [`polygon(-10% 0%, ${edge.join(", ")}, -10% 100%)`, `polygon(110% 0%, ${edge.join(", ")}, 110% 100%)`];
  const sheet = document.createElement("div");
  sheet.className = "rip";
  sheet.dataset.plain = "";
  sheet.inert = true;
  sheet.setAttribute("aria-hidden", "true");
  sheet.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
  halves.forEach((shape, side) => {
    const half = document.createElement("div");
    half.style.clipPath = shape;
    const copy = copyOf(node);
    copy.style.margin = "0";
    copy.style.width = "100%";
    copy.style.height = "100%";
    half.append(copy);
    sheet.append(half);
    const way = side ? 1 : -1;
    const fall = window.innerHeight * 0.55;
    const run = half.animate(
      [
        { transform: "none", opacity: 1 },
        { transform: `translate(${way * 12}px, 0) rotate(${way * 2.5}deg)`, opacity: 1, offset: 0.3, easing: "cubic-bezier(.5,0,.9,.5)" },
        { transform: `translate(${way * 46}px, ${fall}px) rotate(${way * (11 + Math.random() * 9)}deg)`, opacity: 0 },
      ],
      { duration: 460, fill: "forwards" },
    );
    if (side) run.onfinish = () => sheet.remove();
  });
  // Next to the real one, so the same styles reach it.
  node.parentElement.append(sheet);
  const landed = sheet.getBoundingClientRect();
  sheet.style.left = `${box.left * 2 - landed.left}px`;
  sheet.style.top = `${box.top * 2 - landed.top}px`;

  const before = node.style.cssText;
  node.style.visibility = "hidden";
  const shut = close
    ? node.animate(
        [
          { height: `${box.height}px`, overflow: "hidden" },
          { height: "0px", minHeight: "0px", paddingBlock: "0px", marginBlock: "0px", borderWidth: "0px", overflow: "hidden" },
        ],
        { duration: 240, delay: 120, easing: "ease", fill: "both" },
      )
    : null;
  return () => {
    shut?.cancel();
    sheet.remove();
    node.style.cssText = before;
  };
}
