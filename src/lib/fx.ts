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

const OVERLAY_FRAG = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_tex;
void main() {
  gl_FragColor = texture2D(u_tex, v_uv);
}
`;

const FRAG = `
precision mediump float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_scale;
uniform float u_mirror;
uniform float u_fx;
uniform float u_intensity;
uniform float u_vignette;
uniform float u_time;
uniform float u_vhs;
uniform float u_glitch;
uniform float u_grain;
uniform float u_fisheye;
uniform float u_rgb;
uniform float u_shake;
uniform float u_strobe;
uniform float u_night;
uniform float u_flash;
uniform float u_leak;
uniform float u_echo;
uniform float u_fold;
uniform float u_pixel;
uniform float u_duo;
uniform float u_spot;
uniform float u_tape;
#ifdef EXTRA
uniform float u_triple;
uniform float u_quad;
uniform float u_kaleido;
uniform float u_wavy;
uniform float u_swirl;
uniform float u_tunnel;
uniform float u_bounce;
uniform float u_zoomblur;
uniform float u_prism;
uniform float u_neon;
uniform float u_heat;
uniform float u_negative;
uniform float u_rainbow;
uniform float u_comic;
uniform float u_film;
uniform float u_burn;
uniform float u_cinema;
uniform float u_rave;

// Bending the picture needs finer numbers than coloring it.
#ifdef GL_FRAGMENT_PRECISION_HIGH
#define FINE highp
#else
#define FINE mediump
#endif

vec2 warp(vec2 uv) {
  FINE vec2 shape = vec2(0.5625, 1.0);
  FINE float t = u_time;
  if (u_bounce > 0.0) {
    float hop = abs(sin(t * 5.4));
    uv = (uv - 0.5) * vec2(1.0 - 0.05 * u_bounce, 1.0 - 0.14 * u_bounce) + 0.5;
    uv.y += (0.5 - hop) * 0.12 * u_bounce;
  }
  if (u_tunnel > 0.02) {
    FINE vec2 p = (uv - 0.5) * 2.0;
    float ratio = 0.62;
    p *= pow(ratio, fract(t * 0.55));
    FINE float edge = max(max(abs(p.x), abs(p.y)), 0.012);
    p /= pow(ratio, floor(log(edge) / log(ratio)));
    uv = p * 0.5 + 0.5;
  }
  if (u_kaleido > 0.0) {
    FINE vec2 p = (uv - 0.5) * shape;
    FINE float slice = 1.0471976;
    FINE float a = abs(mod(atan(p.y, p.x) + t * 0.25, slice) - slice * 0.5);
    FINE vec2 q = vec2(cos(a), sin(a)) * length(p);
    uv = mix(uv, q / shape + vec2(0.5, 0.5), u_kaleido);
    uv = 1.0 - abs(1.0 - mod(uv, 2.0));
  }
  if (u_swirl > 0.0) {
    FINE vec2 p = (uv - 0.5) * shape;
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
#endif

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

void main() {
  vec2 uv = v_uv;
  if (u_mirror > 0.5) uv.x = 1.0 - uv.x;
  if (u_shake > 0.0) {
    float hx = sin(u_time * 7.4) * 0.55 + sin(u_time * 13.1) * 0.3 + sin(u_time * 21.0) * 0.15;
    float hy = cos(u_time * 6.2) * 0.5 + sin(u_time * 11.7) * 0.35 + cos(u_time * 18.4) * 0.15;
    uv += vec2(hx, hy) * 0.018 * u_shake;
  }
#ifdef EXTRA
  uv = warp(uv);
#endif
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
  vec3 color = sampleLook(uv, u_fx);
#ifdef EXTRA
  color = smearing(color, uv);
#endif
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
  vec3 graded = applyLook(color, u_fx);
  color = mix(color, graded, clamp(u_intensity, 0.0, 1.0));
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
  if (u_glitch > 0.0 && fine > 0.96) color = mix(color, color.brg, u_glitch);
  if (u_fisheye > 0.0) {
    float edge = smoothstep(0.42, 0.78, distance(v_uv, vec2(0.5)));
    color.r = mix(color.r, texture2D(u_tex, uv + vec2(0.006, 0.0)).r, edge * u_fisheye);
    color.b = mix(color.b, texture2D(u_tex, uv - vec2(0.006, 0.0)).b, edge * u_fisheye);
    color *= 1.0 - edge * 0.35 * u_fisheye;
  }
  float dist = distance(v_uv, vec2(0.5));
  float vig = smoothstep(0.28, 0.78, dist) * u_vignette * u_intensity;
  color *= 1.0 - vig;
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
#ifdef EXTRA
  color = coloring(color, uv);
#endif
  if (u_tape > 0.0) {
    // The power going out: colors drain and it dims as it slows.
    color = mix(color, vec3(dot(color, vec3(0.299, 0.587, 0.114))), 0.55 * u_tape);
    color *= 1.0 - (0.14 + 0.3 * smoothstep(0.3, 0.8, dist)) * u_tape;
  }
  gl_FragColor = vec4(color, 1.0);
}
`;

/** These cost twice as much to draw, so their code only runs while one of them is on. */
const EXTRA: EditFxKey[] = [
  "triple",
  "quad",
  "kaleido",
  "wavy",
  "swirl",
  "tunnel",
  "bounce",
  "zoomblur",
  "prism",
  "neon",
  "heat",
  "negative",
  "rainbow",
  "comic",
  "film",
  "burn",
  "cinema",
  "rave",
];

/** The effects the shader does. The other two move or smear whole frames. */
const SHADED = (Object.keys(NO_EDIT_FX) as EditFxKey[]).filter((key) => key !== "motion" && key !== "pulse");

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
  return shader;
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

function incomingFrame(opts: FrameOpts, framed: FrameOpts): FrameOpts {
  return {
    ...framed,
    edit: opts.nextEdit ?? framed.edit,
    mirror: opts.nextMirror ?? framed.mirror,
    zoom: opts.nextZoom ?? framed.zoom,
    next: undefined,
    transition: undefined,
  };
}

export class FxStage {
  private target: HTMLCanvasElement;
  private out: CanvasRenderingContext2D | null;
  private glCanvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private extraProgram: WebGLProgram | null = null;
  private extraReady = false;
  private overlayProgram: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private overlayTexture: WebGLTexture | null = null;
  private textTexture: WebGLTexture | null = null;
  private markTexture: WebGLTexture | null = null;
  private textKey = "";
  private markKey = "";
  private markSprite: HTMLCanvasElement | null = null;
  private spots = new WeakMap<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private overlay: HTMLCanvasElement | null = null;
  private direct = false;
  private prev: HTMLCanvasElement | null = null;
  private hold: HTMLCanvasElement | null = null;
  private black: HTMLCanvasElement | null = null;
  private arriving: HTMLCanvasElement | null = null;
  private shown: EditFx = { ...NO_EDIT_FX };
  private shownIntensity = 0;
  private deck = new TapeDeck();

  constructor(canvas: HTMLCanvasElement, surface: "gl" | "2d" = "gl") {
    this.target = canvas;
    this.glCanvas = canvas;
    this.out = null;
    if (surface === "gl") this.initGl();
    this.direct = surface === "gl" && Boolean(this.gl && this.program && this.texture);
    if (this.direct) {
      this.overlay = document.createElement("canvas");
      this.overlay.width = canvas.width || 720;
      this.overlay.height = canvas.height || 1280;
      return;
    }
    this.out = canvas.getContext("2d");
    this.glCanvas = document.createElement("canvas");
    this.glCanvas.width = canvas.width || 720;
    this.glCanvas.height = canvas.height || 1280;
    this.initGl();
  }

  private initGl() {
    this.gl = null;
    this.program = null;
    this.extraProgram = null;
    this.extraReady = false;
    this.overlayProgram = null;
    this.texture = null;
    this.overlayTexture = null;
    this.textKey = "";
    this.markKey = "";
    const gl = this.glCanvas.getContext("webgl", { preserveDrawingBuffer: true, alpha: false });
    if (!gl) return;
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const program = vs && fs ? gl.createProgram() : null;
    if (!vs || !fs || !program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    this.gl = gl;
    this.program = program;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    // Started now and only checked when it's needed, so the phone can build it in the background.
    const extra = gl.createProgram();
    const extraVs = gl.createShader(gl.VERTEX_SHADER);
    const extraFs = gl.createShader(gl.FRAGMENT_SHADER);
    if (extra && extraVs && extraFs) {
      gl.shaderSource(extraVs, VERT);
      gl.shaderSource(extraFs, `#define EXTRA\n${FRAG}`);
      gl.compileShader(extraVs);
      gl.compileShader(extraFs);
      gl.attachShader(extra, extraVs);
      gl.attachShader(extra, extraFs);
      gl.bindAttribLocation(extra, loc, "a_pos");
      gl.linkProgram(extra);
      this.extraProgram = extra;
    }
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const overlayVs = compile(gl, gl.VERTEX_SHADER, OVERLAY_VERT);
    const overlayFs = compile(gl, gl.FRAGMENT_SHADER, OVERLAY_FRAG);
    const overlayProgram = overlayVs && overlayFs ? gl.createProgram() : null;
    if (overlayVs && overlayFs && overlayProgram) {
      gl.attachShader(overlayProgram, overlayVs);
      gl.attachShader(overlayProgram, overlayFs);
      gl.bindAttribLocation(overlayProgram, loc, "a_pos");
      gl.linkProgram(overlayProgram);
      if (gl.getProgramParameter(overlayProgram, gl.LINK_STATUS)) {
        this.overlayProgram = overlayProgram;
        const layer = () => {
          const texture = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          return texture;
        };
        this.overlayTexture = layer();
        this.textTexture = layer();
        this.markTexture = layer();
      }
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

  private painter() {
    if (this.direct && this.overlay) return this.overlay.getContext("2d");
    return this.out;
  }

  draw(source: Picture, shot: FrameOpts) {
    if (this.glCanvas.width !== this.target.width || this.glCanvas.height !== this.target.height) {
      this.glCanvas.width = this.target.width;
      this.glCanvas.height = this.target.height;
      this.initGl();
    }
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
    const eased = this.ease(opts.edit, opts.instant);
    // This one follows the slowdown itself, not the usual fade.
    if (eased) eased.tape = held ? held.drag : 0;
    const targetIntensity = opts.look.id === "none" ? 0 : opts.intensity;
    if (opts.instant) this.shownIntensity = targetIntensity;
    else {
      this.shownIntensity += (targetIntensity - this.shownIntensity) * 0.18;
      if (Math.abs(targetIntensity - this.shownIntensity) < 0.004) this.shownIntensity = targetIntensity;
    }
    const framed = { ...opts, intensity: this.shownIntensity, edit: eased ?? opts.edit };
    if (this.direct && this.gl && this.program && this.texture) {
      this.drawGl(video, framed);
    } else if (this.gl && this.program && this.texture && this.out) {
      const graded = opts.look.id !== "none" && (framed.intensity > 0.001 || opts.intensity > 0.001);
      const effected = editFxOn(framed.edit ?? NO_EDIT_FX) || editFxOn(opts.edit ?? NO_EDIT_FX);
      if (graded || effected) {
        this.drawGl(video, framed);
        this.out.drawImage(this.glCanvas, 0, 0, this.target.width, this.target.height);
      } else {
        this.drawPixels(video, framed);
      }
    } else {
      this.drawPixels(video, framed);
    }
    if ((framed.edit?.motion ?? 0) > 0.01) {
      if (this.direct) this.trailDirect(framed.edit?.motion ?? 0);
      else if (this.out) this.trail(framed.edit?.motion ?? 0);
    }
    if (opts.transition && opts.transition.style !== "cut") {
      this.paintJoin(video, opts, framed);
    }
    const time = opts.time ?? performance.now() / 1000;
    if (this.direct) {
      if (opts.text?.body.trim() || opts.stickers?.length) this.stampText(opts);
      if (opts.mark?.trim()) this.stampMark(opts.mark.trim(), time);
      return;
    }
    if (this.out && opts.stickers?.length) paintStickers(this.out, opts.stickers, this.target.width, this.target.height, opts.picked);
    if (opts.text?.body.trim()) this.drawText(opts);
    if (opts.mark?.trim() && this.out) this.drawMark(opts.mark.trim(), time);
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
    const changed = this.freshMark(mark);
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
  private freshMark(mark: string) {
    const key = [mark, this.target.width, this.target.height].join("|");
    if (key === this.markKey && this.markSprite) return false;
    this.markKey = key;
    this.markSprite = markImage(mark, this.target.width);
    return true;
  }

  /** Draws a layer over the frame. Pass an image only when it changed: uploads are the slow part. */
  private stamp(texture: WebGLTexture | null, image: HTMLCanvasElement | null, rect = [-1, -1, 2, 2]) {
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
    gl.uniform1i(this.spot(program, "u_tex"), 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
  }

  private paintJoin(video: Picture, opts: FrameOpts, framed: FrameOpts) {
    if (this.direct) {
      this.paintJoinDirect(video, opts, framed);
      return;
    }
    const ctx = this.out;
    if (!ctx || !opts.transition) return;
    if (!this.hold) this.hold = document.createElement("canvas");
    if (this.hold.width !== this.target.width || this.hold.height !== this.target.height) {
      this.hold.width = this.target.width;
      this.hold.height = this.target.height;
    }
    const holdCtx = this.hold.getContext("2d");
    if (!holdCtx) return;
    holdCtx.drawImage(this.target, 0, 0);
    const mode = opts.transition.mode ?? (opts.next ? "join" : "out");
    if (mode === "in") {
      paintTransition(ctx, this.blackFrame(), this.hold, opts.transition.style, opts.transition.progress, this.target.width, this.target.height, opts.transition.dir);
      return;
    }
    if (mode === "join" && (!opts.next || opts.next.readyState < 2)) return;
    let incoming: CanvasImageSource = this.blackFrame();
    if (mode === "join" && opts.next && opts.next.readyState >= 2) {
      const nextFrame = incomingFrame(opts, framed);
      if (this.gl && this.program && this.texture) {
        this.drawGl(opts.next, nextFrame);
        incoming = this.glCanvas;
      } else {
        this.drawPixels(opts.next, nextFrame);
        incoming = this.target;
      }
    }
    paintTransition(ctx, this.hold, incoming, opts.transition.style, opts.transition.progress, this.target.width, this.target.height, opts.transition.dir);
  }

  private paintJoinDirect(video: Picture, opts: FrameOpts, framed: FrameOpts) {
    if (!opts.transition || !this.gl) return;
    if (!this.hold) this.hold = document.createElement("canvas");
    if (this.hold.width !== this.target.width || this.hold.height !== this.target.height) {
      this.hold.width = this.target.width;
      this.hold.height = this.target.height;
    }
    const holdCtx = this.hold.getContext("2d");
    if (!holdCtx) return;
    holdCtx.drawImage(this.target, 0, 0);
    const mode = opts.transition.mode ?? (opts.next ? "join" : "out");
    if (!this.prev) this.prev = document.createElement("canvas");
    if (this.prev.width !== this.target.width || this.prev.height !== this.target.height) {
      this.prev.width = this.target.width;
      this.prev.height = this.target.height;
    }
    const scratchCtx = this.prev.getContext("2d");
    if (!scratchCtx) return;
    if (mode === "in") {
      paintTransition(scratchCtx, this.blackFrame(), this.hold, opts.transition.style, opts.transition.progress, this.target.width, this.target.height, opts.transition.dir);
    } else {
      if (mode === "join" && (!opts.next || opts.next.readyState < 2)) return;
      if (mode === "join" && opts.next && opts.next.readyState >= 2) {
        this.drawGl(opts.next, incomingFrame(opts, framed));
      }
      if (!this.arriving) this.arriving = document.createElement("canvas");
      const incoming = this.arriving;
      if (incoming.width !== this.target.width || incoming.height !== this.target.height) {
        incoming.width = this.target.width;
        incoming.height = this.target.height;
      }
      incoming.getContext("2d")?.drawImage(this.target, 0, 0);
      paintTransition(
        scratchCtx,
        this.hold,
        mode === "join" ? incoming : this.blackFrame(),
        opts.transition.style,
        opts.transition.progress,
        this.target.width,
        this.target.height,
        opts.transition.dir,
      );
    }
    const gl = this.gl;
    gl.viewport(0, 0, this.target.width, this.target.height);
    gl.useProgram(this.program);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.prev);
    gl.uniform2f(this.spot(this.program!, "u_scale"), 1, 1);
    gl.uniform1f(this.spot(this.program!, "u_mirror"), 0);
    gl.uniform1f(this.spot(this.program!, "u_fx"), 0);
    gl.uniform1f(this.spot(this.program!, "u_intensity"), 0);
    gl.uniform1f(this.spot(this.program!, "u_vignette"), 0);
    this.clearEditUniforms(gl, this.program!);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private clearEditUniforms(gl: WebGLRenderingContext, program: WebGLProgram) {
    for (const key of SHADED) gl.uniform1f(this.spot(program, `u_${key}`), 0);
  }

  private blackFrame() {
    if (!this.hold) this.hold = document.createElement("canvas");
    if (!this.black) this.black = document.createElement("canvas");
    if (this.black.width !== this.target.width || this.black.height !== this.target.height) {
      this.black.width = this.target.width;
      this.black.height = this.target.height;
      const ctx = this.black.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, this.black.width, this.black.height);
      }
    }
    return this.black;
  }

  private ease(target?: EditFx, instant?: boolean) {
    if (!target) {
      this.shown = { ...NO_EDIT_FX };
      return undefined;
    }
    if (instant) {
      this.shown = { ...target };
      return this.shown;
    }
    const next = { ...this.shown };
    (Object.keys(NO_EDIT_FX) as (keyof EditFx)[]).forEach((key) => {
      next[key] += (target[key] - next[key]) * 0.16;
      if (Math.abs(target[key] - next[key]) < 0.004) next[key] = target[key];
    });
    this.shown = next;
    return next;
  }

  private trailDirect(amount: number) {
    if (!this.overlay) return;
    if (!this.prev) this.prev = document.createElement("canvas");
    if (this.prev.width !== this.target.width || this.prev.height !== this.target.height) {
      this.prev.width = this.target.width;
      this.prev.height = this.target.height;
    }
    const overlayCtx = this.overlay.getContext("2d");
    const prevCtx = this.prev.getContext("2d");
    if (!overlayCtx || !prevCtx) return;
    if (this.prev.dataset.ready === "1") {
      overlayCtx.clearRect(0, 0, this.overlay.width, this.overlay.height);
      overlayCtx.globalAlpha = 0.18 + amount * 0.45;
      overlayCtx.drawImage(this.prev, 0, 0);
      overlayCtx.globalAlpha = 1;
      this.stamp(this.overlayTexture, this.overlay);
      this.textKey = "";
    }
    prevCtx.drawImage(this.target, 0, 0);
    this.prev.dataset.ready = "1";
  }

  private trail(amount: number) {
    const ctx = this.out;
    if (!ctx) return;
    if (!this.prev) this.prev = document.createElement("canvas");
    if (this.prev.width !== this.target.width || this.prev.height !== this.target.height) {
      this.prev.width = this.target.width;
      this.prev.height = this.target.height;
    }
    const prevCtx = this.prev.getContext("2d");
    if (!prevCtx) return;
    ctx.save();
    ctx.globalAlpha = 0.18 + amount * 0.45;
    ctx.drawImage(this.prev, 0, 0);
    ctx.restore();
    prevCtx.drawImage(this.target, 0, 0);
  }

  private programFor(edit: EditFx) {
    if (!this.extraProgram || !EXTRA.some((key) => edit[key] > 0)) return this.program!;
    if (!this.extraReady) {
      this.extraReady = Boolean(this.gl!.getProgramParameter(this.extraProgram, this.gl!.LINK_STATUS));
      if (!this.extraReady) this.extraProgram = null;
    }
    return this.extraProgram ?? this.program!;
  }

  private drawGl(video: Picture, opts: FrameOpts) {
    const gl = this.gl!;
    const edit = opts.edit ?? NO_EDIT_FX;
    const program = this.programFor(edit);
    gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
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
    gl.uniform1f(this.spot(program, "u_fx"), opts.look.fx);
    gl.uniform1f(this.spot(program, "u_intensity"), opts.look.id === "none" ? 0 : opts.intensity);
    gl.uniform1f(this.spot(program, "u_vignette"), opts.look.vignette);
    gl.uniform1f(this.spot(program, "u_time"), time);
    for (const key of SHADED) gl.uniform1f(this.spot(program, `u_${key}`), edit[key]);
    gl.uniform1i(this.spot(program, "u_tex"), 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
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
    const ctx = this.painter();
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
    this.freshMark(mark);
    const sprite = this.markSprite;
    if (!ctx || !sprite) return;
    const { x, y, size } = markSpot(sprite, this.target.width, this.target.height, time);
    if (size <= 0) return;
    ctx.drawImage(sprite, x - (sprite.width * size) / 2, y - (sprite.height * size) / 2, sprite.width * size, sprite.height * size);
  }
}

const MARK_STAY = 2.6;
/** Left or right, top or bottom. Every move crosses the picture. */
const MARK_CORNERS = [
  [0, 0],
  [1, 1],
  [0, 1],
  [1, 0],
] as const;

/** It sits still in a corner, then pops up in another one. It never slides across. */
function markSpot(sprite: HTMLCanvasElement, width: number, height: number, time: number) {
  const turn = Math.floor(Math.max(0, time) / MARK_STAY);
  const into = Math.max(0, time) - turn * MARK_STAY;
  const [right, bottom] = MARK_CORNERS[turn % MARK_CORNERS.length];
  const left = MARK_STAY - into;
  // Lands a little too big, then settles.
  const p = Math.min(1, into / 0.32) - 1;
  const land = turn === 0 ? 1 : 1 + 2.7 * p * p * p + 1.7 * p * p;
  const size = Math.max(0, Math.min(land, left / 0.1));
  const halfW = sprite.width / 2;
  const halfH = sprite.height / 2;
  // The bottom corners stay above the name and the buttons that sit on a clip in the feed.
  return {
    x: right ? width * (bottom ? 0.83 : 0.96) - halfW : width * 0.035 + halfW,
    y: bottom ? height * 0.8 - halfH : height * 0.06 + halfH,
    size,
  };
}

const MARK_LETTERS =
  "M0 2h8v21H0zm21 0h8v21h-8zM0 23h29v11H0zM37 2h8v32h-8zM45 2h18v8H45zm10 8h8v16h-8zM45 26h18v8H45zM72 2h8v32h-8zM80 2h24v8H80zm16 14h8v18h-8zM88 16h16v6H88zM80 26h16v8H80z";

/** The UDG letters like a cheap photocopied flyer: crooked, the colors printed out of line, ink missing. */
function markImage(mark: string, width: number) {
  const unit = (width * 0.15) / 104;
  const small = Math.max(10, Math.round(width * 0.024));
  const font = `700 ${small}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  const paper = document.createElement("canvas");
  const ink = paper.getContext("2d");
  if (!ink) return null;
  ink.font = font;
  const nameW = ink.measureText(mark).width;
  const pad = Math.ceil(width * 0.014);
  const wide = Math.max(104 * unit, nameW + small * 0.7);
  const tall = 36 * unit + small * 1.55;
  paper.width = Math.ceil(wide + pad * 2);
  paper.height = Math.ceil(tall + pad * 2);
  const letters = new Path2D(MARK_LETTERS);
  const print = (color: string, dx: number, dy: number) => {
    ink.save();
    ink.translate(pad + dx, pad + dy);
    ink.scale(unit, unit);
    ink.fillStyle = color;
    ink.fill(letters);
    ink.restore();
  };
  const slip = Math.max(1, width * 0.0032);
  print("#ff3b30", slip, slip * 0.7);
  print("#64d2ff", -slip, -slip * 0.5);
  print("#fff", 0, 0);
  // The name sits on a strip of black tape.
  const top = pad + 36 * unit + small * 0.2;
  ink.fillStyle = "rgba(0,0,0,.82)";
  ink.fillRect(pad, top, nameW + small * 0.7, small * 1.3);
  ink.font = font;
  ink.textBaseline = "middle";
  ink.fillStyle = "#fff";
  ink.fillText(mark, pad + small * 0.35, top + small * 0.68);
  // Bald spots in the ink, always the same ones so it doesn't flicker.
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ink.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 90; i += 1) {
    const dot = unit * (0.35 + next() * 1.1);
    ink.fillRect(pad + next() * 104 * unit, pad + next() * 34 * unit, dot * (1 + next() * 2), dot);
  }
  const sprite = document.createElement("canvas");
  const tilt = -0.07;
  sprite.width = Math.ceil(paper.width * Math.cos(tilt) + paper.height * Math.abs(Math.sin(tilt)));
  sprite.height = Math.ceil(paper.height * Math.cos(tilt) + paper.width * Math.abs(Math.sin(tilt)));
  const ctx = sprite.getContext("2d");
  if (!ctx) return null;
  ctx.translate(sprite.width / 2, sprite.height / 2);
  ctx.rotate(tilt);
  // Dark edge, so it can be read on a bright video.
  ctx.shadowColor = "rgba(0,0,0,.75)";
  ctx.shadowBlur = Math.max(2, width * 0.005);
  ctx.drawImage(paper, -paper.width / 2, -paper.height / 2);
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
