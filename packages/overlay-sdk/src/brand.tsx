import type { CSSProperties } from 'react';

/**
 * The Choreo Labs logo, drawn in code so it works in overlays, scenes and the GPU export without
 * asset loading. Measured from the logo in the Choreo Labs slide deck.
 */

/** The mark: nine ellipses [cx, cy, rx, ry] in a 172 × 182 box. */
export const CHOREO_MARK = [
  [95.5, 5, 28.5, 5],
  [128.5, 27.5, 26.5, 10.5],
  [36.5, 51.5, 22.5, 10.5],
  [144.5, 57.5, 27.5, 12.5],
  [27.5, 87.5, 27.5, 12.5],
  [144.5, 122.5, 27.5, 12.5],
  [36.5, 123.5, 22.5, 10.5],
  [128.5, 152.5, 26.5, 10.5],
  [95.5, 176, 28.5, 5],
] as const;
export const CHOREO_MARK_VIEWBOX = '0 0 172 182';

/**
 * The "Choreo Labs" wordmark as one vector path (viewBox 590 × 80, even-odd fill), traced from the
 * brand deck's wordmark so it stays sharp at any size (4K export renders it at 2×). Replace it with
 * marketing's own vector when there is one.
 */
const WORDMARK_PATH =
  'M29.93 78.99C-4.68 73.13 -10.58 22.74 21.5 6.96C28.79 3.37 44.19 3.37 51.47 6.95C57.44 9.8' +
  '8 64.09 16.3 66.93 21.86C69.8 27.5 69.61 28 64.53 28C60.66 28 59.86 27.63 58.61 25.25C52.4' +
  '3 13.45 36.13 8.83 24.12 15.48C-1.65 29.75 7.93 71 37.02 71C44.23 71 53.31 66.04 57.32 59.' +
  '91C60.29 55.35 60.77 55.03 64.75 55.02C69.86 55 69.99 55.74 66.07 62.58C60.94 71.52 53.1 7' +
  '6.96 42.53 78.91C36.08 80.1 36.47 80.1 29.93 78.99ZM153.15 78.94C140.2 76.36 131.58 65.37 ' +
  '131.61 51.5C131.67 20.01 172.89 12.05 183.88 41.41C191.64 62.16 174.43 83.17 153.15 78.94Z' +
  'M244.14 78.95C217.66 73.57 215.38 33.54 241.04 24.49C257.68 18.61 277 32.61 277 50.54L277 ' +
  '54L254.5 54C230.01 54 230.83 53.78 233.06 59.68C237.91 72.51 256.21 75.46 264.39 64.74C266' +
  '.65 61.76 267.28 61.51 271.41 61.84C275.94 62.2 275.94 62.2 274.06 65.85C268.75 76.15 256.' +
  '58 81.48 244.14 78.95ZM305.33 78.97C287.64 75.42 278.57 55.18 287.06 38.2C299.54 13.22 335' +
  '.17 20.7 337.72 48.84C339.44 67.77 323.49 82.6 305.33 78.97ZM441.7 78.57C434.95 76.76 429.' +
  '13 72.19 425.56 65.89C421.1 58.03 421.05 45.12 425.45 37.18C434.2 21.37 454.71 18.15 467.3' +
  '4 30.6C474.61 37.77 476 42.83 476 62.04L476 78L471.39 78C466.78 78 466.78 78 467.19 74.5C4' +
  '67.69 70.22 467.18 70.16 463.48 74.02C458.54 79.18 450.33 80.89 441.7 78.57ZM505.26 78.95C' +
  '499.87 77.88 492.64 72.93 489.51 68.18C484.34 60.36 484 57.84 484 27.87L484 0L488.5 0L493 ' +
  '0L493 15.67C493 31.35 493 31.35 495.25 29.24C504.66 20.4 522.03 21.43 530.73 31.35C549.17 ' +
  '52.34 532.06 84.31 505.26 78.95ZM560.34 79.01C553.47 77.57 548.16 73.55 545.48 67.76C542.6' +
  '6 61.67 542.91 61 548 61C551.24 61 552.11 61.45 553.2 63.71C557.71 73.1 578.28 73.72 580.5' +
  '8 64.53C581.99 58.92 577.67 55.87 565.75 54.08C550.41 51.78 543.93 46.28 545.52 36.91C548.' +
  '3 20.43 578.53 17.7 586.6 33.2C589.15 38.11 588.5 40 584.25 40C581.17 40 580.01 39.38 577.' +
  '73 36.53C572.96 30.54 561.4 29.51 556.29 34.62C551.33 39.58 554.25 43.07 565 45.06C581.88 ' +
  '48.18 587.37 51.2 588.95 58.25C592.08 72.22 577.7 82.65 560.34 79.01ZM77 39L77 0L81.5 0L86' +
  ' 0L86 14.57C86 29.14 86 29.14 88.75 27.27C101.09 18.89 116.89 23.53 121.11 36.78C121.76 38' +
  '.83 122.49 48.92 122.74 59.25L123.19 78L118.59 78L114 78L113.98 61.75C113.96 52.81 113.54 ' +
  '43.74 113.04 41.59C110.17 29.2 93.62 27.56 87.75 39.07C86.28 41.95 86 45.33 86 60.25L86 78' +
  'L81.5 78L77 78L77 39ZM194.02 58.75C194.04 42.15 194.3 38.95 195.9 35.5C199.37 27.99 206.98' +
  ' 23 214.97 23C219 23 219 23 219 27.5C219 32 219 32 215.25 32.01C204.64 32.06 202.91 35.89 ' +
  '202.9 59.42L202.9 78L198.45 78L194 78L194.02 58.75ZM386.97 75.75C377.05 70.74 375.9 66.09 ' +
  '376.23 32.33L376.5 5.5L380.75 5.19L385 4.89L385 31.97C385 69.67 384.76 69.23 405.58 69.84L' +
  '419 70.23L419 74.12L419 78L405.21 78C392.9 78 390.95 77.76 386.97 75.75ZM168.92 68.06C174.' +
  '02 64.42 177.4 56.2 176.68 49.19C175.61 38.77 168.14 31.57 158.41 31.57C139.91 31.57 134.0' +
  '6 58.89 150.37 69.14C154.79 71.92 164.28 71.36 168.92 68.06ZM320.69 68.11C334 58.47 330.45' +
  ' 36.16 314.94 31.98C297.85 27.38 285.47 51.47 297.79 65.36C303.54 71.84 313.83 73.08 320.6' +
  '9 68.11ZM458.72 68.09C472.04 58.44 468.48 36.17 452.94 31.98C438.55 28.11 426.29 44.8 432.' +
  '54 59.75C437.12 70.71 449.61 74.69 458.72 68.09ZM519.63 69.08C532.04 61.51 532.42 41.37 52' +
  '0.29 33.87C506.43 25.3 489.43 40.03 493.92 56.71C497.05 68.31 510.38 74.72 519.63 69.08ZM2' +
  '67 44.65C267 43.91 265.62 41.39 263.93 39.06C256.15 28.32 241.33 28.92 234.57 40.26C233.22' +
  ' 42.53 232.34 44.74 232.62 45.19C233.55 46.7 267 46.18 267 44.65Z';
const WORDMARK_VIEWBOX = '0 0 590 80';
const WORDMARK_RATIO = 590 / 80;

/** The Choreo Labs mark on its own. `height` in px; the width follows (172:182). */
export function ChoreoMark({
  height = 24,
  color = 'currentColor',
  style,
}: {
  height?: number;
  color?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      viewBox={CHOREO_MARK_VIEWBOX}
      height={height}
      width={(height * 172) / 182}
      fill={color}
      aria-hidden="true"
      style={{ display: 'block', flex: 'none', ...style }}
    >
      {CHOREO_MARK.map(([cx, cy, rx, ry], i) => (
        <ellipse key={i} cx={cx} cy={cy} rx={rx} ry={ry} />
      ))}
    </svg>
  );
}

/**
 * The full Choreo Labs logo: mark and wordmark. `height` is the mark's height in px; spacing and
 * the wordmark size follow the deck's proportions. Defaults to white, for dark backgrounds.
 */
export function ChoreoLogo({
  height = 28,
  color = '#FFFFFF',
  style,
}: {
  height?: number;
  color?: string;
  style?: CSSProperties;
}) {
  const s = height / 182;
  const wordH = 137 * s;
  return (
    <span
      role="img"
      aria-label="Choreo Labs"
      style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 91 * s, height, ...style }}
    >
      <ChoreoMark height={height} color={color} />
      <svg
        aria-hidden="true"
        viewBox={WORDMARK_VIEWBOX}
        width={wordH * WORDMARK_RATIO}
        height={wordH}
        style={{ display: 'block', marginTop: 22 * s }}
      >
        <path d={WORDMARK_PATH} fill={color} fillRule="evenodd" />
      </svg>
    </span>
  );
}

/** The "Choreo Labs" wordmark on its own; `height` is the wordmark's own height in px. */
export function ChoreoWordmark({
  height = 20,
  color = 'currentColor',
  style,
}: {
  height?: number;
  color?: string;
  style?: CSSProperties;
}) {
  return (
    <svg
      role="img"
      aria-label="Choreo Labs"
      viewBox={WORDMARK_VIEWBOX}
      width={height * WORDMARK_RATIO}
      height={height}
      style={{ display: 'block', ...style }}
    >
      <path d={WORDMARK_PATH} fill={color} fillRule="evenodd" />
    </svg>
  );
}
