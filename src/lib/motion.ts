/** True for people who turned motion off on their phone. */
export function calm() {
  return typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
