export type TransitionKey = "cut" | "fade" | "flash" | "wipe" | "slide" | "zoom" | "blur";

export const TRANSITION_SEC = 0.45;

export const TRANSITIONS: { id: TransitionKey; label: string }[] = [
  { id: "cut", label: "cut" },
  { id: "fade", label: "fade" },
  { id: "flash", label: "flash" },
  { id: "wipe", label: "wipe" },
  { id: "slide", label: "slide" },
  { id: "zoom", label: "zoom" },
  { id: "blur", label: "blur" },
];

export function joinStyle(outStyle: TransitionKey, inStyle: TransitionKey): TransitionKey {
  if (outStyle !== "cut") return outStyle;
  return inStyle;
}

export function paintTransition(
  ctx: CanvasRenderingContext2D,
  from: CanvasImageSource,
  to: CanvasImageSource | null,
  style: TransitionKey,
  progress: number,
  width: number,
  height: number,
) {
  const p = Math.min(1, Math.max(0, progress));
  ctx.save();
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  if (!to || style === "cut" || p <= 0) {
    ctx.drawImage(from, 0, 0, width, height);
    ctx.restore();
    return;
  }
  if (style === "fade") {
    ctx.drawImage(from, 0, 0, width, height);
    ctx.globalAlpha = p;
    ctx.drawImage(to, 0, 0, width, height);
    ctx.restore();
    return;
  }
  if (style === "flash") {
    if (p < 0.5) {
      ctx.drawImage(from, 0, 0, width, height);
      ctx.fillStyle = `rgba(255,255,255,${p * 2})`;
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.drawImage(to, 0, 0, width, height);
      ctx.fillStyle = `rgba(255,255,255,${(1 - p) * 2})`;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
    return;
  }
  if (style === "wipe") {
    ctx.drawImage(from, 0, 0, width, height);
    ctx.beginPath();
    ctx.rect(0, 0, width * p, height);
    ctx.clip();
    ctx.drawImage(to, 0, 0, width, height);
    ctx.restore();
    return;
  }
  if (style === "slide") {
    ctx.drawImage(from, -width * p, 0, width, height);
    ctx.drawImage(to, width * (1 - p), 0, width, height);
    ctx.restore();
    return;
  }
  if (style === "zoom") {
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.translate(width / 2, height / 2);
    ctx.scale(1 + p * 0.28, 1 + p * 0.28);
    ctx.drawImage(from, -width / 2, -height / 2, width, height);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = p;
    ctx.translate(width / 2, height / 2);
    ctx.scale(1.22 - p * 0.22, 1.22 - p * 0.22);
    ctx.drawImage(to, -width / 2, -height / 2, width, height);
    ctx.restore();
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.filter = `blur(${Math.round((1 - Math.abs(p - 0.5) * 2) * 16)}px)`;
  ctx.globalAlpha = 1 - p;
  ctx.drawImage(from, 0, 0, width, height);
  ctx.globalAlpha = p;
  ctx.drawImage(to, 0, 0, width, height);
  ctx.restore();
  ctx.restore();
}
