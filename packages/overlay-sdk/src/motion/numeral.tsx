import type { CSSProperties } from 'react';
import { DOT_DIGITS } from './dotDigits';
import { clamp, ease } from './ease';

/**
 * The big dot-matrix numeral of the part title and end card (the kit's `dotsIn`). Each dot
 * scales up on a diagonal wave, lands a touch over size (the settle ease, one of the two
 * overshoots the guideline allows) and settles; it flashes a lighter blue as it lands.
 */

/** Rows of the numeral grid; one cell is 10 units in its viewBox. */
export const NUMERAL_ROWS = 29;
const CELL = 10;
const RADIUS = 3.7;
/** Empty columns between two digits. */
const DIGIT_GAP = 2;
/** The dot colour while it lands (the kit's `#3D8BFF`), before it turns the accent. */
export const DOT_FRESH = '#3D8BFF';

export const NUMERAL_TIMING = {
  /** Each dot scales in over 0.42 s with the settle ease. */
  pop: 0.42,
  /** It fades in over 0.12 s and shows the fresh colour for 0.28 s. */
  fade: 0.12,
  fresh: 0.28,
  /** The wave crosses the numeral in 0.5 s left to right, 0.22 s top to bottom, ±0.07 s jitter. */
  waveX: 0.5,
  waveY: 0.22,
  jitter: 0.07,
  /** On the way out, right-hand dots leave first, 0.22 s across, each over 0.3 s. */
  outWave: 0.22,
  out: 0.3,
} as const;

export interface Dot {
  x: number;
  y: number;
}

/** The dots of a part number, always two digits ("04"), in grid cells. */
export function numeralDots(n: number): { dots: Dot[]; cols: number } {
  const text = String(Math.max(0, Math.min(99, Math.round(n)))).padStart(2, '0');
  const dots: Dot[] = [];
  let x0 = 0;
  for (const ch of text) {
    const rows = DOT_DIGITS[ch]!;
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === '#') dots.push({ x: x0 + x, y });
    });
    x0 += (rows[0]?.length ?? 0) + DIGIT_GAP;
  }
  return { dots, cols: x0 - DIGIT_GAP };
}

/** A fixed pseudo-random 0..1 per dot (the kit's hash), so the jitter is the same every frame. */
function jitter(x: number, y: number): number {
  const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return h - Math.floor(h);
}

/** One dot at time `t`: its scale, opacity, and whether it still shows the fresh colour. */
export function dotAt(
  d: Dot,
  cols: number,
  t: number,
  at: number,
  outAt: number,
): { scale: number; opacity: number; fresh: boolean } {
  const T = NUMERAL_TIMING;
  const delay = (d.x / cols) * T.waveX + (d.y / NUMERAL_ROWS) * T.waveY + jitter(d.x, d.y) * T.jitter;
  const leave = (1 - d.x / cols) * T.outWave;
  const u = t - at - delay;
  const k = ease.settle(clamp(u / T.pop));
  const o = ease.exit(clamp((t - outAt - leave) / T.out));
  return { scale: Math.max(0, k * (1 - o)), opacity: clamp(u / T.fade) * (1 - o), fresh: u < T.fresh };
}

export interface DotNumeralProps {
  n: number;
  t: number;
  /** When the wave starts. */
  at: number;
  /** When the dots start to leave; omit to stay. */
  outAt?: number;
  /** Height in px (the width follows the digits). */
  height: number;
  color: string;
  style?: CSSProperties;
}

/** The numeral's width in px for a height, so a title can stop 64 px before it. */
export function numeralWidth(n: number, height: number): number {
  return (numeralDots(n).cols * CELL * height) / (NUMERAL_ROWS * CELL);
}

export function DotNumeral({ n, t, at, outAt = Infinity, height, color, style }: DotNumeralProps) {
  const { dots, cols } = numeralDots(n);
  const w = cols * CELL;
  const h = NUMERAL_ROWS * CELL;
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      height={height}
      width={(w * height) / h}
      aria-label={String(n)}
      role="img"
      style={{ display: 'block', overflow: 'visible', ...style }}
    >
      {dots.map((d, i) => {
        const s = dotAt(d, cols, t, at, outAt);
        if (s.opacity <= 0 || s.scale <= 0) return null;
        return (
          <circle
            key={i}
            cx={d.x * CELL + CELL / 2}
            cy={d.y * CELL + CELL / 2}
            r={RADIUS * s.scale}
            fill={s.fresh ? DOT_FRESH : color}
            opacity={s.opacity}
          />
        );
      })}
    </svg>
  );
}
