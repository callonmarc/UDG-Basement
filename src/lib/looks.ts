export type LookId =
  | "none"
  | "night"
  | "warm"
  | "cold"
  | "mono"
  | "fade"
  | "punch"
  | "basement"
  | "glow"
  | "noir"
  | "dream"
  | "vhs";

export type Look = {
  id: LookId;
  label: string;
  filter: string;
  vignette: number;
  fx: number;
};

export const LOOKS: Look[] = [
  { id: "none", label: "raw", filter: "none", vignette: 0, fx: 0 },
  { id: "night", label: "night", filter: "contrast(1.18) brightness(0.92) saturate(0.85)", vignette: 0.42, fx: 1 },
  { id: "warm", label: "warm", filter: "sepia(0.28) saturate(1.2) contrast(1.05)", vignette: 0.14, fx: 2 },
  { id: "cold", label: "cold", filter: "saturate(0.9) hue-rotate(12deg) contrast(1.08)", vignette: 0.2, fx: 3 },
  { id: "mono", label: "mono", filter: "grayscale(1) contrast(1.12)", vignette: 0.24, fx: 4 },
  { id: "fade", label: "fade", filter: "contrast(0.88) brightness(1.08) saturate(0.75)", vignette: 0.1, fx: 5 },
  { id: "punch", label: "punch", filter: "contrast(1.22) saturate(1.28)", vignette: 0.12, fx: 6 },
  { id: "basement", label: "basement", filter: "contrast(1.15) brightness(0.88) saturate(0.7)", vignette: 0.5, fx: 7 },
  { id: "glow", label: "glow", filter: "brightness(1.12) contrast(1.05) saturate(1.1)", vignette: 0.08, fx: 8 },
  { id: "noir", label: "noir", filter: "grayscale(1) contrast(1.45) brightness(0.92)", vignette: 0.4, fx: 9 },
  { id: "dream", label: "dream", filter: "contrast(0.9) brightness(1.1) saturate(0.8)", vignette: 0.16, fx: 10 },
  { id: "vhs", label: "vhs", filter: "contrast(1.1) saturate(1.15)", vignette: 0.28, fx: 11 },
];

export function lookById(id: string): Look {
  return LOOKS.find((look) => look.id === id) ?? LOOKS[0];
}
