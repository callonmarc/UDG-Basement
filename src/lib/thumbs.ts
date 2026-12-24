import { FxStage, NO_EDIT_FX, type EditFxKey } from "./fx";
import { lookById, type LookId } from "./looks";
import { paintTransition, type TransitionKey } from "./transitions";

const SIZE = { width: 148, height: 128 };

/** One small drawing surface for every tile. Phones only allow a few of these at once. */
let stage: { canvas: HTMLCanvasElement; fx: FxStage } | null = null;

function surface() {
  if (!stage) {
    const canvas = document.createElement("canvas");
    canvas.width = SIZE.width;
    canvas.height = SIZE.height;
    stage = { canvas, fx: new FxStage(canvas) };
  }
  return stage;
}

/** How strong each effect is on its tile, and a moment where it shows well. */
const POSE: Partial<Record<EditFxKey, { amount?: number; time?: number }>> = {
  glitch: { amount: 1, time: 1.06 },
  vhs: { amount: 1, time: 3.4 },
  grain: { amount: 1.6 },
  rgb: { amount: 1, time: 0.5 },
  leak: { amount: 1, time: 3.2 },
  pixel: { amount: 0.93 },
  echo: { amount: 1.2 },
  fisheye: { amount: 1.5 },
  // These move, so the tile itself does it.
  strobe: { amount: 0 },
  flash: { amount: 0 },
  shake: { amount: 0 },
  pulse: { amount: 0 },
  tape: { amount: 0 },
};

/** A frame of the video to try things on. Without one, or in the dark, a drawn scene stands in. */
export function grabStill(video: HTMLVideoElement | null, mirror = false): HTMLCanvasElement {
  const still = document.createElement("canvas");
  still.width = SIZE.width;
  still.height = SIZE.height;
  const ctx = still.getContext("2d", { willReadFrequently: true });
  if (!ctx) return still;
  if (video && video.readyState >= 2 && video.videoWidth) {
    const scale = Math.max(still.width / video.videoWidth, still.height / video.videoHeight);
    const w = video.videoWidth * scale;
    const h = video.videoHeight * scale;
    ctx.save();
    if (mirror) {
      ctx.translate(still.width, 0);
      ctx.scale(-1, 1);
    }
    // Faces sit above the middle of an upright video.
    ctx.drawImage(video, (still.width - w) / 2, (still.height - h) * 0.35, w, h);
    ctx.restore();
    const { data } = ctx.getImageData(0, 0, still.width, still.height);
    let sum = 0;
    for (let i = 0; i < data.length; i += 64) sum += data[i] + data[i + 1] + data[i + 2];
    if (sum / (data.length / 64) / 3 > 34) return still;
  }
  drawScene(ctx, still.width, still.height);
  return still;
}

/** Someone under stage lights. */
function drawScene(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const sky = ctx.createLinearGradient(0, 0, width, height);
  sky.addColorStop(0, "#5b2bd6");
  sky.addColorStop(0.55, "#ff4d8d");
  sky.addColorStop(1, "#ff9f0a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "rgba(255,255,255,.2)";
  for (const x of [0.12, 0.72]) {
    ctx.beginPath();
    ctx.moveTo(width * x, 0);
    ctx.lineTo(width * (x + 0.05), 0);
    ctx.lineTo(width * (x + 0.28), height);
    ctx.lineTo(width * (x - 0.12), height);
    ctx.fill();
  }
  ctx.fillStyle = "#160a22";
  ctx.beginPath();
  ctx.arc(width * 0.5, height * 0.42, height * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(width * 0.5, height * 1.02, width * 0.27, height * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#64d2ff";
  ctx.fillRect(width * 0.4, height * 0.38, width * 0.2, height * 0.055);
}

function onto(tile: HTMLCanvasElement, picture: CanvasImageSource) {
  if (tile.width !== SIZE.width) tile.width = SIZE.width;
  if (tile.height !== SIZE.height) tile.height = SIZE.height;
  tile.getContext("2d")?.drawImage(picture, 0, 0, SIZE.width, SIZE.height);
}

export function paintTile(tile: HTMLCanvasElement, still: HTMLCanvasElement, other: HTMLCanvasElement | null) {
  const [kind, key] = (tile.dataset.pic ?? "").split(":");
  const { canvas, fx } = surface();
  const base = { mirror: false, zoom: 1, instant: true, intensity: 1, look: lookById("none") };
  if (kind === "look") {
    fx.draw(still, { ...base, look: lookById(key as LookId), time: 1 });
    onto(tile, canvas);
  } else if (kind === "fx" && key in NO_EDIT_FX) {
    const pose = POSE[key as EditFxKey];
    fx.draw(still, { ...base, edit: { ...NO_EDIT_FX, [key]: pose?.amount ?? 1 }, time: pose?.time ?? 1 });
    onto(tile, canvas);
    if (key === "motion") smear(tile, still);
  } else if (kind === "trans") {
    onto(tile, still);
    paintTurn(tile, still, other, HALFWAY[key as TransitionKey] ?? 0.5);
  } else {
    onto(tile, still);
  }
}

/** Halfway through these there's nothing left to see. */
const HALFWAY: Partial<Record<TransitionKey, number>> = { flash: 0.32, dip: 0.28, white: 0.7, slide: 0.42, split: 0.42, iris: 0.6 };

/** One moment of a transition. With one shot, the second side is the same frame in other colors. */
export function paintTurn(tile: HTMLCanvasElement, still: HTMLCanvasElement, other: HTMLCanvasElement | null, progress: number) {
  const style = (tile.dataset.pic ?? "").split(":")[1] as TransitionKey;
  let second = other;
  if (!second) {
    const { canvas, fx } = surface();
    const look = lookById("none");
    fx.draw(still, { mirror: false, zoom: 1, instant: true, intensity: 1, look, edit: { ...NO_EDIT_FX, duo: 1 }, time: 1 });
    second = canvas;
  }
  const ctx = tile.getContext("2d");
  if (!ctx) return;
  if (style !== "cut") paintTransition(ctx, still, second, style, progress, tile.width, tile.height, "left");
  else {
    ctx.drawImage(still, 0, 0);
    ctx.drawImage(second, tile.width / 2, 0, tile.width / 2, tile.height, tile.width / 2, 0, tile.width / 2, tile.height);
    ctx.fillStyle = "#000";
    ctx.fillRect(tile.width / 2 - 2, 0, 4, tile.height);
  }
}

function smear(tile: HTMLCanvasElement, still: HTMLCanvasElement) {
  const ctx = tile.getContext("2d");
  if (!ctx) return;
  for (let i = 1; i <= 7; i += 1) {
    ctx.globalAlpha = 0.42 * (1 - i / 9);
    ctx.drawImage(still, i * 4, 0, tile.width, tile.height);
  }
  ctx.globalAlpha = 1;
}
