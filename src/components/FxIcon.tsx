import type { ReactNode } from "react";
import type { EditFxKey } from "@/lib/fx";
import type { TransitionKey } from "@/lib/transitions";

/*
 * One face, put through every effect. Drawn by hand, so each one reads at the size of a fingertip.
 */

const Y = "#ffd60a";
const K = "#0b0b0b";
const PINK = "#ff4d8d";
const CYAN = "#64d2ff";
const RED = "#ff3b30";
const GREEN = "#32d74b";
const ORANGE = "#ff9f0a";
const VIOLET = "#bf5af2";
const W = "#fff";

function Eyes({ ink = K }: { ink?: string }) {
  return (
    <>
      <ellipse cx="8.8" cy="9.6" rx="1.25" ry="2.2" fill={ink} />
      <ellipse cx="15.2" cy="9.6" rx="1.25" ry="2.2" fill={ink} />
    </>
  );
}

function Smile({ ink = K }: { ink?: string }) {
  return <path d="M6.2 13.8c1 3.4 3.200 5 5.800 5s4.800-1.600 5.800-5" fill="none" stroke={ink} strokeWidth="1.6" strokeLinecap="round" />;
}

function Head({ skin = Y }: { skin?: string }) {
  return <circle cx="12" cy="12" r="10" fill={skin} />;
}

function Face({ skin, ink, ...rest }: { skin?: string; ink?: string } & React.SVGProps<SVGGElement>) {
  return (
    <g {...rest}>
      <Head skin={skin} />
      <Eyes ink={ink} />
      <Smile ink={ink} />
    </g>
  );
}

/** Part of the face, moved somewhere else. */
function Cut({ x = 0, y = 0, w = 24, h = 24, dx = 0, dy = 0, children }: { x?: number; y?: number; w?: number; h?: number; dx?: number; dy?: number; children?: ReactNode }) {
  return (
    <svg x={x + dx} y={y + dy} width={w} height={h} viewBox={`${x} ${y} ${w} ${h}`}>
      {children ?? <Face />}
    </svg>
  );
}

const small = (x: number, y: number, size: number) => `translate(${x} ${y}) scale(${size / 24})`;
const round = (count: number, draw: (turn: number, i: number) => ReactNode) => Array.from({ length: count }, (_, i) => draw((360 / count) * i, i));

type Extra = "ramp" | "reverse" | "freeze";

const FX: Record<EditFxKey | Extra, ReactNode> = {
  vhs: (
    <>
      <Cut h={8} />
      <Cut y={8} h={3} dx={3} />
      <Cut y={11} h={7} />
      <Cut y={18} h={4} dx={-3} />
      <path d="M0 8.200h24M0 18h24" stroke={W} strokeWidth=".9" />
    </>
  ),
  film: (
    <>
      <rect x="1" width="22" height="24" rx="2" fill="#cfc6b4" />
      <path d="M3.200 2v20M20.800 2v20" stroke={K} strokeWidth="2" strokeDasharray="2.200 1.800" />
      <Face skin="#8b8172" transform={small(5.2, 5.2, 13.6)} />
    </>
  ),
  burn: (
    <>
      <Face />
      <path d="M24 0H9c3 1.500 2 4 5 5s2.500 4 5 5.500S20 15 24 17Z" fill={ORANGE} />
      <path d="M24 0H13c2 1.200 1.500 3 4 4s2 3.500 4 4.500 1 3 3 4Z" fill="#fff3d0" />
    </>
  ),
  grain: (
    <>
      <Face />
      {[[5, 7], [12, 4], [18, 7], [4, 13], [12, 11], [20, 13], [8, 20], [15, 21], [12, 15], [17, 17], [6, 17], [10, 7], [15, 5]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1.200" height="1.200" fill={K} />
      ))}
      {[[1, 3], [22, 4], [2, 21], [21, 20]].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1.300" height="1.300" fill={Y} />
      ))}
    </>
  ),
  tape: (
    <>
      <Head />
      {[8, 16].map((x) => (
        <g key={x}>
          <circle cx={x} cy="10" r="3" fill={K} />
          <circle cx={x} cy="10" r="1" fill={Y} />
        </g>
      ))}
      <path d="M8 17.500h8" stroke={K} strokeWidth="1.800" strokeLinecap="round" />
    </>
  ),
  comic: (
    <>
      <path d="m12 0 2.600 3.600L18.500 1l.4 4.500 4.700-.3-2.300 4L24 12l-3.400 2.300 2.300 4-4.500-.3-.5 4.700-3.800-2.500L12 24l-2.400-3.800L5.800 22.700l-.4-4.700-4.600.3 2.300-4L0 12l3-2.700L.8 5.200l4.600.3L5.700 1l3.900 2.600Z" fill={RED} />
      <Face transform={small(3.8, 3.8, 16.4)} />
    </>
  ),
  pixel: (
    <>
      <path d="M7 1h10v2h3v3h2v12h-2v3h-3v2H7v-2H4v-3H2V6h2V3h3Z" fill={Y} />
      <path d="M7 7h3v4H7zM14 7h3v4h-3zM6 14h2v2H6zM8 16h8v2H8zM16 14h2v2h-2z" fill={K} />
    </>
  ),
  cinema: (
    <>
      <rect y="4.500" width="24" height="15" fill={CYAN} />
      <Cut y={4.5} h={15} />
      <path d="M0 0h24v4.500H0zM0 19.500h24V24H0z" fill="#333" />
    </>
  ),
  glitch: (
    <>
      <Cut h={6.5} dx={2} />
      <Cut y={6.5} h={4.500} dx={-3} />
      <Cut y={11} h={4} dx={3} />
      <Cut y={15} h={9} dx={-1} />
      <path d="M0 6.500h7v2H0zM17 13.500h7v1.800h-7z" fill={PINK} />
      <path d="M19 8h5v1.500h-5zM1 17h4v1.500H1z" fill={CYAN} />
    </>
  ),
  rgb: (
    <g style={{ isolation: "isolate" }}>
      <circle cx="9.500" cy="12" r="9" fill="#f00" />
      <circle cx="12" cy="12" r="9" fill="#0f0" style={{ mixBlendMode: "screen" }} />
      <circle cx="14.500" cy="12" r="9" fill="#00f" style={{ mixBlendMode: "screen" }} />
      <Eyes />
      <Smile />
    </g>
  ),
  shake: (
    <>
      <g transform="rotate(-14 12 12)">
        <Face transform={small(3, 3, 18)} />
      </g>
      <path d="M2.500 6C.8 9 .8 14 2.500 17M21.500 7c1.700 3 1.700 8 0 11" stroke={W} strokeWidth="1.500" fill="none" strokeLinecap="round" />
    </>
  ),
  wavy: (
    <>
      <path d="M7 2.500c3-2 6 0 9 .5s4.500 3 4 6 2.500 4 1.500 7-4 3-6 5-5 1.500-7.500.3S3.500 19.500 3 17s-2-4-1-7 2-5.500 5-7.500Z" fill={Y} />
      <path d="M8 6.500c1.200 1.200-1 2.300.2 4M15 6.500c1.200 1.200-1 2.300.2 4M5.500 15.500c1.500-1.800 2.500 1.800 4.300 0s2.500 1.800 4.300 0 2.500 1.800 4 0" stroke={K} strokeWidth="1.700" fill="none" strokeLinecap="round" />
    </>
  ),
  echo: (
    <>
      <Head skin="#4d4003" />
      <g transform={small(0, 5, 14)} opacity=".4"><Head /></g>
      <g transform={small(3, 4, 16)} opacity=".65"><Head skin={ORANGE} /></g>
      <Face transform={small(7, 3.5, 17)} />
    </>
  ),
  motion: (
    <>
      <path d="M0 7h9M0 11h7M0 15h7M1.500 19H10" stroke={Y} strokeWidth="1.800" strokeLinecap="round" />
      <Face transform={small(6.5, 3.5, 17)} />
    </>
  ),
  fisheye: (
    <>
      <Head />
      <ellipse cx="8" cy="9.500" rx="3.400" ry="4.600" fill={W} />
      <ellipse cx="16" cy="9.500" rx="3.400" ry="4.600" fill={W} />
      <circle cx="9" cy="10" r="1.700" fill={K} />
      <circle cx="15" cy="10" r="1.700" fill={K} />
      <path d="M8 17c2.500 1.800 5.500 1.800 8 0" stroke={K} strokeWidth="1.600" fill="none" strokeLinecap="round" />
    </>
  ),
  zoomblur: (
    <>
      {round(12, (turn, i) => (
        <path key={turn} d={i % 2 ? "M12 0v3.500" : "M12 0v5"} stroke={W} strokeWidth="1.300" transform={`rotate(${turn} 12 12)`} />
      ))}
      <Face transform={small(5.5, 5.5, 13)} />
    </>
  ),
  prism: (
    <>
      <path d="M12 2 22 20H2Z" fill={W} />
      <path d="M14 11.500h10v2H15z" fill={RED} />
      <path d="M15 13.500h9v2h-8z" fill={Y} />
      <path d="M16 15.500h8v2h-7z" fill={CYAN} />
      <ellipse cx="9.800" cy="12.300" rx=".9" ry="1.600" fill={K} />
      <ellipse cx="13" cy="12.300" rx=".9" ry="1.600" fill={K} />
      <path d="M8 16c1.600 1.700 4.800 1.700 6.400 0" stroke={K} strokeWidth="1.300" fill="none" strokeLinecap="round" />
    </>
  ),
  kaleido: (
    <>
      {round(6, (turn, i) => (
        <g key={turn} transform={`rotate(${turn} 12 12)`}>
          <path d="M12 12 7.800 3a4.400 4.400 0 0 1 8.400 0Z" fill={[Y, PINK, CYAN][i % 3]} />
          <circle cx="10.700" cy="4.600" r=".8" fill={K} />
          <circle cx="13.300" cy="4.600" r=".8" fill={K} />
        </g>
      ))}
    </>
  ),
  swirl: (
    <>
      <Head />
      {[7.6, 16.4].map((x) => (
        <path key={x} d={`M${x} 9.500a.8.8 0 1 1 .8.8 1.900 1.900 0 1 1 1.900-1.900 3 3 0 1 1-3 3`} transform={`rotate(20 ${x} 9.500)`} stroke={K} strokeWidth="1.100" fill="none" />
      ))}
      <path d="M8 17c1.400-1.800 2.600 1.600 4 0s2.600 1.600 4 0" stroke={K} strokeWidth="1.500" fill="none" strokeLinecap="round" />
    </>
  ),
  tunnel: (
    <>
      <rect x="1" y="1" width="22" height="22" fill={Y} />
      <rect x="4" y="4" width="16" height="16" fill={K} />
      <rect x="6.500" y="6.500" width="11" height="11" fill={PINK} />
      <rect x="8.500" y="8.500" width="7" height="7" fill={K} />
      <Face transform={small(9.3, 9.3, 5.4)} />
    </>
  ),
  pulse: (
    <>
      <circle cx="12" cy="12" r="11.200" fill="none" stroke={Y} strokeWidth="1" opacity=".45" />
      <circle cx="12" cy="12" r="9" fill="none" stroke={Y} strokeWidth="1.400" opacity=".8" />
      <Face transform={small(4.8, 4.8, 14.4)} />
    </>
  ),
  bounce: (
    <>
      <path d="M4 22h16" stroke={W} strokeWidth="1.800" strokeLinecap="round" />
      <g transform="translate(0 8) scale(1 .58)">
        <Face />
      </g>
      <path d="M6 5.500 4.500 2.500M12 4.500V1M18 5.500l1.500-3" stroke={W} strokeWidth="1.500" strokeLinecap="round" />
    </>
  ),
  triple: (
    <>
      {[0.5, 8.5, 16.5].map((y, i) => (
        <g key={y}>
          <rect x="1" y={y} width="22" height="7" fill={[Y, PINK, CYAN][i]} />
          <Cut y={6} h={7} dy={y - 6}>
            <Eyes />
          </Cut>
        </g>
      ))}
    </>
  ),
  quad: (
    <>
      <Face transform={small(0.5, 0.5, 11)} />
      <Face skin={PINK} transform={small(12.5, 0.5, 11)} />
      <Face skin={CYAN} transform={small(0.5, 12.5, 11)} />
      <Face skin={GREEN} transform={small(12.5, 12.5, 11)} />
    </>
  ),
  fold: (
    <>
      <Cut x={2} w={9.200} dx={-1.500} />
      <g transform="translate(24 0) scale(-1 1)">
        <Cut x={2} w={9.200} dx={-1.500}>
          <Face skin={W} />
        </Cut>
      </g>
      <path d="M12 0v24" stroke={W} strokeWidth="1" strokeDasharray="2 1.500" />
    </>
  ),
  strobe: (
    <>
      <Cut w={12} />
      <Cut x={12} w={12}>
        <rect x="12" width="12" height="24" fill={W} />
        <Face skin={K} ink={W} />
      </Cut>
    </>
  ),
  rave: (
    <>
      <Head />
      <path d="M2.500 7.500h19v2.500a4 4 0 0 1-7.800 1h-3.400a4 4 0 0 1-7.800-1Z" fill={K} />
      <path d="M4.500 9h4.500l-3 3a2.500 2.500 0 0 1-1.500-2Z" fill={PINK} />
      <path d="M15 9h4.500v1a2.500 2.500 0 0 1-2 2.300L15 10.500Z" fill={CYAN} />
      <path d="M8 16.500c2 2.200 6 2.200 8 0" stroke={K} strokeWidth="1.600" fill="none" strokeLinecap="round" />
    </>
  ),
  flash: (
    <>
      {round(8, (turn) => (
        <path key={turn} d="M12 12 9.800 0h4.400Z" fill={W} transform={`rotate(${turn} 12 12)`} />
      ))}
      <Face transform={small(5, 5, 14)} />
    </>
  ),
  leak: (
    <>
      <Face />
      <path d="M0 0h9L4 24H0Z" fill={RED} opacity=".85" />
      <path d="M9 0h5L9 24H4Z" fill={ORANGE} opacity=".85" />
    </>
  ),
  spot: (
    <>
      <path d="M9.500 0h5L22 24H2Z" fill="#fff6c9" />
      <Face transform={small(5.2, 9, 13.6)} />
    </>
  ),
  neon: (
    <g fill="none" strokeLinecap="round">
      <circle cx="12" cy="12" r="10" stroke={PINK} strokeWidth="2" />
      <path d="M8.800 8v3.200M15.200 8v3.200" stroke={CYAN} strokeWidth="2" />
      <path d="M6.800 14.500c1 2.600 3 3.700 5.200 3.700s4.200-1.100 5.200-3.700" stroke={CYAN} strokeWidth="2" />
    </g>
  ),
  negative: (
    <>
      <rect width="24" height="24" fill={W} />
      <Face skin={K} ink={W} />
    </>
  ),
  heat: (
    <>
      <circle cx="12" cy="12" r="11" fill="#4a00b8" />
      <circle cx="12" cy="12" r="9" fill={PINK} />
      <circle cx="12" cy="12" r="6.800" fill={ORANGE} />
      <circle cx="12" cy="12" r="4.600" fill={Y} />
      <Eyes />
      <Smile />
    </>
  ),
  rainbow: (
    <>
      {[RED, ORANGE, Y, GREEN, CYAN, VIOLET].map((skin, i) => (
        <Cut key={skin} y={2 + i * 3.340} h={3.400}>
          <Head skin={skin} />
        </Cut>
      ))}
      <Eyes />
      <Smile />
    </>
  ),
  duo: <Face skin={PINK} ink={CYAN} />,
  night: (
    <>
      <Face skin={GREEN} transform={small(4, 4, 16)} />
      <path d="M1 7V1h6M17 1h6v6M23 17v6h-6M7 23H1v-6" stroke={GREEN} strokeWidth="1.700" fill="none" />
    </>
  ),
  ramp: (
    <>
      <Head />
      <path d="M5.500 7.500 11 10l-5.500 2.500M18.500 7.500 13 10l5.500 2.500" stroke={K} strokeWidth="1.700" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 15.500h8v1.200a2.500 2.500 0 0 1-2.500 2.500h-3A2.500 2.500 0 0 1 8 16.700Z" fill={K} />
    </>
  ),
  reverse: (
    <>
      <Head />
      <path d="M11 5.500v8L4.500 9.500ZM19 5.500v8l-6.500-4Z" fill={K} />
      <Smile />
    </>
  ),
  freeze: (
    <>
      <Face skin={CYAN} />
      <path d="M2 9C3 4 7 1.500 12 1.500S21 4 22 9l-2 4-1.500-4-2 3-1.700-4L12 13 9.500 8l-2 4.500L5.500 9 4 12Z" fill={W} />
      <Eyes />
    </>
  ),
};

const A = <rect x="1" y="3" width="22" height="18" fill={Y} />;
const B = <rect x="1" y="3" width="22" height="18" fill={PINK} />;

const CUTS: Record<TransitionKey, ReactNode> = {
  cut: (
    <>
      <path d="M1 3h9.500v18H1z" fill={Y} />
      <path d="M13.500 3H23v18h-9.500z" fill={PINK} />
    </>
  ),
  fade: (
    <>
      {A}
      <path d="M8 3h5v18H8z" fill={PINK} opacity=".35" />
      <path d="M13 3h5v18h-5z" fill={PINK} opacity=".7" />
      <path d="M18 3h5v18h-5z" fill={PINK} />
    </>
  ),
  flash: (
    <>
      <Cut w={12}>{A}</Cut>
      <Cut x={12} w={12}>{B}</Cut>
      <path d="m12 0 2.200 7.500L20 5l-3.200 5.500L23 12l-6.200 1.500L20 19l-5.800-2.500L12 24l-2.200-7.500L4 19l3.200-5.500L1 12l6.200-1.500L4 5l5.800 2.500Z" fill={W} />
    </>
  ),
  wipe: (
    <>
      {A}
      <path d="M15 3h8v18H8Z" fill={PINK} />
    </>
  ),
  slide: (
    <>
      <path d="M1 3h8v18H1z" fill={Y} />
      <path d="M11 3h12v18H11z" fill={PINK} />
      <path d="m19 8-4 4 4 4" stroke={K} strokeWidth="2" fill="none" />
    </>
  ),
  zoom: (
    <>
      {A}
      <path d="M7 8h10v8H7z" fill={PINK} />
      <path d="m7 8-4-3.500M17 8l4-3.500M7 16l-4 3.500M17 16l4 3.500" stroke={K} strokeWidth="1.200" />
    </>
  ),
  blur: (
    <>
      <circle cx="8" cy="12" r="7.500" fill={Y} opacity=".4" />
      <circle cx="8" cy="12" r="4.500" fill={Y} />
      <circle cx="16" cy="12" r="7.500" fill={PINK} opacity=".4" />
      <circle cx="16" cy="12" r="4.500" fill={PINK} />
    </>
  ),
  whip: (
    <>
      <path d="M1 3h10v3.200H1zM1 10.400h8v3.200H1zM1 17.800h11V21H1z" fill={Y} />
      <path d="M13 3h10v3.200H13zM11 10.400h12v3.200H11zM14 17.800h9V21h-9z" fill={PINK} />
    </>
  ),
  spin: (
    <>
      <path d="M5 5h14v14H5z" fill={Y} />
      <path d="M5 5h14v14H5z" fill={PINK} transform="rotate(45 12 12) scale(.72) translate(4.700 4.700)" />
    </>
  ),
  iris: (
    <>
      {A}
      <circle cx="12" cy="12" r="6" fill={PINK} />
    </>
  ),
  split: (
    <>
      {B}
      <path d="M1 3h6v18H1zM17 3h6v18h-6z" fill={Y} />
      <path d="M7 3v18M17 3v18" stroke={K} strokeWidth="1.200" />
    </>
  ),
  dip: (
    <>
      <path d="M1 3h7v18H1z" fill={Y} />
      <path d="M8 3h8v18H8z" fill="#3a3a3a" />
      <path d="M16 3h7v18h-7z" fill={PINK} />
    </>
  ),
  white: (
    <>
      <path d="M1 3h7v18H1z" fill={Y} />
      <path d="M8 3h8v18H8z" fill={W} />
      <path d="M16 3h7v18h-7z" fill={PINK} />
    </>
  ),
  punch: (
    <>
      {A}
      <path d="M5 6h14v12H5z" fill={PINK} />
      <path d="M8.500 9h7v6h-7z" fill={Y} />
    </>
  ),
};

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg className="fx-icon" viewBox="0 0 24 24" aria-hidden>
      {children}
    </svg>
  );
}

export function FxIcon({ of }: { of: EditFxKey | Extra }) {
  return <Icon>{FX[of]}</Icon>;
}

export function CutIcon({ of }: { of: TransitionKey }) {
  return <Icon>{CUTS[of]}</Icon>;
}
