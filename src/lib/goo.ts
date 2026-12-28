type Drop = { x: number; y: number; r: number };

const at = ({ x, y }: { x: number; y: number }, angle: number, far: number) => ({ x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far });
const n = (value: number) => value.toFixed(1);

const circle = ({ x, y, r }: Drop) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0`;

/** The stretched bit between two drops that are still stuck together. Nothing once they're `reach` apart. */
function neck(a: Drop, b: Drop, reach: number) {
  const far = Math.hypot(b.x - a.x, b.y - a.y);
  if (far >= a.r + b.r + reach || far <= Math.abs(a.r - b.r) + 0.01) return "";
  const touching = far < a.r + b.r;
  const u1 = touching ? Math.acos((a.r ** 2 + far ** 2 - b.r ** 2) / (2 * a.r * far)) : 0;
  const u2 = touching ? Math.acos((b.r ** 2 + far ** 2 - a.r ** 2) / (2 * b.r * far)) : 0;
  const way = Math.atan2(b.y - a.y, b.x - a.x);
  const open = Math.acos((a.r - b.r) / far);
  // Thinner the further they've pulled apart.
  const thick = 0.5 * (touching ? 1 : 1 - (far - a.r - b.r) / reach);
  const a1 = way + u1 + (open - u1) * thick;
  const a2 = way - u1 - (open - u1) * thick;
  const b1 = way + Math.PI - u2 - (Math.PI - u2 - open) * thick;
  const b2 = way - Math.PI + u2 + (Math.PI - u2 - open) * thick;
  const [p1, p2, p3, p4] = [at(a, a1, a.r), at(b, b1, b.r), at(b, b2, b.r), at(a, a2, a.r)];
  const bend = Math.min(thick * 2.4, Math.hypot(p1.x - p2.x, p1.y - p2.y) / (a.r + b.r)) * Math.min(1, (far * 2) / (a.r + b.r));
  const half = Math.PI / 2;
  const [h1, h2, h3, h4] = [at(p1, a1 - half, a.r * bend), at(p2, b1 + half, b.r * bend), at(p3, b2 - half, b.r * bend), at(p4, a2 + half, a.r * bend)];
  return `M${n(p1.x)} ${n(p1.y)}C${n(h1.x)} ${n(h1.y)} ${n(h2.x)} ${n(h2.y)} ${n(p2.x)} ${n(p2.y)}L${n(p3.x)} ${n(p3.y)}C${n(h3.x)} ${n(h3.y)} ${n(h4.x)} ${n(h4.y)} ${n(p4.x)} ${n(p4.y)}Z`;
}

/** The outline of a row of drops that melt into the one next to them. */
export function gooPath(drops: Drop[], reach: number) {
  return drops.map((drop, i) => circle(drop) + (i ? neck(drops[i - 1], drop, reach) : "")).join("");
}
