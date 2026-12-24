/** A tape stop on the finished clip: the picture and sound wind down together, hold, then snap back on time. */
export type TapeSpan = { from: number; to: number; /** Seconds it takes to grind to a halt. */ slow: number };

/** The winding down is played from kept frames, so it can't go on forever. */
const LONGEST = 2.4;
const MOST_FRAMES = 40;

export function tapeStop(from: number, to: number, amount: number): TapeSpan {
  return { from, to, slow: Math.max(0.15, Math.min(LONGEST, (to - from) * (1.05 - amount * 0.6))) };
}

export function tapeOn(spans: TapeSpan[] | undefined, time: number) {
  return spans?.find((span) => time >= span.from - 0.001 && time < span.to);
}

/** How far it has wound down, from 0 to 1. */
export function tapeDrag(span: TapeSpan, time: number) {
  return Math.min(1, Math.max(0, (time - span.from) / span.slow));
}

/** The moment of the clip you see (and hear) while it slows down. */
export function tapeTime(span: TapeSpan, time: number) {
  const drag = tapeDrag(span, time);
  return span.from + span.slow * (drag - (drag * drag) / 2);
}

type Frame = { at: number; src: string; mirror: boolean; zoom: number; canvas: HTMLCanvasElement };
export type HeldFrame = { picture: HTMLCanvasElement; mirror: boolean; zoom: number; drag: number };

/**
 * Keeps the last moment of video, so the picture can slow down while the clip and the song run on.
 * Changing the speed of the video itself is what made this effect stutter.
 */
export class TapeDeck {
  private frames: Frame[] = [];
  private spare: HTMLCanvasElement[] = [];
  private blend: HTMLCanvasElement | null = null;
  private span: TapeSpan | null = null;
  private seen = 0;
  private last: HeldFrame | null = null;

  clear() {
    this.spare.push(...this.frames.map((frame) => frame.canvas));
    this.frames = [];
    this.last = null;
    this.span = null;
  }

  hold(
    video: HTMLVideoElement,
    now: { spans?: TapeSpan[]; at: number; mirror: boolean; zoom: number; steady: boolean },
    target: { width: number; height: number },
  ): HeldFrame | null {
    const span = tapeOn(now.spans, now.at);
    if (!span) {
      if (this.span) this.clear();
      return null;
    }
    if (video.seeking && this.last) return this.last;
    const jumped = now.at < this.seen - 0.05 || (!now.steady && now.at > this.seen + 0.8);
    if (!this.span || this.span.from !== span.from || jumped) this.clear();
    this.span = span;
    this.seen = now.at;
    const newest = this.frames.at(-1);
    const useful = !newest || (now.at - newest.at > 1 / 32 && newest.at <= span.from + span.slow / 2);
    if (useful && this.frames.length < MOST_FRAMES) this.keep(video, now, target);
    const want = tapeTime(span, now.at);
    let index = this.frames.length - 1;
    while (index > 0 && this.frames[index].at > want) index -= 1;
    const frame = this.frames[index];
    if (!frame) return null;
    const next = this.frames[index + 1];
    const between = next && next.src === frame.src ? Math.min(1, Math.max(0, (want - frame.at) / (next.at - frame.at))) : 0;
    this.last = {
      picture: between > 0.04 ? this.mix(frame.canvas, next.canvas, between) : frame.canvas,
      mirror: frame.mirror,
      zoom: frame.zoom,
      drag: tapeDrag(span, now.at),
    };
    return this.last;
  }

  private keep(video: HTMLVideoElement, now: { at: number; mirror: boolean; zoom: number }, target: { width: number; height: number }) {
    const { videoWidth, videoHeight } = video;
    if (!videoWidth || !videoHeight) return;
    // A little smaller than the clip. It's moving or still, never sharp and moving at once.
    const scale = Math.min(1, 0.75 * Math.max(target.width / videoWidth, target.height / videoHeight));
    const canvas = this.spare.pop() ?? document.createElement("canvas");
    size(canvas, Math.round(videoWidth * scale), Math.round(videoHeight * scale));
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    this.frames.push({ at: now.at, src: video.src, mirror: now.mirror, zoom: now.zoom, canvas });
  }

  /** Slow motion has fewer frames than the screen, so the ones in between are blended. */
  private mix(one: HTMLCanvasElement, two: HTMLCanvasElement, amount: number) {
    const blend = (this.blend ??= document.createElement("canvas"));
    size(blend, one.width, one.height);
    const ctx = blend.getContext("2d");
    if (!ctx) return one;
    ctx.globalAlpha = 1;
    ctx.drawImage(one, 0, 0);
    ctx.globalAlpha = amount;
    ctx.drawImage(two, 0, 0, one.width, one.height);
    return blend;
  }
}

function size(canvas: HTMLCanvasElement, width: number, height: number) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

/** Slows whatever plays through it to a stop. The clock of the clip starts at `zero` on the audio clock. */
export function tapeBus(ctx: BaseAudioContext, out: AudioNode) {
  const delay = ctx.createDelay(LONGEST);
  const gain = ctx.createGain();
  delay.delayTime.value = 0;
  delay.connect(gain);
  gain.connect(out);
  return {
    input: delay as AudioNode,
    stop(span: TapeSpan, zero: number) {
      const start = Math.max(ctx.currentTime, zero + span.from);
      const slow = Math.min(span.slow, span.to - span.from);
      if (zero + span.from + slow <= start) return;
      // Falling behind more and more is the same as playing slower and slower.
      const from = start - zero;
      const steps = 128;
      const left = span.from + slow - from;
      const curve = new Float32Array(steps + 1);
      for (let i = 0; i <= steps; i += 1) {
        const time = from + (left * i) / steps;
        curve[i] = time - tapeTime(span, time);
      }
      delay.delayTime.setValueCurveAtTime(curve, start, left);
      gain.gain.setValueAtTime(1, start + left * 0.8);
      gain.gain.linearRampToValueAtTime(0, start + left * 0.98);
      const back = zero + span.to;
      delay.delayTime.setValueAtTime(0, Math.max(back, start + left + 0.01));
      gain.gain.setValueAtTime(0, Math.max(back, start + left));
      gain.gain.linearRampToValueAtTime(1, Math.max(back, start + left) + 0.02);
    },
  };
}
