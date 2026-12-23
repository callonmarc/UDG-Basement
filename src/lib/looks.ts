export type LookId =
  | "none"
  | "night"
  | "warm"
  | "cold"
  | "mono"
  | "fade"
  | "punch"
  | "basement";

export type Look = {
  id: LookId;
  label: string;
  filter: string;
  vignette: number;
};

export const LOOKS: Look[] = [
  { id: "none", label: "raw", filter: "none", vignette: 0 },
  { id: "night", label: "night", filter: "contrast(1.18) brightness(0.92) saturate(0.85)", vignette: 0.35 },
  { id: "warm", label: "warm", filter: "sepia(0.28) saturate(1.2) contrast(1.05)", vignette: 0.12 },
  { id: "cold", label: "cold", filter: "saturate(0.9) hue-rotate(12deg) contrast(1.08)", vignette: 0.18 },
  { id: "mono", label: "mono", filter: "grayscale(1) contrast(1.12)", vignette: 0.22 },
  { id: "fade", label: "fade", filter: "contrast(0.88) brightness(1.08) saturate(0.75)", vignette: 0.08 },
  { id: "punch", label: "punch", filter: "contrast(1.22) saturate(1.28)", vignette: 0.1 },
  { id: "basement", label: "basement", filter: "contrast(1.15) brightness(0.88) saturate(0.7)", vignette: 0.45 },
];

export function lookById(id: string): Look {
  return LOOKS.find((look) => look.id === id) ?? LOOKS[0];
}

export function mixFilter(look: Look, intensity: number): string {
  if (look.id === "none" || intensity <= 0) return "none";
  const t = Math.min(1, Math.max(0, intensity));
  if (t >= 0.98) return look.filter;
  return look.filter;
}
