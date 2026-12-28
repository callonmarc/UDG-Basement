import { FxStage } from "./fx";
import { lookById, type LookId } from "./looks";

const SIZE = { width: 96, height: 96 };

/** One small drawing surface for every swatch. Phones only allow a few of these at once. */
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

/** Gets the filters built in the background, so opening the tray doesn't stop everything. */
export function warmTiles() {
  return surface().fx.prepare([["look"]]);
}

/** A frame of the video, or a picture, to try filters on. Without one, or in the dark, a drawn scene stands in. */
export function grabStill(source: HTMLVideoElement | HTMLImageElement | null, mirror = false): HTMLCanvasElement {
  const still = document.createElement("canvas");
  still.width = SIZE.width;
  still.height = SIZE.height;
  const ctx = still.getContext("2d", { willReadFrequently: true });
  if (!ctx) return still;
  const film = source instanceof HTMLVideoElement;
  const wide = film ? (source.readyState >= 2 ? source.videoWidth : 0) : (source?.naturalWidth ?? 0);
  const tall = film ? source.videoHeight : (source?.naturalHeight ?? 0);
  if (source && wide) {
    const scale = Math.max(still.width / wide, still.height / tall);
    const w = wide * scale;
    const h = tall * scale;
    ctx.save();
    if (mirror) {
      ctx.translate(still.width, 0);
      ctx.scale(-1, 1);
    }
    // Faces sit above the middle of an upright video.
    ctx.drawImage(source, (still.width - w) / 2, (still.height - h) * 0.35, w, h);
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

export function paintTile(tile: HTMLCanvasElement, still: HTMLCanvasElement) {
  const { canvas, fx } = surface();
  fx.draw(still, { mirror: false, zoom: 1, instant: true, intensity: 1, look: lookById((tile.dataset.look ?? "none") as LookId), time: 1 });
  tile.width = SIZE.width;
  tile.height = SIZE.height;
  tile.getContext("2d")?.drawImage(canvas, 0, 0);
}
