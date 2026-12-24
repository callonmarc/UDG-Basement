export type TransitionKey =
  | "cut"
  | "fade"
  | "flash"
  | "wipe"
  | "slide"
  | "zoom"
  | "blur"
  | "whip"
  | "spin"
  | "iris"
  | "split"
  | "dip"
  | "white"
  | "punch";

export type TransitionDir = "left" | "right" | "up" | "down";

export const TRANSITION_SEC = 0.45;
export const TRANSITION_MIN = 0.2;
export const TRANSITION_MAX = 1.2;

export const TRANSITIONS: { id: TransitionKey; label: string }[] = [
  { id: "cut", label: "cut" },
  { id: "fade", label: "fade" },
  { id: "flash", label: "flash" },
  { id: "wipe", label: "wipe" },
  { id: "slide", label: "slide" },
  { id: "zoom", label: "zoom" },
  { id: "blur", label: "blur" },
  { id: "whip", label: "whip" },
  { id: "spin", label: "spin" },
  { id: "iris", label: "iris" },
  { id: "split", label: "split" },
  { id: "dip", label: "dip black" },
  { id: "white", label: "dip white" },
  { id: "punch", label: "match zoom" },
];

export const TRANSITION_DIRS: { id: TransitionDir; label: string }[] = [
  { id: "left", label: "left" },
  { id: "right", label: "right" },
  { id: "up", label: "up" },
  { id: "down", label: "down" },
];

export function directedCut(style: TransitionKey) {
  return style === "wipe" || style === "slide" || style === "whip" || style === "split";
}

export function joinStyle(outStyle: TransitionKey, inStyle: TransitionKey): TransitionKey {
  if (outStyle !== "cut") return outStyle;
  return inStyle;
}

export function cutLength(requested: number | undefined, span: number) {
  const want = Math.min(TRANSITION_MAX, Math.max(TRANSITION_MIN, requested ?? TRANSITION_SEC));
  return Math.min(want, Math.max(0.12, span * 0.5));
}

function shift(dir: TransitionDir, amount: number, width: number, height: number) {
  if (dir === "left") return { x: -amount * width, y: 0 };
  if (dir === "right") return { x: amount * width, y: 0 };
  if (dir === "up") return { x: 0, y: -amount * height };
  return { x: 0, y: amount * height };
}

function drawCover(ctx: CanvasRenderingContext2D, image: CanvasImageSource, width: number, height: number) {
  ctx.drawImage(image, 0, 0, width, height);
}

export function paintTransition(
  ctx: CanvasRenderingContext2D,
  from: CanvasImageSource,
  to: CanvasImageSource | null,
  style: TransitionKey,
  progress: number,
  width: number,
  height: number,
  dir: TransitionDir = "left",
) {
  const p = Math.min(1, Math.max(0, progress));
  ctx.save();
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  if (!to || style === "cut" || p <= 0) {
    drawCover(ctx, from, width, height);
    ctx.restore();
    return;
  }
  if (style === "fade") {
    drawCover(ctx, from, width, height);
    ctx.globalAlpha = p;
    drawCover(ctx, to, width, height);
    ctx.restore();
    return;
  }
  if (style === "flash" || style === "dip" || style === "white") {
    const wash = style === "dip" ? "0,0,0" : "255,255,255";
    if (p < 0.5) {
      drawCover(ctx, from, width, height);
      ctx.fillStyle = `rgba(${wash},${p * 2})`;
      ctx.fillRect(0, 0, width, height);
    } else {
      drawCover(ctx, to, width, height);
      ctx.fillStyle = `rgba(${wash},${(1 - p) * 2})`;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
    return;
  }
  if (style === "wipe") {
    drawCover(ctx, from, width, height);
    ctx.beginPath();
    if (dir === "left") ctx.rect(0, 0, width * p, height);
    else if (dir === "right") ctx.rect(width * (1 - p), 0, width * p, height);
    else if (dir === "up") ctx.rect(0, 0, width, height * p);
    else ctx.rect(0, height * (1 - p), width, height * p);
    ctx.clip();
    drawCover(ctx, to, width, height);
    ctx.restore();
    return;
  }
  if (style === "slide" || style === "whip") {
    const out = shift(dir, p, width, height);
    const incoming = shift(dir, p - 1, width, height);
    if (style === "whip") ctx.filter = `blur(${Math.round(Math.sin(p * Math.PI) * 18)}px)`;
    ctx.drawImage(from, out.x, out.y, width, height);
    ctx.drawImage(to, incoming.x, incoming.y, width, height);
    ctx.restore();
    return;
  }
  if (style === "zoom" || style === "punch") {
    const push = style === "punch" ? 0.55 : 0.28;
    const land = style === "punch" ? 1.48 : 1.22;
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.translate(width / 2, height / 2);
    ctx.scale(1 + p * push, 1 + p * push);
    ctx.drawImage(from, -width / 2, -height / 2, width, height);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = p;
    ctx.translate(width / 2, height / 2);
    ctx.scale(land - p * (land - 1), land - p * (land - 1));
    ctx.drawImage(to, -width / 2, -height / 2, width, height);
    ctx.restore();
    ctx.restore();
    return;
  }
  if (style === "spin") {
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.translate(width / 2, height / 2);
    ctx.rotate(p * 0.9);
    ctx.scale(1 - p * 0.18, 1 - p * 0.18);
    ctx.drawImage(from, -width / 2, -height / 2, width, height);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = p;
    ctx.translate(width / 2, height / 2);
    ctx.rotate((p - 1) * 0.9);
    ctx.scale(0.82 + p * 0.18, 0.82 + p * 0.18);
    ctx.drawImage(to, -width / 2, -height / 2, width, height);
    ctx.restore();
    ctx.restore();
    return;
  }
  if (style === "iris") {
    drawCover(ctx, from, width, height);
    const radius = Math.hypot(width, height) * 0.52 * p;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, Math.max(1, radius), 0, Math.PI * 2);
    ctx.clip();
    drawCover(ctx, to, width, height);
    ctx.restore();
    return;
  }
  if (style === "split") {
    drawCover(ctx, to, width, height);
    const gap = p;
    if (dir === "up" || dir === "down") {
      const travel = (dir === "up" ? -1 : 1) * gap * height * 0.5;
      ctx.drawImage(from, 0, 0, width, height / 2, 0, travel, width, height / 2);
      ctx.drawImage(from, 0, height / 2, width, height / 2, 0, height / 2 - travel, width, height / 2);
    } else {
      const travel = (dir === "left" ? -1 : 1) * gap * width * 0.5;
      ctx.drawImage(from, 0, 0, width / 2, height, travel, 0, width / 2, height);
      ctx.drawImage(from, width / 2, 0, width / 2, height, width / 2 - travel, 0, width / 2, height);
    }
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.filter = `blur(${Math.round((1 - Math.abs(p - 0.5) * 2) * 16)}px)`;
  ctx.globalAlpha = 1 - p;
  drawCover(ctx, from, width, height);
  ctx.globalAlpha = p;
  drawCover(ctx, to, width, height);
  ctx.restore();
  ctx.restore();
}
