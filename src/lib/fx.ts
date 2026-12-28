import type { Look } from "./looks";
import { paintStickers, type Sticker } from "./stickers";
import { TapeDeck, type HeldFrame, type TapeSpan } from "./tape";
import { paintTransition, type TransitionDir, type TransitionKey } from "./transitions";

export type EditFxKey =
  | "vhs"
  | "glitch"
  | "grain"
  | "fisheye"
  | "rgb"
  | "motion"
  | "shake"
  | "strobe"
  | "night"
  | "flash"
  | "pulse"
  | "leak"
  | "echo"
  | "fold"
  | "pixel"
  | "duo"
  | "spot"
  | "tape"
  | "triple"
  | "quad"
  | "kaleido"
  | "wavy"
  | "swirl"
  | "tunnel"
  | "bounce"
  | "zoomblur"
  | "prism"
  | "neon"
  | "heat"
  | "negative"
  | "rainbow"
  | "comic"
  | "film"
  | "burn"
  | "cinema"
  | "rave";

export type EditFx = Record<EditFxKey, number>;

export const NO_EDIT_FX: EditFx = {
  vhs: 0,
  glitch: 0,
  grain: 0,
  fisheye: 0,
  rgb: 0,
  motion: 0,
  shake: 0,
  strobe: 0,
  night: 0,
  flash: 0,
  pulse: 0,
  leak: 0,
  echo: 0,
  fold: 0,
  pixel: 0,
  duo: 0,
  spot: 0,
  tape: 0,
  triple: 0,
  quad: 0,
  kaleido: 0,
  wavy: 0,
  swirl: 0,
  tunnel: 0,
  bounce: 0,
  zoomblur: 0,
  prism: 0,
  neon: 0,
  heat: 0,
  negative: 0,
  rainbow: 0,
  comic: 0,
  film: 0,
  burn: 0,
  cinema: 0,
  rave: 0,
};

export function editFxOn(fx: EditFx) {
  return Object.values(fx).some((value) => value > 0);
}

export type FxClip = {
  id: string;
  key: EditFxKey;
  amount: number;
  start: number;
  end: number;
  fade?: number;
};

export const FX_LABEL: Record<EditFxKey, string> = {
  vhs: "vhs",
  glitch: "glitch",
  grain: "grain",
  fisheye: "fisheye",
  rgb: "rgb split",
  motion: "motion blur",
  shake: "shake",
  strobe: "strobe",
  night: "night vision",
  flash: "flash",
  pulse: "zoom pulse",
  leak: "light leak",
  echo: "echo",
  fold: "mirror",
  pixel: "pixelate",
  duo: "duotone",
  spot: "spotlight",
  tape: "tape stop",
  triple: "triple",
  quad: "four up",
  kaleido: "kaleido",
  wavy: "wavy",
  swirl: "swirl",
  tunnel: "tunnel",
  bounce: "bounce",
  zoomblur: "zoom blur",
  prism: "prism",
  neon: "neon",
  heat: "heat",
  negative: "negative",
  rainbow: "rainbow",
  comic: "comic",
  film: "old film",
  burn: "film burn",
  cinema: "cinema",
  rave: "rave",
};

/** How the editor sorts them. */
export const FX_KINDS: { name: string; keys: EditFxKey[] }[] = [
  { name: "retro", keys: ["vhs", "film", "burn", "grain", "tape", "comic", "pixel", "cinema"] },
  { name: "glitch", keys: ["glitch", "rgb", "shake", "wavy", "echo", "motion"] },
  { name: "lens", keys: ["fisheye", "zoomblur", "prism", "kaleido", "swirl", "tunnel", "pulse", "bounce"] },
  { name: "split", keys: ["triple", "quad", "fold"] },
  { name: "lights", keys: ["strobe", "rave", "flash", "leak", "spot", "neon"] },
  { name: "color", keys: ["negative", "heat", "rainbow", "duo", "night"] },
];

export const FX_FADE = 0.22;

export function fxEnvelope(clip: FxClip, time: number) {
  if (time + 0.001 < clip.start || time - 0.001 > clip.end) return 0;
  const span = Math.max(0.05, clip.end - clip.start);
  const fade = Math.min(Math.max(0, clip.fade ?? FX_FADE), span / 2);
  if (fade <= 0.001) return 1;
  const rise = Math.min(1, Math.max(0, (time - clip.start) / fade));
  const fall = Math.min(1, Math.max(0, (clip.end - time) / fade));
  const edge = Math.min(rise, fall);
  return edge * edge * (3 - 2 * edge);
}

/** How much of a filter shows at a moment of the clip, when it only runs for part of it. */
export function spanAmount(from: number, to: number | null, time: number) {
  if (time < from || (to !== null && time > to)) return 0;
  const rise = from > 0.01 ? (time - from) / FX_FADE : 1;
  const fall = to === null ? 1 : (to - time) / FX_FADE;
  return Math.min(1, rise, fall);
}

export function fxClipsOn(clips: FxClip[] | undefined) {
  return Boolean(clips?.length);
}

export function fxAt(clips: FxClip[] | undefined, time: number): EditFx {
  const next = { ...NO_EDIT_FX };
  if (!clips?.length) return next;
  for (const clip of clips) {
    if (time + 0.001 >= clip.start && time - 0.001 <= clip.end) {
      next[clip.key] = Math.max(next[clip.key], clip.amount * fxEnvelope(clip, time));
    }
  }
  return next;
}

export type FrameOpts = {
  mirror: boolean;
  zoom: number;
  look: Look;
  intensity: number;
  text?: ClipText;
  time?: number;
  edit?: EditFx;
  instant?: boolean;
  next?: HTMLVideoElement | null;
  nextEdit?: EditFx;
  nextMirror?: boolean;
  nextZoom?: number;
  transition?: { style: TransitionKey; progress: number; mode?: "in" | "out" | "join"; dir?: TransitionDir };
  mark?: string;
  stickers?: Sticker[];
  /** The sticker being worked on, which gets an outline. */
  picked?: string;
  /** Tape stops, and how far into the finished clip this frame is. */
  tape?: { spans: TapeSpan[]; at: number };
};

type Picture = HTMLVideoElement | HTMLCanvasElement;

function sizeOf(picture: Picture) {
  return picture instanceof HTMLVideoElement
    ? { vw: picture.videoWidth, vh: picture.videoHeight }
    : { vw: picture.width, vh: picture.height };
}

const VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const OVERLAY_VERT = `
attribute vec2 a_pos;
uniform vec4 u_rect;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(u_rect.xy + v_uv * u_rect.zw, 0.0, 1.0);
}
`;

/** Where one take turns into the next. Both are already on the phone's graphics chip, so nothing gets copied around. */
const JOIN_FRAG = `
uniform sampler2D u_from;
uniform sampler2D u_to;
uniform vec2 u_has;
uniform vec2 u_size;
uniform vec2 u_dir;
uniform float u_p;

float inside(vec2 at) {
  return step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y) * step(at.y, 1.0);
}
vec3 one(vec2 at) {
  return texture2D(u_from, vec2(at.x, 1.0 - at.y)).rgb * inside(at) * u_has.x;
}
vec3 two(vec2 at) {
  return texture2D(u_to, vec2(at.x, 1.0 - at.y)).rgb * inside(at) * u_has.y;
}
/** Both takes side by side, moved along by p. */
vec3 pushed(vec2 at) {
  return one(at - u_dir * u_p) + two(at - u_dir * (u_p - 1.0));
}
vec2 turned(vec2 at, float angle, float size) {
  vec2 q = (at - 0.5) * u_size;
  q = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * q / size;
  return q / u_size + 0.5;
}

void main() {
  // Counted from the top left.
  vec2 at = vec2(v_uv.x, 1.0 - v_uv.y);
  float p = u_p;
  float back = u_dir.x + u_dir.y;
  float along = abs(u_dir.x) > 0.5 ? at.x : at.y;
#if STYLE == 1
  vec3 color = mix(one(at), two(at), p);
#elif STYLE == 2
  vec3 color = p < 0.5 ? mix(one(at), vec3(1.0), p * 2.0) : mix(two(at), vec3(1.0), (1.0 - p) * 2.0);
#elif STYLE == 3
  vec3 color = p < 0.5 ? one(at) * (1.0 - p * 2.0) : two(at) * (p * 2.0 - 1.0);
#elif STYLE == 4
  vec3 color = (back < 0.0 ? along < p : along > 1.0 - p) ? two(at) : one(at);
#elif STYLE == 5
  vec3 color = pushed(at);
#elif STYLE == 6
  vec3 color = vec3(0.0);
  float reach = sin(p * 3.14159) * 0.14;
  for (int i = 0; i < 12; i++) color += pushed(at + u_dir * reach * (float(i) / 11.0 - 0.5));
  color /= 12.0;
#elif STYLE == 7 || STYLE == 8
  float push = STYLE == 8 ? 0.55 : 0.28;
  float land = STYLE == 8 ? 0.48 : 0.22;
  vec3 color = mix(one(turned(at, 0.0, 1.0 + p * push)), two(turned(at, 0.0, 1.0 + land * (1.0 - p))), p);
#elif STYLE == 9
  vec2 a = turned(at, p * 0.9, 1.0 - p * 0.18);
  vec2 b = turned(at, (p - 1.0) * 0.9, 0.82 + p * 0.18);
  vec3 color = mix(one(a), two(b), p * inside(b));
#elif STYLE == 10
  float edge = length(u_size) * 0.52 * p - length((at - 0.5) * u_size);
  vec3 color = mix(one(at), two(at), smoothstep(-1.0, 1.0, edge));
#elif STYLE == 11
  float gap = p * 0.5 * back;
  vec2 way = abs(u_dir);
  vec3 color = two(at);
  if (along + gap >= 0.5 && along + gap <= 1.0) color = one(at + way * gap);
  else if (along - gap >= 0.0 && along - gap <= 0.5) color = one(at - way * gap);
#else
  vec2 reach = vec2(0.045, 0.045 * u_size.x / u_size.y) * (1.0 - abs(p - 0.5) * 2.0);
  vec3 color = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    float turn = float(i) * 2.4;
    vec2 spot = clamp(at + vec2(cos(turn), sin(turn)) * reach * sqrt((float(i) + 0.5) / 16.0), 0.0, 1.0);
    color += mix(one(spot), two(spot), p);
  }
  color /= 16.0;
#endif
  gl_FragColor = vec4(color, 1.0);
}
`;

const JOIN_STYLE: Record<TransitionKey, number> = {
  cut: 0,
  fade: 1,
  flash: 2,
  white: 2,
  dip: 3,
  wipe: 4,
  slide: 5,
  whip: 6,
  zoom: 7,
  punch: 8,
  spin: 9,
  iris: 10,
  split: 11,
  blur: 12,
};

const JOIN_DIR: Record<TransitionDir, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

const OVERLAY_FRAG = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform float u_alpha;
void main() {
  gl_FragColor = texture2D(u_tex, v_uv) * vec4(1.0, 1.0, 1.0, u_alpha);
}
`;

// Half as many digits is faster on a phone, but the random numbers these effects run on fall apart with it.
const PRECISE = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v_uv;
`;

const FRAG = `
uniform sampler2D u_tex;
uniform vec2 u_scale;
uniform float u_mirror;
uniform float u_time;
#ifdef LOOK
uniform float u_fx;
uniform float u_intensity;
uniform float u_vignette;
#endif

vec2 warp(vec2 uv) {
  vec2 shape = vec2(0.5625, 1.0);
  float t = u_time;
  if (u_bounce > 0.0) {
    float hop = abs(sin(t * 5.4));
    uv = (uv - 0.5) * vec2(1.0 - 0.05 * u_bounce, 1.0 - 0.14 * u_bounce) + 0.5;
    uv.y += (0.5 - hop) * 0.12 * u_bounce;
  }
  if (u_tunnel > 0.02) {
    vec2 p = (uv - 0.5) * 2.0;
    float ratio = 0.62;
    p *= pow(ratio, fract(t * 0.55));
    float edge = max(max(abs(p.x), abs(p.y)), 0.012);
    p /= pow(ratio, floor(log(edge) / log(ratio)));
    uv = p * 0.5 + 0.5;
  }
  if (u_kaleido > 0.0) {
    vec2 p = (uv - 0.5) * shape;
    float slice = 1.0471976;
    float a = abs(mod(atan(p.y, p.x) + t * 0.25, slice) - slice * 0.5);
    vec2 q = vec2(cos(a), sin(a)) * length(p);
    uv = mix(uv, q / shape + vec2(0.5, 0.5), u_kaleido);
    uv = 1.0 - abs(1.0 - mod(uv, 2.0));
  }
  if (u_swirl > 0.0) {
    vec2 p = (uv - 0.5) * shape;
    float turn = u_swirl * 3.4 * smoothstep(0.5, 0.0, length(p)) * sin(t * 1.3);
    p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
    uv = p / shape + 0.5;
  }
  if (u_wavy > 0.0) {
    uv.x += sin(uv.y * 13.0 + t * 4.2) * 0.034 * u_wavy;
    uv.y += cos(uv.x * 10.0 + t * 3.1) * 0.016 * u_wavy;
  }
  if (u_quad > 0.02) uv = (fract(uv * 2.0) - 0.5) * mix(1.0, 0.8, u_quad) + 0.5;
  if (u_triple > 0.02) uv.y = fract(uv.y * 3.0) / 3.0 + 0.38;
  return uv;
}

vec3 hues(float at) {
  return 0.5 + 0.5 * cos(6.2832 * (at + vec3(0.0, 0.33, 0.67)));
}

float lumaAt(vec2 uv) {
  return dot(texture2D(u_tex, uv).rgb, vec3(0.299, 0.587, 0.114));
}

/** Reads the picture around each spot. */
vec3 smearing(vec3 color, vec2 uv) {
  if (u_zoomblur > 0.0) {
    vec2 pull = (vec2(0.5) - uv) * 0.045 * u_zoomblur;
    float rush = 0.75 + 0.25 * sin(u_time * 5.0);
    vec3 sum = color;
    for (int i = 1; i < 8; i++) sum += texture2D(u_tex, uv + pull * float(i) * rush).rgb;
    color = sum / 8.0;
  }
  if (u_prism > 0.0) {
    float a = u_time * 0.5;
    vec3 ghosts = vec3(0.0);
    ghosts += texture2D(u_tex, uv + vec2(cos(a), sin(a) * 0.56) * 0.13 * u_prism).rgb * vec3(1.0, 0.35, 0.45);
    ghosts += texture2D(u_tex, uv + vec2(cos(a + 2.094), sin(a + 2.094) * 0.56) * 0.13 * u_prism).rgb * vec3(0.4, 1.0, 0.45);
    ghosts += texture2D(u_tex, uv + vec2(cos(a + 4.189), sin(a + 4.189) * 0.56) * 0.13 * u_prism).rgb * vec3(0.4, 0.5, 1.0);
    color = mix(color, color * 0.45 + ghosts * 0.55, u_prism);
  }
  if (u_neon > 0.0) {
    vec2 px = vec2(0.0036, 0.002);
    float across = lumaAt(uv + vec2(px.x, 0.0)) - lumaAt(uv - vec2(px.x, 0.0));
    float down = lumaAt(uv + vec2(0.0, px.y)) - lumaAt(uv - vec2(0.0, px.y));
    float line = smoothstep(0.05, 0.4, length(vec2(across, down)) * 1.6);
    vec3 glow = hues(uv.y * 0.7 + u_time * 0.18) * (0.35 + 0.65 * line) * line * 1.7;
    color = mix(color, color * 0.16 + glow, u_neon);
  }
  return color;
}

/** Only changes colors, so it goes after everything that moves the picture. */
vec3 coloring(vec3 color, vec2 uv) {
  float luma = dot(color, vec3(0.299, 0.587, 0.114));
  if (u_heat > 0.0) {
    vec3 hot = mix(vec3(0.04, 0.0, 0.28), vec3(0.55, 0.0, 0.65), smoothstep(0.0, 0.28, luma));
    hot = mix(hot, vec3(1.0, 0.18, 0.08), smoothstep(0.24, 0.48, luma));
    hot = mix(hot, vec3(1.0, 0.82, 0.05), smoothstep(0.46, 0.72, luma));
    hot = mix(hot, vec3(1.0), smoothstep(0.74, 0.98, luma));
    color = mix(color, hot, u_heat);
  }
  if (u_rainbow > 0.0) {
    float a = u_time * 2.2 + uv.y * 2.0;
    vec3 axis = vec3(0.57735);
    vec3 turned = color * cos(a) + cross(axis, color) * sin(a) + axis * dot(axis, color) * (1.0 - cos(a));
    turned = mix(vec3(luma), turned, 1.35);
    color = mix(color, clamp(turned, 0.0, 1.0), u_rainbow);
  }
  if (u_comic > 0.0) {
    vec3 flat_ = floor(clamp(mix(vec3(luma), color, 1.5), 0.0, 1.0) * 3.0 + 0.5) / 3.0;
    vec2 cell = mat2(0.866, 0.5, -0.5, 0.866) * (v_uv * vec2(56.0, 99.5));
    float spot = length(fract(cell) - 0.5);
    float ink = 1.0 - smoothstep(-0.06, 0.06, spot - (0.72 - luma) * 0.8);
    color = mix(color, flat_ * (1.0 - 0.72 * ink), u_comic);
  }
  if (u_film > 0.0) {
    float beat = floor(u_time * 16.0);
    float flicker = 0.86 + 0.14 * fract(sin(beat * 12.9) * 4375.5);
    vec3 old = vec3(luma * 1.08, luma * 0.98, luma * 0.8) * flicker + 0.03;
    float hair = fract(sin(floor(beat / 5.0) * 7.31) * 4375.5);
    old += smoothstep(0.004, 0.0, abs(v_uv.x - hair)) * 0.4;
    float speck = fract(sin(dot(floor(v_uv * vec2(54.0, 96.0)) + beat, vec2(12.9, 78.2))) * 4375.5);
    old *= 1.0 - step(0.9965, speck) * 0.85;
    old *= 1.0 - smoothstep(0.32, 0.72, distance(v_uv, vec2(0.5))) * 0.75;
    color = mix(color, old, u_film);
  }
  if (u_negative > 0.0) color = mix(color, 1.0 - color, u_negative);
  if (u_burn > 0.0) {
    float t = u_time;
    float side = v_uv.x + 0.16 * sin(v_uv.y * 5.0 + t * 1.7) + 0.09 * sin(v_uv.y * 13.0 - t * 2.6);
    float reach = 0.42 + 0.3 * sin(t * 1.9);
    float fire = smoothstep(reach, reach - 0.42, side) + smoothstep(1.25 - reach * 0.5, 1.75 - reach * 0.5, side + 0.25 * v_uv.y);
    fire = clamp(fire, 0.0, 1.0);
    vec3 flame = mix(vec3(0.9, 0.12, 0.0), vec3(1.0, 0.68, 0.18), smoothstep(0.2, 0.7, fire));
    flame = mix(flame, vec3(1.0, 0.97, 0.86), smoothstep(0.7, 1.0, fire));
    color = mix(color, 1.0 - (1.0 - color) * (1.0 - flame * fire), u_burn);
  }
  if (u_rave > 0.0) {
    float beat = floor(u_time * 6.0);
    vec3 lamp = hues(beat * 0.37) * 1.5;
    float on = step(0.22, fract(u_time * 6.0));
    color = mix(color, (vec3(luma) * 0.55 + color * 0.6) * mix(vec3(0.25), lamp, on), u_rave);
  }
  if (u_cinema > 0.0) {
    color = mix(color, mix(color * vec3(0.82, 1.0, 1.08), color * vec3(1.12, 1.0, 0.86), smoothstep(0.2, 0.75, luma)), u_cinema);
    color *= step(0.13 * u_cinema, v_uv.y) * step(v_uv.y, 1.0 - 0.13 * u_cinema);
  }
  return color;
}

#ifdef LOOK
vec3 applyLook(vec3 c, float fx) {
  float luma = dot(c, vec3(0.299, 0.587, 0.114));
  if (fx < 0.5) return c;
  if (fx < 1.5) return clamp((c - 0.5) * 1.18 + 0.46, 0.0, 1.0) * vec3(0.86, 0.92, 1.05);
  if (fx < 2.5) {
    vec3 warm = vec3(luma * 1.08, luma * 0.96, luma * 0.78);
    return mix(c, warm, 0.55) * vec3(1.06, 1.0, 0.92);
  }
  if (fx < 3.5) return clamp((c - 0.5) * 1.08 + 0.5, 0.0, 1.0) * vec3(0.86, 0.95, 1.12);
  if (fx < 4.5) return vec3(luma);
  if (fx < 5.5) return mix(vec3(luma), c, 0.72) * 1.06 + 0.04;
  if (fx < 6.5) {
    vec3 punched = clamp((c - 0.5) * 1.28 + 0.5, 0.0, 1.0);
    return mix(vec3(dot(punched, vec3(0.299, 0.587, 0.114))), punched, 1.28);
  }
  if (fx < 7.5) return clamp((c - 0.5) * 1.16 + 0.42, 0.0, 1.0) * vec3(0.78, 0.9, 0.74);
  if (fx < 8.5) return clamp(c * 1.12 + 0.04, 0.0, 1.0);
  if (fx < 9.5) {
    float g = clamp((luma - 0.5) * 1.5 + 0.46, 0.0, 1.0);
    return vec3(g);
  }
  if (fx < 10.5) return mix(vec3(luma), c, 0.62) + 0.06;
  return c;
}

vec3 sampleLook(vec2 uv, float fx) {
  vec3 c = texture2D(u_tex, uv).rgb;
  if (fx > 10.5) {
    float wobble = sin((uv.y + u_time * 0.8) * 90.0) * 0.004;
    c.r = texture2D(u_tex, uv + vec2(0.008 + wobble, 0.0)).r;
    c.b = texture2D(u_tex, uv - vec2(0.008, 0.0)).b;
    c *= 0.92 + 0.08 * sin(uv.y * 640.0);
  } else if (fx > 9.5) {
    vec3 blur = c;
    blur += texture2D(u_tex, uv + vec2(0.004, 0.0)).rgb;
    blur += texture2D(u_tex, uv - vec2(0.004, 0.0)).rgb;
    blur += texture2D(u_tex, uv + vec2(0.0, 0.004)).rgb;
    blur += texture2D(u_tex, uv - vec2(0.0, 0.004)).rgb;
    c = blur / 5.0;
  }
  float grain = fract(sin(dot(uv * vec2(u_time + 1.7, 1.3), vec2(12.9898, 78.233))) * 43758.5453);
  if (fx > 6.5 && fx < 7.5) c += (grain - 0.5) * 0.08;
  if (fx > 10.5) c += (grain - 0.5) * 0.06;
  return c;
}
#endif

void main() {
  vec2 uv = v_uv;
  if (u_mirror > 0.5) uv.x = 1.0 - uv.x;
  if (u_shake > 0.0) {
    float hx = sin(u_time * 7.4) * 0.55 + sin(u_time * 13.1) * 0.3 + sin(u_time * 21.0) * 0.15;
    float hy = cos(u_time * 6.2) * 0.5 + sin(u_time * 11.7) * 0.35 + cos(u_time * 18.4) * 0.15;
    uv += vec2(hx, hy) * 0.018 * u_shake;
  }
  uv = warp(uv);
  uv = (uv - 0.5) * u_scale + 0.5;
  if (u_fisheye > 0.0) {
    vec2 p = uv - 0.5;
    float r2 = dot(p, p);
    vec2 bent = 0.5 + p * (1.0 + r2 * 1.35 + r2 * r2 * 0.8);
    uv = mix(uv, bent, u_fisheye);
  }
  if (u_fold > 0.0) {
    float folded = uv.x < 0.5 ? uv.x : 1.0 - uv.x;
    uv.x = mix(uv.x, folded, u_fold);
  }
  if (u_pixel > 0.0) {
    float cells = mix(220.0, 16.0, u_pixel);
    vec2 block = (floor(uv * cells) + 0.5) / cells;
    uv = mix(uv, block, u_pixel);
  }
  float gseed = fract(sin(floor(u_time * 14.0) * 12.9898) * 43758.5453);
  if (u_glitch > 0.0) {
    float row = floor(uv.y * 36.0);
    float band = step(0.72, fract(sin(row * 17.1 + floor(u_time * 11.0)) * 43758.5453));
    uv.x += band * (0.02 + 0.07 * gseed) * u_glitch * sin(u_time * 28.0 + row);
    float block = step(0.93, fract(sin(floor(uv.x * 10.0) + floor(uv.y * 14.0) + floor(u_time * 8.0)) * 23421.63));
    uv += block * vec2(0.03, -0.01) * u_glitch;
    float slice = step(0.86, fract(sin(floor(uv.y * 18.0) + floor(u_time * 6.0)) * 19341.7));
    uv.x += slice * 0.045 * u_glitch * sin(u_time * 17.0);
  }
  vec3 color = texture2D(u_tex, uv).rgb;
#ifdef LOOK
  // Some filters blur or split the picture, so that has to fade with the rest of them.
  color = mix(color, sampleLook(uv, u_fx), clamp(u_intensity, 0.0, 1.0));
#endif
  color = smearing(color, uv);
  if (u_glitch > 0.0) {
    float tear = step(0.78, fract(sin(floor(uv.y * 28.0) + floor(u_time * 9.0)) * 43758.5453));
    color.r = mix(color.r, texture2D(u_tex, uv + vec2(0.022 * u_glitch, 0.0)).r, tear);
    color.b = mix(color.b, texture2D(u_tex, uv - vec2(0.018 * u_glitch, 0.004 * u_glitch)).b, tear);
    color *= 1.0 - tear * 0.08 * u_glitch;
  }
  if (u_rgb > 0.0) {
    float split = (0.004 + u_rgb * 0.028) * (0.75 + 0.25 * sin(u_time * 3.2));
    vec3 shifted = color;
    shifted.r = texture2D(u_tex, uv + vec2(split, split * 0.25)).r;
    shifted.g = texture2D(u_tex, uv + vec2(0.0, -split * 0.15)).g;
    shifted.b = texture2D(u_tex, uv - vec2(split, split * 0.2)).b;
    color = mix(color, shifted, u_rgb);
  }
  if (u_vhs > 0.0) {
    float wobble = sin(uv.y * 48.0 + u_time * 2.4) * 0.004 * u_vhs + sin(uv.y * 140.0 + u_time * 9.0) * 0.0015 * u_vhs;
    vec3 tape = color;
    tape.r = texture2D(u_tex, uv + vec2(0.01 * u_vhs + wobble, 0.0)).r;
    tape.b = texture2D(u_tex, uv - vec2(0.012 * u_vhs, wobble)).b;
    float scan = 0.86 + 0.14 * sin(uv.y * 780.0 + u_time * 16.0);
    tape *= scan;
    float trackY = fract(u_time * 0.18);
    float track = smoothstep(0.035, 0.0, abs(uv.y - trackY));
    tape = mix(tape, tape.gbr * 0.7 + 0.15, track * u_vhs);
    float dropout = step(0.985, fract(sin(dot(uv + u_time, vec2(12.2, 78.1))) * 43758.5));
    tape = mix(tape, vec3(0.85), dropout * u_vhs);
    float head = smoothstep(0.04, 0.0, uv.y);
    tape = mix(tape, tape.brg, head * u_vhs);
    float chromaBleed = 0.5 + 0.5 * sin(uv.y * 220.0 + u_time * 4.0);
    tape.r = mix(tape.r, tape.g, 0.08 * u_vhs * chromaBleed);
    tape *= 0.94 + 0.06 * sin(u_time * 48.0);
    color = mix(color, tape, u_vhs);
  }
#ifdef LOOK
  color = mix(color, applyLook(color, u_fx), clamp(u_intensity, 0.0, 1.0));
#endif
  if (u_night > 0.0) {
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    float n = fract(sin(dot(uv * vec2(u_time + 3.1, 2.2), vec2(12.9898, 78.233))) * 43758.5453);
    vec3 night = vec3(luma * 0.18, min(1.0, luma * 1.55 + 0.05), luma * 0.22);
    night += (n - 0.5) * 0.12;
    night *= 1.0 - smoothstep(0.35, 0.85, distance(uv, vec2(0.5)));
    night *= 0.92 + 0.08 * sin(uv.y * 520.0 + u_time * 10.0);
    color = mix(color, night, u_night);
  }
  float fine = fract(sin(dot(uv * vec2(u_time * 1.7 + 2.1, 1.7), vec2(12.9898, 78.233))) * 43758.5453);
  float coarse = fract(sin(dot(floor(uv * 180.0) + u_time, vec2(39.2, 11.7))) * 23421.63);
  float dust = step(0.992, fract(sin(dot(floor(uv * 90.0) + floor(u_time * 6.0), vec2(17.1, 9.4))) * 19341.7));
  float scratch = step(0.997, fract(sin((uv.x * 40.0 + floor(u_time * 3.0)) * 12.3) * 43758.5)) * step(0.2, fract(uv.y * 3.0 + u_time));
  if (u_grain > 0.0) {
    color += (fine - 0.5) * 0.22 * u_grain;
    color += (coarse - 0.5) * 0.1 * u_grain;
    color += dust * 0.35 * u_grain;
    color -= scratch * 0.25 * u_grain;
  }
  if (u_glitch > 0.0) {
    if (fine > 0.96) color = mix(color, color.brg, u_glitch);
  }
  if (u_fisheye > 0.0) {
    float edge = smoothstep(0.42, 0.78, distance(v_uv, vec2(0.5)));
    color.r = mix(color.r, texture2D(u_tex, uv + vec2(0.006, 0.0)).r, edge * u_fisheye);
    color.b = mix(color.b, texture2D(u_tex, uv - vec2(0.006, 0.0)).b, edge * u_fisheye);
    color *= 1.0 - edge * 0.35 * u_fisheye;
  }
  float dist = distance(v_uv, vec2(0.5));
#ifdef LOOK
  color *= 1.0 - smoothstep(0.28, 0.78, dist) * u_vignette * u_intensity;
#endif
  float strobeWave = smoothstep(0.15, 0.85, 0.5 + 0.5 * sin(u_time * 18.0));
  if (u_strobe > 0.0) color = mix(color, vec3(1.0), strobeWave * 0.78 * u_strobe);
  float flashWave = smoothstep(0.82, 0.9, fract(u_time * 1.35)) * (1.0 - smoothstep(0.9, 0.98, fract(u_time * 1.35)));
  if (u_flash > 0.0) {
    float falloff = 1.0 - smoothstep(0.1, 0.85, distance(v_uv, vec2(0.5)));
    color = mix(color, vec3(1.0, 0.97, 0.9), flashWave * falloff * u_flash);
    color *= 1.0 - flashWave * 0.15 * u_flash;
  }
  if (u_echo > 0.0) {
    vec3 ghost = texture2D(u_tex, uv + vec2(0.018, 0.0)).rgb;
    ghost += texture2D(u_tex, uv + vec2(0.036, 0.006)).rgb;
    ghost += texture2D(u_tex, uv - vec2(0.012, 0.01)).rgb;
    color = mix(color, (color + ghost) / 4.0, u_echo * 0.85);
  }
  if (u_leak > 0.0) {
    float drift = fract(u_time * 0.12);
    float band = smoothstep(0.22, 0.0, abs(uv.x - drift));
    float wash = smoothstep(0.55, 0.0, abs(uv.y - 0.28 - 0.08 * sin(u_time)));
    vec3 leak = vec3(1.0, 0.42, 0.16) * band + vec3(1.0, 0.72, 0.28) * wash * 0.45;
    color += leak * u_leak * 0.85;
  }
  if (u_duo > 0.0) {
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    vec3 duo = mix(vec3(0.05, 0.02, 0.1), vec3(1.0, 0.28, 0.62), smoothstep(0.08, 0.92, luma));
    duo = mix(duo, vec3(0.25, 0.85, 1.0), smoothstep(0.62, 1.0, luma) * 0.35);
    color = mix(color, duo, u_duo);
  }
  if (u_spot > 0.0) {
    float hole = smoothstep(0.16, 0.52, distance(v_uv, vec2(0.5, 0.42)));
    color *= 1.0 - hole * 0.82 * u_spot;
  }
  color = coloring(color, uv);
  if (u_tape > 0.0) {
    // The power going out: colors drain and it dims as it slows.
    color = mix(color, vec3(dot(color, vec3(0.299, 0.587, 0.114))), 0.55 * u_tape);
    color *= 1.0 - (0.14 + 0.3 * smoothstep(0.3, 0.8, dist)) * u_tape;
  }
  gl_FragColor = vec4(color, 1.0);
}
`;

/**
 * Every effect in one program took a phone seconds to build, and the app froze until it was done. An effect that's off
 * is always 0 here, so building skips its code.
 */
function fragFor(on: string[]) {
  const effects = SHADED.map((key) => (on.includes(key) ? `uniform float u_${key};` : `#define u_${key} 0.0`)).join("\n");
  return `${PRECISE}${on.includes("look") ? "#define LOOK\n" : ""}${effects}\n${FRAG}`;
}

/** The effects the shader does. The other two move or smear whole frames. */
const SHADED = (Object.keys(NO_EDIT_FX) as EditFxKey[]).filter((key) => key !== "motion" && key !== "pulse");

/** One built program. `on` is what's in it. */
type Kit = { program: WebGLProgram; on: string[]; state: "building" | "ready" | "broken"; asked: number };

/** What has to be built for a list of effects and a filter, so it's done before any of it is on screen. */
export function fxSets(clips: { key: EditFxKey; start: number; end: number }[], look: boolean) {
  const sets = new Map<string, string[]>();
  for (const { start } of [...clips, { start: 0 }]) {
    const on = SHADED.filter((key) => clips.some((clip) => clip.key === key && clip.start <= start + 0.001 && clip.end > start));
    for (const set of look ? [[...on, "look"], on] : [on]) sets.set(set.join("+"), set);
  }
  return [...sets.values()].filter((set) => set.length > 0);
}

/** Words on the clip. x and y are the middle of the text, from 0 to 1 across the picture. */
export type ClipText = {
  body: string;
  x: number;
  y: number;
  size: number;
  color: string;
  /** Seconds into the finished clip. No end means it stays up. */
  from: number;
  to: number | null;
};

export function textAt(text: ClipText, time: number): ClipText | undefined {
  return time >= text.from && (text.to === null || time < text.to) ? text : undefined;
}

function incomingFrame(opts: FrameOpts): FrameOpts {
  return {
    ...opts,
    edit: opts.nextEdit ?? opts.edit,
    mirror: opts.nextMirror ?? opts.mirror,
    zoom: opts.nextZoom ?? opts.zoom,
    next: undefined,
    transition: undefined,
  };
}

function sized(canvas: HTMLCanvasElement | null, width: number, height: number) {
  const next = canvas ?? document.createElement("canvas");
  if (next.width !== width) next.width = width;
  if (next.height !== height) next.height = height;
  return next;
}

export class FxStage {
  private target: HTMLCanvasElement;
  private out: CanvasRenderingContext2D | null = null;
  private gl: WebGLRenderingContext | null = null;
  private kits = new Map<string, Kit>();
  private queue: { name: string; on: string[]; source: string }[] = [];
  private later: KHR_parallel_shader_compile | null = null;
  private vertex: WebGLShader | null = null;
  private overlayProgram: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private textTexture: WebGLTexture | null = null;
  private markTexture: WebGLTexture | null = null;
  private trailTexture: WebGLTexture | null = null;
  private trailing = "";
  private rooms: { frame: WebGLFramebuffer | null; texture: WebGLTexture | null; size: string }[] = [];
  private textKey = "";
  private markKey = "";
  private markSprite: HTMLCanvasElement | null = null;
  private spots = new WeakMap<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private overlay: HTMLCanvasElement | null = null;
  private direct = false;
  private prev: HTMLCanvasElement | null = null;
  private hold: HTMLCanvasElement | null = null;
  private black: HTMLCanvasElement | null = null;
  private shown: EditFx = { ...NO_EDIT_FX };
  private shownIntensity = 0;
  private drawnAt = 0;
  private deck = new TapeDeck();

  constructor(canvas: HTMLCanvasElement, surface: "gl" | "2d" = "gl") {
    this.target = canvas;
    markLogo();
    this.direct = surface === "gl" && this.initGl();
    if (!this.direct) {
      this.out = canvas.getContext("2d");
      return;
    }
    this.overlay = document.createElement("canvas");
    this.overlay.width = canvas.width || 720;
    this.overlay.height = canvas.height || 1280;
    // Phones take the graphics chip back from an app that's been in the background.
    canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => this.initGl());
  }

  private initGl() {
    this.kits.clear();
    this.queue = [];
    this.rooms = [];
    this.spots = new WeakMap();
    this.trailTexture = null;
    this.trailing = "";
    this.textKey = "";
    this.markKey = "";
    const gl = this.target.getContext("webgl", { preserveDrawingBuffer: true, alpha: false, antialias: false, depth: false });
    if (!gl) return false;
    this.gl = gl;
    this.later = gl.getExtension("KHR_parallel_shader_compile");
    this.vertex = this.shader(gl.VERTEX_SHADER, VERT);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // The plain picture is the one thing worth waiting for.
    const plain = this.start("", [], fragFor([]));
    const overlay = this.link(this.shader(gl.VERTEX_SHADER, OVERLAY_VERT), OVERLAY_FRAG);
    if (!plain || !this.finish(plain)) {
      this.gl = null;
      return false;
    }
    this.overlayProgram = overlay && gl.getProgramParameter(overlay, gl.LINK_STATUS) ? overlay : null;
    this.texture = this.layer();
    this.textTexture = this.layer();
    this.markTexture = this.layer();
    return true;
  }

  private layer() {
    const gl = this.gl!;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return texture;
  }

  private shader(type: number, source: string) {
    const gl = this.gl!;
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  private link(vertex: WebGLShader | null, source: string) {
    const gl = this.gl!;
    const program = gl.createProgram();
    const fragment = this.shader(gl.FRAGMENT_SHADER, source);
    if (!program || !vertex || !fragment) return null;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.bindAttribLocation(program, 0, "a_pos");
    gl.linkProgram(program);
    return program;
  }

  /** Starts building without asking how it went, because asking makes everything wait for it. */
  private start(name: string, on: string[], source: string) {
    const program = this.link(this.vertex, source);
    if (!program) return null;
    const kit: Kit = { program, on, state: "building", asked: performance.now() };
    this.kits.set(name, kit);
    return kit;
  }

  private finish(kit: Kit) {
    if (kit.state === "building") {
      kit.state = this.gl!.getProgramParameter(kit.program, this.gl!.LINK_STATUS) ? "ready" : "broken";
    }
    return kit.state === "ready";
  }

  /** Checks on what's being built and starts the next one. One at a time, so a phone never gets a pile of them. */
  private build() {
    const gl = this.gl;
    if (!gl) return;
    for (const kit of this.kits.values()) {
      if (kit.state !== "building") continue;
      const done = this.later ? gl.getProgramParameter(kit.program, this.later.COMPLETION_STATUS_KHR) : performance.now() - kit.asked > 120;
      if (!done) return;
      this.finish(kit);
    }
    const next = this.queue.shift();
    if (next && !this.kits.has(next.name)) this.start(next.name, next.on, next.source);
  }

  private ask(name: string, on: string[], source: () => string, now: boolean) {
    const known = this.kits.get(name);
    if (known) {
      if (now) this.finish(known);
      return known.state === "ready" ? known : null;
    }
    if (now) {
      const kit = this.start(name, on, source());
      return kit && this.finish(kit) ? kit : null;
    }
    if (!this.queue.some((item) => item.name === name)) this.queue.push({ name, on, source: source() });
    return null;
  }

  /** The program for these effects. While it's being built, the closest one there is, so the picture never stops. */
  private kitFor(on: string[], now: boolean) {
    const name = on.join("+");
    const exact = this.kits.get(name);
    if (exact?.state === "ready") return exact;
    const ready = [...this.kits.values()].filter((kit) => kit.state === "ready" && !kit.on[0]?.startsWith("join"));
    // An effect that's fading out leaves a program that still does the rest.
    const bigger = ready.filter((kit) => kit.on.length <= on.length + 3 && on.every((key) => kit.on.includes(key)));
    if (bigger.length) return bigger.reduce((best, kit) => (kit.on.length < best.on.length ? kit : best));
    const made = this.ask(name, on, () => fragFor(on), now);
    if (made) return made;
    return ready
      .filter((kit) => kit.on.every((key) => on.includes(key)))
      .reduce<Kit | null>((best, kit) => (!best || kit.on.length > best.on.length ? kit : best), null);
  }

  private joinKit(style: TransitionKey, now: boolean) {
    const at = JOIN_STYLE[style];
    return this.ask(`join${at}`, [`join${at}`], () => `${PRECISE}#define STYLE ${at}\n${JOIN_FRAG}`, now);
  }

  /** Gets programs built ahead of time. Resolves when they're done, or after a few seconds either way. */
  async prepare(sets: string[][], styles: TransitionKey[] = []) {
    if (!this.gl || this.gl.isContextLost()) return;
    for (const on of sets) this.ask(on.join("+"), on, () => fragFor(on), false);
    for (const style of styles) if (style !== "cut") this.joinKit(style, false);
    const until = performance.now() + 5000;
    while (performance.now() < until) {
      this.build();
      if (!this.queue.length && ![...this.kits.values()].some((kit) => kit.state === "building")) return;
      await new Promise((resolve) => window.setTimeout(resolve, 16));
    }
  }

  /** Looking a uniform up is slow on phones, so do it once per program. */
  private spot(program: WebGLProgram, name: string) {
    let known = this.spots.get(program);
    if (!known) this.spots.set(program, (known = new Map()));
    let found = known.get(name);
    if (found === undefined) {
      found = this.gl!.getUniformLocation(program, name);
      known.set(name, found);
    }
    return found;
  }

  draw(source: Picture, shot: FrameOpts) {
    if (this.gl?.isContextLost()) return;
    if (this.overlay && (this.overlay.width !== this.target.width || this.overlay.height !== this.target.height)) {
      this.overlay.width = this.target.width;
      this.overlay.height = this.target.height;
    }
    let held: HeldFrame | null = null;
    if (source instanceof HTMLVideoElement && shot.tape) {
      const { spans, at } = shot.tape;
      held = this.deck.hold(source, { spans, at, mirror: shot.mirror, zoom: shot.zoom, steady: Boolean(shot.instant) }, this.target);
    }
    const video = held?.picture ?? source;
    // While it's stopped, a cut underneath waits. What comes next shows when it snaps back.
    const opts: FrameOpts = held
      ? { ...shot, mirror: held.mirror, zoom: held.zoom, transition: shot.transition?.mode === "join" ? undefined : shot.transition }
      : shot;
    const now = performance.now();
    // Goes by the clock, so it takes as long on a slow phone.
    const step = opts.instant ? 1 : 1 - Math.exp(-Math.min(200, now - this.drawnAt) / 70);
    this.drawnAt = now;
    const eased = this.ease(opts.edit, step);
    // This one follows the slowdown itself, not the usual fade.
    if (eased) eased.tape = held ? held.drag : 0;
    const targetIntensity = opts.look.id === "none" ? 0 : opts.intensity;
    this.shownIntensity += (targetIntensity - this.shownIntensity) * step;
    if (Math.abs(targetIntensity - this.shownIntensity) < 0.004) this.shownIntensity = targetIntensity;
    const framed = { ...opts, intensity: this.shownIntensity, edit: eased ?? opts.edit };
    const time = opts.time ?? now / 1000;
    if (this.direct) {
      this.build();
      if (!opts.transition || opts.transition.style === "cut" || !this.drawJoin(video, framed)) this.drawGl(video, framed);
      this.drawTrail(framed.edit?.motion ?? 0);
      if (opts.text?.body.trim() || opts.stickers?.length) this.stampText(opts);
      if (opts.mark?.trim()) this.stampMark(opts.mark.trim(), time);
      return;
    }
    // Only for a phone with no graphics chip to draw on, or a clip with nothing on it.
    this.drawPixels(video, framed);
    if ((framed.edit?.motion ?? 0) > 0.01) this.trail(framed.edit?.motion ?? 0);
    if (opts.transition && opts.transition.style !== "cut") this.paintJoin(opts, framed);
    if (this.out && opts.stickers?.length) paintStickers(this.out, opts.stickers, this.target.width, this.target.height, opts.picked);
    if (opts.text?.body.trim()) this.drawText(opts);
    if (opts.mark?.trim()) this.drawMark(opts.mark.trim(), time);
  }

  private stampText(opts: FrameOpts) {
    if (!this.overlay) return;
    const key = [JSON.stringify([opts.text, opts.stickers, opts.picked]), this.overlay.width, this.overlay.height].join("|");
    const changed = key !== this.textKey;
    if (changed) {
      this.textKey = key;
      const ctx = this.overlay.getContext("2d");
      ctx?.clearRect(0, 0, this.overlay.width, this.overlay.height);
      if (ctx && opts.stickers?.length) paintStickers(ctx, opts.stickers, this.overlay.width, this.overlay.height, opts.picked);
      this.drawText(opts);
    }
    this.stamp(this.textTexture, changed ? this.overlay : null);
  }

  private stampMark(mark: string, time: number) {
    const { width, height } = this.target;
    const changed = this.freshMark(mark, markLow(time));
    const sprite = this.markSprite;
    if (!sprite) return;
    const { x, y, size } = markSpot(sprite, width, height, time);
    if (size <= 0 && !changed) return;
    this.stamp(this.markTexture, changed ? sprite : null, [
      ((x - (sprite.width * size) / 2) / width) * 2 - 1,
      1 - ((y + (sprite.height * size) / 2) / height) * 2,
      ((sprite.width * size) / width) * 2,
      ((sprite.height * size) / height) * 2,
    ]);
  }

  /** The stamp is drawn once and reused. True when it had to be made again. */
  private freshMark(mark: string, low: boolean) {
    const key = [mark, low, this.target.width, this.target.height, Boolean(markLogo())].join("|");
    if (key === this.markKey && this.markSprite) return false;
    this.markKey = key;
    this.markSprite = markImage(mark, this.target.width, low);
    return true;
  }

  /** Draws a layer over the frame. Pass an image only when it changed: uploads are the slow part. */
  private stamp(texture: WebGLTexture | null, image: HTMLCanvasElement | null, rect = [-1, -1, 2, 2], alpha = 1) {
    const gl = this.gl;
    const program = this.overlayProgram;
    if (!gl || !program || !texture) return;
    gl.viewport(0, 0, this.target.width, this.target.height);
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    if (image) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    }
    gl.uniform4f(this.spot(program, "u_rect"), rect[0], rect[1], rect[2], rect[3]);
    gl.uniform1f(this.spot(program, "u_alpha"), alpha);
    gl.uniform1i(this.spot(program, "u_tex"), 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
  }

  /** Somewhere to draw a picture that isn't the screen. */
  private room(index: number) {
    const gl = this.gl!;
    const { width, height } = this.target;
    const room = (this.rooms[index] ??= { frame: gl.createFramebuffer(), texture: this.layer(), size: "" });
    gl.bindFramebuffer(gl.FRAMEBUFFER, room.frame);
    if (room.size !== `${width}x${height}`) {
      room.size = `${width}x${height}`;
      gl.bindTexture(gl.TEXTURE_2D, room.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, room.texture, 0);
    }
    return room.texture;
  }

  /** False when it can't be done yet, and the take gets drawn on its own. */
  private drawJoin(video: Picture, opts: FrameOpts) {
    const gl = this.gl!;
    const { style, progress, dir = "left" } = opts.transition!;
    const mode = opts.transition!.mode ?? (opts.next ? "join" : "out");
    const next = mode === "join" && opts.next && opts.next.readyState >= 2 ? opts.next : null;
    if (mode === "join" && !next) return false;
    const kit = this.joinKit(style, Boolean(opts.instant));
    if (!kit) {
      if (next && progress > 0.5) {
        this.drawGl(next, incomingFrame(opts));
        return true;
      }
      return false;
    }
    const mine = this.room(0);
    this.drawGl(video, opts);
    const theirs = next ? this.room(1) : mine;
    if (next) this.drawGl(next, incomingFrame(opts));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const { program } = kit;
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, theirs);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mine);
    gl.uniform1i(this.spot(program, "u_from"), 0);
    gl.uniform1i(this.spot(program, "u_to"), 1);
    gl.uniform2f(this.spot(program, "u_has"), mode === "in" ? 0 : 1, mode === "out" ? 0 : 1);
    gl.uniform2f(this.spot(program, "u_size"), this.target.width, this.target.height);
    gl.uniform2f(this.spot(program, "u_dir"), JOIN_DIR[dir][0], JOIN_DIR[dir][1]);
    gl.uniform1f(this.spot(program, "u_p"), Math.min(1, Math.max(0, progress)));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  /** Motion blur: some of the last picture stays on top of this one. */
  private drawTrail(amount: number) {
    const gl = this.gl!;
    if (amount <= 0.01) {
      this.trailing = "";
      return;
    }
    const { width, height } = this.target;
    const size = `${width}x${height}`;
    this.trailTexture ??= this.layer();
    if (this.trailing === size) this.stamp(this.trailTexture, null, undefined, 0.18 + amount * 0.45);
    gl.bindTexture(gl.TEXTURE_2D, this.trailTexture);
    if (this.trailing === size) gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, width, height);
    else gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, width, height, 0);
    this.trailing = size;
  }

  private drawGl(video: Picture, opts: FrameOpts) {
    const gl = this.gl!;
    const edit = opts.edit ?? NO_EDIT_FX;
    const on: string[] = SHADED.filter((key) => edit[key] > 0);
    if (opts.look.id !== "none" && opts.intensity > 0) on.push("look");
    const kit = this.kitFor(on, Boolean(opts.instant));
    if (!kit) return;
    const { program } = kit;
    gl.viewport(0, 0, this.target.width, this.target.height);
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    } catch {
      return;
    }
    const size = sizeOf(video);
    const vw = size.vw || this.target.width;
    const vh = size.vh || this.target.height;
    const time = opts.time ?? performance.now() / 1000;
    const pulse = 1 + 0.1 * (opts.edit?.pulse ?? 0) * (0.5 + 0.5 * Math.sin(time * 6.2));
    const zoom = Math.max(1, opts.zoom) * pulse;
    const canvasAspect = this.target.width / this.target.height;
    const videoAspect = vw / vh;
    let scaleX = 1;
    let scaleY = 1;
    if (videoAspect > canvasAspect) scaleX = canvasAspect / videoAspect;
    else scaleY = videoAspect / canvasAspect;
    gl.uniform2f(this.spot(program, "u_scale"), scaleX / zoom, scaleY / zoom);
    gl.uniform1f(this.spot(program, "u_mirror"), opts.mirror ? 1 : 0);
    gl.uniform1f(this.spot(program, "u_time"), time);
    gl.uniform1i(this.spot(program, "u_tex"), 0);
    for (const key of kit.on) {
      if (key !== "look") {
        gl.uniform1f(this.spot(program, `u_${key}`), edit[key as EditFxKey]);
        continue;
      }
      gl.uniform1f(this.spot(program, "u_fx"), opts.look.fx);
      gl.uniform1f(this.spot(program, "u_intensity"), opts.look.id === "none" ? 0 : opts.intensity);
      gl.uniform1f(this.spot(program, "u_vignette"), opts.look.vignette);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private paintJoin(opts: FrameOpts, framed: FrameOpts) {
    const ctx = this.out;
    if (!ctx || !opts.transition) return;
    const { width, height } = this.target;
    const { style, progress, dir } = opts.transition;
    const mode = opts.transition.mode ?? (opts.next ? "join" : "out");
    if (mode === "join" && (!opts.next || opts.next.readyState < 2)) return;
    const hold = (this.hold = sized(this.hold, width, height));
    hold.getContext("2d")?.drawImage(this.target, 0, 0);
    if (mode === "in") {
      paintTransition(ctx, this.blackFrame(), hold, style, progress, width, height, dir);
      return;
    }
    let incoming: CanvasImageSource = this.blackFrame();
    if (mode === "join" && opts.next) {
      this.drawPixels(opts.next, incomingFrame(framed));
      const arriving = (this.prev = sized(this.prev, width, height));
      arriving.getContext("2d")?.drawImage(this.target, 0, 0);
      incoming = arriving;
    }
    paintTransition(ctx, hold, incoming, style, progress, width, height, dir);
  }

  private blackFrame() {
    const black = (this.black = sized(this.black, this.target.width, this.target.height));
    const ctx = black.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, black.width, black.height);
    }
    return black;
  }

  private ease(target: EditFx | undefined, step: number) {
    if (!target) {
      this.shown = { ...NO_EDIT_FX };
      return undefined;
    }
    const next = { ...this.shown };
    (Object.keys(NO_EDIT_FX) as (keyof EditFx)[]).forEach((key) => {
      next[key] += (target[key] - next[key]) * step;
      if (Math.abs(target[key] - next[key]) < 0.004) next[key] = target[key];
    });
    this.shown = next;
    return next;
  }

  private trail(amount: number) {
    const ctx = this.out;
    if (!ctx) return;
    const prev = (this.prev = sized(this.prev, this.target.width, this.target.height));
    ctx.save();
    ctx.globalAlpha = 0.18 + amount * 0.45;
    ctx.drawImage(prev, 0, 0);
    ctx.restore();
    prev.getContext("2d")?.drawImage(this.target, 0, 0);
  }

  private drawPixels(video: Picture, opts: FrameOpts) {
    const ctx = this.out;
    if (!ctx) return;
    const { width, height } = this.target;
    const size = sizeOf(video);
    const vw = size.vw || width;
    const vh = size.vh || height;
    const zoom = Math.max(1, opts.zoom);
    const scale = Math.max(width / vw, height / vh) * zoom;
    const dw = vw * scale;
    const dh = vh * scale;
    ctx.save();
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
    if (opts.mirror) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, (width - dw) / 2, (height - dh) / 2, dw, dh);
    ctx.restore();
    const edit = opts.edit;
    if ((opts.look.id === "none" || opts.intensity <= 0) && !editFxOn(edit ?? NO_EDIT_FX)) return;
    const image = ctx.getImageData(0, 0, width, height);
    if (opts.look.id !== "none" && opts.intensity > 0) {
      gradePixels(image.data, opts.look.fx, opts.intensity, opts.look.vignette, width, height);
    }
    if ((edit?.night ?? 0) > 0) {
      for (let i = 0; i < image.data.length; i += 4) {
        const luma = image.data[i] * 0.3 + image.data[i + 1] * 0.59 + image.data[i + 2] * 0.11;
        image.data[i] = luma * 0.25;
        image.data[i + 1] = Math.min(255, luma * 1.4);
        image.data[i + 2] = luma * 0.28;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  private drawText(opts: FrameOpts) {
    const ctx = this.direct ? this.overlay?.getContext("2d") : this.out;
    const body = opts.text?.body.trim();
    if (!ctx || !opts.text || !body) return;
    const { width, height } = this.target;
    const { x, y, size, color } = opts.text;
    ctx.save();
    const font = (px: number) => `700 ${px}px ui-sans-serif, system-ui, sans-serif`;
    let px = Math.round(width * 0.07 * size);
    ctx.font = font(px);
    // Long text gets smaller instead of squashed.
    const wide = ctx.measureText(body).width;
    if (wide > width * 0.94) {
      px = Math.floor((px * width * 0.94) / wide);
      ctx.font = font(px);
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = px * 0.12;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(0,0,0,.65)";
    ctx.fillStyle = color;
    ctx.strokeText(body, width * x, height * y);
    ctx.fillText(body, width * x, height * y);
    ctx.restore();
  }

  private drawMark(mark: string, time: number) {
    const ctx = this.out;
    this.freshMark(mark, markLow(time));
    const sprite = this.markSprite;
    if (!ctx || !sprite) return;
    const { x, y, size } = markSpot(sprite, this.target.width, this.target.height, time);
    if (size <= 0) return;
    ctx.drawImage(sprite, x - (sprite.width * size) / 2, y - (sprite.height * size) / 2, sprite.width * size, sprite.height * size);
  }
}

const MARK_STAY = 2.6;

/** The watermark is in the bottom right on every other turn. */
const markLow = (time: number) => Math.floor(Math.max(0, time) / MARK_STAY) % 2 === 1;

/** It sits still in the top left, then pops up in the bottom right, and back. It never slides across. */
function markSpot(sprite: HTMLCanvasElement, width: number, height: number, time: number) {
  const turn = Math.floor(Math.max(0, time) / MARK_STAY);
  const into = Math.max(0, time) - turn * MARK_STAY;
  const low = markLow(time);
  const left = MARK_STAY - into;
  // Lands a little too big, then settles.
  const p = Math.min(1, into / 0.32) - 1;
  const land = turn === 0 ? 1 : 1 + 2.7 * p * p * p + 1.7 * p * p;
  const size = Math.max(0, Math.min(land, left / 0.1));
  const halfW = sprite.width / 2;
  const halfH = sprite.height / 2;
  // The feed crops a sliver off the sides on tall phones, so this is as far out as it can go without getting cut.
  const gap = width * 0.032;
  return {
    x: low ? width - gap - halfW : gap + halfW,
    y: low ? height - gap - halfH : gap + halfH,
    size,
  };
}

let logo: HTMLImageElement | null = null;

/** Asked for as soon as there is a picture to draw on, so it's here long before a video is saved. */
function markLogo() {
  if (!logo) {
    logo = new Image();
    logo.src = "/logo.webp";
  }
  return logo.complete && logo.naturalWidth > 0 ? logo : null;
}

/** The UDG logo with the name on a strip of tape under it, lined up with the side of the picture it's on. */
function markImage(mark: string, width: number, right: boolean) {
  const art = markLogo();
  const wide = width * 0.19;
  const tall = art ? (wide * art.naturalHeight) / art.naturalWidth : 0;
  const small = Math.max(10, Math.round(width * 0.024));
  const font = `700 ${small}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const sprite = document.createElement("canvas");
  const ink = sprite.getContext("2d");
  if (!ink) return null;
  ink.font = font;
  const nameW = ink.measureText(mark).width;
  const pad = Math.ceil(width * 0.014);
  sprite.width = Math.ceil(Math.max(wide, nameW + small * 0.7) + pad * 2);
  sprite.height = Math.ceil(tall + small * 1.55 + pad * 2);
  // Dark edge, so it can be read on a bright video.
  ink.shadowColor = "rgba(0,0,0,.75)";
  ink.shadowBlur = Math.max(2, width * 0.005);
  if (art) ink.drawImage(art, right ? sprite.width - pad - wide : pad, pad, wide, tall);
  const top = pad + tall + small * 0.2;
  const tape = right ? sprite.width - pad - nameW - small * 0.7 : pad;
  ink.fillStyle = "rgba(0,0,0,.82)";
  ink.fillRect(tape, top, nameW + small * 0.7, small * 1.3);
  ink.shadowColor = "transparent";
  ink.font = font;
  ink.textBaseline = "middle";
  ink.fillStyle = "#fff";
  ink.fillText(mark, tape + small * 0.35, top + small * 0.68);
  return sprite;
}

function gradePixels(
  data: Uint8ClampedArray,
  fx: number,
  intensity: number,
  vignette: number,
  width: number,
  height: number,
) {
  const t = Math.min(1, Math.max(0, intensity));
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      let nr = r;
      let ng = g;
      let nb = b;
      if (fx === 1) {
        nr = ((r - 0.5) * 1.18 + 0.46) * 0.86;
        ng = ((g - 0.5) * 1.18 + 0.46) * 0.92;
        nb = ((b - 0.5) * 1.18 + 0.5) * 1.05;
      } else if (fx === 2) {
        nr = r * 1.08 + 0.04;
        ng = g * 0.98;
        nb = b * 0.86;
      } else if (fx === 3) {
        nr = r * 0.88;
        ng = g * 0.96;
        nb = Math.min(1, b * 1.12 + 0.03);
      } else if (fx === 4 || fx === 9) {
        const c = fx === 9 ? Math.min(1, Math.max(0, (luma - 0.5) * 1.5 + 0.46)) : luma;
        nr = c;
        ng = c;
        nb = c;
      } else if (fx === 5 || fx === 10) {
        nr = r * 0.85 + 0.1;
        ng = g * 0.85 + 0.1;
        nb = b * 0.85 + 0.1;
      } else if (fx === 6) {
        nr = (r - 0.5) * 1.28 + 0.5;
        ng = (g - 0.5) * 1.28 + 0.5;
        nb = (b - 0.5) * 1.28 + 0.5;
      } else if (fx === 7) {
        nr = r * 0.78;
        ng = g * 0.9;
        nb = b * 0.74;
      } else if (fx === 8) {
        nr = Math.min(1, r * 1.12 + 0.04);
        ng = Math.min(1, g * 1.12 + 0.04);
        nb = Math.min(1, b * 1.12 + 0.04);
      }
      const dx = x / width - 0.5;
      const dy = y / height - 0.5;
      const vig = Math.min(1, Math.max(0, (Math.hypot(dx, dy) - 0.28) / 0.5)) * vignette * t;
      nr = (r + (nr - r) * t) * (1 - vig);
      ng = (g + (ng - g) * t) * (1 - vig);
      nb = (b + (nb - b) * t) * (1 - vig);
      data[i] = Math.max(0, Math.min(255, nr * 255));
      data[i + 1] = Math.max(0, Math.min(255, ng * 255));
      data[i + 2] = Math.max(0, Math.min(255, nb * 255));
    }
  }
}
