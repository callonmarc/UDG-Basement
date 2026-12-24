/** A picture, emoji or word on the clip. x and y are its middle, from 0 to 1 across the picture. */
export type Sticker = {
  id: string;
  /** Which picture it shows. Several stickers can share one. */
  art: string;
  name: string;
  x: number;
  y: number;
  size: number;
  /** Degrees. */
  turn: number;
  shape: StickerShape;
  color: string;
  from: number;
  to: number | null;
};

export type StickerShape = "plain" | "round" | "card";

export const STICKER_MIN = 0.35;
export const STICKER_MAX = 3.2;
export const STICKER_MOST = 12;
export const STICKER_EMOJIS = ["🔥", "💯", "💀", "👑", "⚡️", "💎", "🩸", "🖤", "👁️", "🎤", "🎧", "💿", "🕷️", "⛓️", "💸", "🚨"];
export const STICKER_WORDS = ["out now", "basement", "live", "new", "unreleased", "explicit"] as const;

const EMOJI = "emoji:";
const WORD = "word:";
const OWN_MAX = 640;

const pictures = new Map<string, HTMLCanvasElement>();
/** Shrinking takes a moment, and the sticker shouldn't have to wait for it. */
const files = new Map<string, Promise<Blob>>();

export const emojiArt = (emoji: string) => EMOJI + emoji;
export const wordArt = (word: string) => WORD + word;
/** Someone's own picture, not one that comes with the app. */
export const isOwnArt = (art: string) => !art.startsWith(EMOJI) && !art.startsWith(WORD);

export function stickerPicture(art: string): HTMLCanvasElement | null {
  const made = pictures.get(art);
  if (made || typeof document === "undefined") return made ?? null;
  const fresh = art.startsWith(EMOJI) ? drawEmoji(art.slice(EMOJI.length)) : art.startsWith(WORD) ? drawWord(art.slice(WORD.length)) : null;
  if (fresh) pictures.set(art, fresh);
  return fresh;
}

export function ownArtFile(art: string) {
  return files.get(art);
}

/** Opens a picture from the phone and shrinks it, so it stays quick to move and small to save. */
export async function addOwnArt(file: Blob, art: string = crypto.randomUUID()): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const shrink = Math.min(1, OWN_MAX / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * shrink));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * shrink));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    // Only photos can lose their see-through parts without anyone noticing.
    const photo = /jpe?g/.test(file.type);
    pictures.set(art, canvas);
    files.set(art, new Promise((resolve) => canvas.toBlob((small) => resolve(small ?? file), photo ? "image/jpeg" : "image/png", 0.9)));
    return art;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function stickersAt(stickers: Sticker[], time: number, always?: string) {
  return stickers.filter((item) => item.id === always || (time >= item.from && (item.to === null || time < item.to)));
}

/** Width and height on a picture that is `width` wide. */
function stickerSize(sticker: Sticker, width: number) {
  const art = stickerPicture(sticker.art);
  if (!art) return { w: 0, h: 0 };
  const most = width * 0.36 * sticker.size;
  if (sticker.shape === "round") return { w: most, h: most };
  const scale = most / Math.max(art.width, art.height);
  return { w: art.width * scale, h: art.height * scale };
}

/** The top sticker under a finger. Small ones get a little extra room. */
export function stickerHit(stickers: Sticker[], spot: { x: number; y: number }) {
  return [...stickers].reverse().find((item) => {
    const { w, h } = stickerSize(item, 9);
    const dx = (spot.x - item.x) * 9;
    const dy = (spot.y - item.y) * 16;
    const turn = (-item.turn * Math.PI) / 180;
    const across = Math.abs(dx * Math.cos(turn) - dy * Math.sin(turn));
    const down = Math.abs(dx * Math.sin(turn) + dy * Math.cos(turn));
    return across < Math.max(0.6, w / 2) && down < Math.max(0.6, h / 2);
  });
}

export function paintStickers(ctx: CanvasRenderingContext2D, stickers: Sticker[], width: number, height: number, picked?: string) {
  for (const item of stickers) {
    const art = stickerPicture(item.art);
    if (!art) continue;
    const { w, h } = stickerSize(item, width);
    ctx.save();
    ctx.translate(item.x * width, item.y * height);
    ctx.rotate((item.turn * Math.PI) / 180);
    if (item.shape === "round") {
      const least = Math.min(art.width, art.height);
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, w / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(art, (art.width - least) / 2, (art.height - least) / 2, least, least, -w / 2, -h / 2, w, h);
      ctx.restore();
      ctx.lineWidth = w * 0.04;
      ctx.strokeStyle = "#fff";
      ctx.beginPath();
      ctx.arc(0, 0, w / 2 - w * 0.02, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      if (item.shape === "card") {
        const edge = Math.max(w, h) * 0.05;
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,.55)";
        ctx.shadowBlur = edge * 1.4;
        ctx.fillStyle = "#f6f3ec";
        ctx.fillRect(-w / 2 - edge, -h / 2 - edge, w + edge * 2, h + edge * 3.6);
        ctx.restore();
      }
      ctx.drawImage(art, -w / 2, -h / 2, w, h);
    }
    if (item.id === picked) {
      const room = width * 0.018;
      ctx.setLineDash([width * 0.016, width * 0.012]);
      ctx.lineWidth = Math.max(1.5, width * 0.005);
      ctx.strokeStyle = "#ffd60a";
      ctx.strokeRect(-w / 2 - room, -h / 2 - room, w + room * 2, h + room * 2);
    }
    ctx.restore();
  }
}

function drawEmoji(emoji: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 288;
  canvas.height = 288;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.font = "228px 'Apple Color Emoji', 'Noto Color Emoji', 'Segoe UI Emoji', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  ctx.fillText(emoji, 144, 156);
  return canvas;
}

const WORD_INK: Record<string, [string, string]> = {
  "out now": ["#ffd60a", "#000"],
  basement: ["#fff", "#000"],
  live: ["#ff3b30", "#fff"],
  new: ["#ff4d8d", "#fff"],
  unreleased: ["#bf5af2", "#fff"],
  explicit: ["#111", "#fff"],
};

/** A strip of tape with torn ends and a word stamped on it. */
function drawWord(word: string) {
  const [paper, ink] = WORD_INK[word] ?? ["#fff", "#000"];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const font = "900 92px 'Arial Black', Impact, ui-sans-serif, system-ui, sans-serif";
  const label = word.toUpperCase();
  ctx.font = font;
  const wide = ctx.measureText(label).width;
  canvas.width = Math.ceil(wide + 116);
  canvas.height = 156;
  const { width, height } = canvas;
  ctx.fillStyle = paper;
  ctx.beginPath();
  const teeth = 7;
  const tooth = (step: number) => (step % 2 ? 15 : 4 + ((step * 7) % 5));
  for (let i = 0; i <= teeth; i += 1) ctx.lineTo(tooth(i), 10 + ((height - 20) * i) / teeth);
  for (let i = teeth; i >= 0; i -= 1) ctx.lineTo(width - tooth(i + 1), 10 + ((height - 20) * i) / teeth);
  ctx.closePath();
  ctx.fill();
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = ink;
  ctx.fillText(label, width / 2, height / 2 + 6);
  // Bald spots in the ink, like the stamp in the corner. Always the same ones.
  let seed = 11;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = paper;
  for (let i = 0; i < 70; i += 1) {
    const dot = 1.5 + next() * 4;
    ctx.fillRect(48 + next() * (width - 96), 26 + next() * (height - 52), dot * (1 + next() * 2), dot);
  }
  return canvas;
}
