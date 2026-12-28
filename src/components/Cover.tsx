import { BEAT_MOODS } from "@/lib/types";

const PAINT = ["#ff4d8d", "#bf5af2", "#64d2ff", "#ff9f0a", "#32d74b", "#ffd60a", "#ff6b4a", "#0a84ff"];

const MOOD_COLOR: Record<(typeof BEAT_MOODS)[number], string> = {
  dark: "#bf5af2",
  chill: "#64d2ff",
  hype: "#ff3b30",
  sad: "#0a84ff",
  bounce: "#ff9f0a",
  dreamy: "#ff4d8d",
  hard: "#ffd60a",
};

function mix(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

export function moodColor(mood: string) {
  return MOOD_COLOR[mood as keyof typeof MOOD_COLOR] ?? "#8a8a8a";
}

/** A banner for people who have none. The same person always gets the same one. */
export function coverStyle(seed: string): React.CSSProperties {
  const n = mix(seed);
  const one = PAINT[n % PAINT.length];
  const rest = PAINT.filter((color) => color !== one);
  return {
    ["--one" as string]: one,
    ["--two" as string]: rest[(n >>> 5) % rest.length],
    ["--lean" as string]: `${(n >>> 9) % 360}deg`,
    ["--spot" as string]: `${20 + ((n >>> 3) % 60)}% ${15 + ((n >>> 7) % 60)}%`,
  };
}

/** A song's cover. Without a picture it gets its own colors, with its own bars across them. */
export function Art({ src, seed, alt = "", eager = false }: { src?: string; seed: string; alt?: string; eager?: boolean }) {
  return src ? (
    <img src={src} alt={alt} loading={eager ? undefined : "lazy"} decoding="async" className="song-art" />
  ) : (
    <span className="song-art cover-wide made-up" style={coverStyle(seed)} aria-hidden>
      <i style={waveMask(seed)} />
    </span>
  );
}

const BARS = 46;

/** Bars to fill as a track plays, as one picture. Dozens of little boxes per card made long lists heavy. */
export function waveMask(seed: string): React.CSSProperties {
  let h = mix(seed);
  let bars = "";
  for (let i = 0; i < BARS; i += 1) {
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    // Quieter at the ends, like a real one.
    const swell = 0.45 + 0.55 * Math.sin((Math.PI * (i + 1.5)) / (BARS + 2));
    const tall = Math.round(6 + swell * (0.3 + ((h >>> 8) % 1000) / 1430) * 34);
    bars += `<rect x='${i * 5}' y='${(40 - tall) / 2}' width='3' height='${tall}' rx='1.5'/>`;
  }
  const url = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${BARS * 5 - 2} 40' preserveAspectRatio='none'>${bars}</svg>`,
  )}")`;
  return { maskImage: url, WebkitMaskImage: url };
}
