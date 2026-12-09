import type { CSSProperties, ReactNode } from 'react';
import type { Rect } from '@studio/core';
import { useGround } from '../ground';
import { videoTheme, type GroundColors } from '../identity';
import { ease, segment } from './ease';
import { layout } from './layout';

/**
 * The diagram kit of the demo-video identity ("Diagrams and explainers"):
 * - lines run straight, horizontal or vertical only, and turn with a small rounded corner;
 * - they touch both boxes (no gap), and an arrowhead's tip sits on the receiving edge, drawn as
 *   part of the line so it arrives with it; arrowheads only where direction means something;
 * - lines leaving one box share a trunk and branch at right angles;
 * - two-way is two parallel lines, each with its own head;
 * - a dash runs along a line only while data is moving (`live`), never as a static style;
 * - boxes carry a name only, keep the same padding, and appear when their line reaches them.
 * Everything is a pure function of time.
 */

export type Point = readonly [number, number];

const DIAGRAM = {
  /** Line width and corner radius (stage px). */
  stroke: 3,
  corner: 14,
  /** Arrowhead: length along the line and half its width. */
  head: 15,
  headHalf: 9,
  /** A line draws in 12 frames; a box rises 10 px in 0.55 s. */
  draw: 0.4,
  rise: 10,
  boxIn: 0.55,
  /** Live dashes: dash, gap, and how fast they travel (px/s). */
  dash: [12, 16] as const,
  dashSpeed: 120,
} as const;
export { DIAGRAM };

const mid = (a: number, b: number) => (a + b) / 2;

export interface RouteOptions {
  /** Where the line turns, for lines that share a trunk out of one box (stage x). */
  turnX?: number;
  /** Where a vertical line turns (stage y). */
  turnY?: number;
  /** Shift the whole line sideways (px): the second of a two-way pair. */
  offset?: number;
}

/**
 * The line from box `a` to box `b`: one straight run when they line up, otherwise out of the
 * side facing `b`, one turn (or two at `turnX`), and into `b`'s facing side. Ends sit exactly
 * on the box edges.
 */
export function route(a: Rect, b: Rect, opts: RouteOptions = {}): Point[] {
  const o = opts.offset ?? 0;
  const aR = a.x + a.w;
  const bR = b.x + b.w;
  const aB = a.y + a.h;
  const bB = b.y + b.h;
  const sideways = b.x >= aR || a.x >= bR;
  if (sideways) {
    const right = b.x >= aR;
    const x0 = right ? aR : a.x;
    const x1 = right ? b.x : bR;
    const overlapTop = Math.max(a.y, b.y);
    const overlapBottom = Math.min(aB, bB);
    // Lined up: one straight run through the middle of what they share.
    if (opts.turnX === undefined && overlapBottom - overlapTop > 2 * DIAGRAM.corner) {
      const y = mid(overlapTop, overlapBottom) + o;
      return [
        [x0, y],
        [x1, y],
      ];
    }
    const y0 = a.y + a.h / 2 + o;
    const y1 = b.y + b.h / 2 + o;
    if (Math.abs(y1 - y0) < 0.5)
      return [
        [x0, y0],
        [x1, y0],
      ];
    const tx = (opts.turnX ?? mid(x0, x1)) + o;
    return [
      [x0, y0],
      [tx, y0],
      [tx, y1],
      [x1, y1],
    ];
  }
  const down = b.y >= aB;
  const y0 = down ? aB : a.y;
  const y1 = down ? b.y : bB;
  const overlapL = Math.max(a.x, b.x);
  const overlapR = Math.min(aR, bR);
  if (opts.turnY === undefined && overlapR - overlapL > 2 * DIAGRAM.corner) {
    const x = mid(overlapL, overlapR) + o;
    return [
      [x, y0],
      [x, y1],
    ];
  }
  const x0 = a.x + a.w / 2 + o;
  const x1 = b.x + b.w / 2 + o;
  const ty = (opts.turnY ?? mid(y0, y1)) + o;
  return [
    [x0, y0],
    [x0, ty],
    [x1, ty],
    [x1, y1],
  ];
}

/** The polyline as an SVG path with small rounded corners. */
export function linePath(points: readonly Point[], radius: number = DIAGRAM.corner): string {
  if (points.length < 2) return '';
  let d = `M ${points[0]![0]} ${points[0]![1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i - 1]!;
    const [cx, cy] = points[i]!;
    const [nx, ny] = points[i + 1]!;
    const inLen = Math.hypot(cx - px, cy - py);
    const outLen = Math.hypot(nx - cx, ny - cy);
    const r = Math.min(radius, inLen / 2, outLen / 2);
    const ax = cx - ((cx - px) / (inLen || 1)) * r;
    const ay = cy - ((cy - py) / (inLen || 1)) * r;
    const bx = cx + ((nx - cx) / (outLen || 1)) * r;
    const by = cy + ((ny - cy) / (outLen || 1)) * r;
    d += ` L ${ax} ${ay} Q ${cx} ${cy} ${bx} ${by}`;
  }
  const [lx, ly] = points[points.length - 1]!;
  return `${d} L ${lx} ${ly}`;
}

/** The open arrowhead at the end of a line, its tip on the end point. */
export function arrowHead(points: readonly Point[]): string {
  const [tx, ty] = points[points.length - 1]!;
  const [px, py] = points[points.length - 2] ?? [tx - 1, ty];
  const len = Math.hypot(tx - px, ty - py) || 1;
  const ux = (tx - px) / len;
  const uy = (ty - py) / len;
  const bx = tx - ux * DIAGRAM.head;
  const by = ty - uy * DIAGRAM.head;
  const nx = -uy * DIAGRAM.headHalf;
  const ny = ux * DIAGRAM.headHalf;
  return `M ${bx + nx} ${by + ny} L ${tx} ${ty} L ${bx - nx} ${by - ny}`;
}

/** Length of a polyline (corners ignored). */
export function lineLength(points: readonly Point[]): number {
  let n = 0;
  for (let i = 1; i < points.length; i++)
    n += Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]);
  return n;
}

/** The point a fraction `f` of the way along a polyline (for a pulse travelling on it). */
export function pointAlong(points: readonly Point[], f: number): Point {
  const total = lineLength(points);
  let left = Math.min(1, Math.max(0, f)) * total;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!;
    const [bx, by] = points[i]!;
    const seg = Math.hypot(bx - ax, by - ay);
    if (left <= seg || i === points.length - 1) {
      const k = seg ? Math.min(1, left / seg) : 1;
      return [ax + (bx - ax) * k, ay + (by - ay) * k];
    }
    left -= seg;
  }
  return points[points.length - 1]!;
}

/** How far a line has drawn at `t` (0 → 1), drawing from the sender over 12 frames. */
export const lineAt = (t: number, at: number, dur: number = DIAGRAM.draw) =>
  segment(t, at, dur, ease.standard);

/**
 * A diagram line, drawn from its first point to its last. The head (when `arrow`) is part of the
 * line and arrives with it. `live` is when data is moving along it: short dashes travel then.
 * `pulse` sends one dot along it at that time.
 */
export function DiagramLine({
  points,
  t,
  at,
  dur = DIAGRAM.draw,
  arrow = false,
  live,
  pulse,
  color,
  opacity = 1,
}: {
  points: readonly Point[];
  t: number;
  at: number;
  dur?: number;
  arrow?: boolean;
  live?: readonly [number, number];
  pulse?: number;
  color?: string;
  opacity?: number;
}) {
  const { colors } = useGround();
  const c = color ?? colors.accent;
  const k = lineAt(t, at, dur);
  if (k <= 0) return null;
  const body = linePath(points);
  // The head takes the last ~12% of the draw, so it lands as the line reaches the box.
  const lineK = Math.min(1, k / 0.88);
  const headK = Math.max(0, (k - 0.88) / 0.12);
  const liveK = live ? segment(t, live[0], 0.3) * (1 - segment(t, live[1], 0.3)) : 0;
  const p = pulse !== undefined ? (t - pulse) / 0.6 : -1;
  const dot = p > 0 && p < 1 ? pointAlong(points, ease.move(p)) : null;
  const stroke = {
    fill: 'none',
    stroke: c,
    strokeWidth: DIAGRAM.stroke,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  return (
    <g opacity={opacity}>
      <path d={body} pathLength={1} strokeDasharray={lineK >= 1 ? undefined : `${lineK} 1`} {...stroke} />
      {arrow && headK > 0 && (
        <path
          d={arrowHead(points)}
          pathLength={1}
          strokeDasharray={headK >= 1 ? undefined : `${headK} 1`}
          {...stroke}
        />
      )}
      {liveK > 0 && (
        <path
          d={body}
          {...stroke}
          stroke={colors.card}
          strokeWidth={DIAGRAM.stroke - 1}
          strokeDasharray={`${DIAGRAM.dash[0]} ${DIAGRAM.dash[1]}`}
          strokeDashoffset={-t * DIAGRAM.dashSpeed}
          opacity={liveK}
        />
      )}
      {dot && <circle cx={dot[0]} cy={dot[1]} r={8} fill={c} />}
    </g>
  );
}

/** A full-frame SVG to draw lines in (stage px), under the boxes. */
export function DiagramLines({ children }: { children: ReactNode }) {
  return (
    <svg
      width={1920}
      height={1080}
      viewBox="0 0 1920 1080"
      style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** How a box arrives: rising 10 px and fading in over 0.55 s. */
export function diagramBoxAt(t: number, at: number): number {
  return segment(t, at, DIAGRAM.boxIn, ease.enter);
}

/**
 * The colours of a box, lit or not. A lit box is the kit's chat-bubble blue: a solid Cobalt
 * fill with white text, so the one thing that matters reads at once. Unlit boxes are cards.
 */
export function boxColors(
  colors: GroundColors,
  lit: boolean,
): { background: string; border: string; color: string } {
  return lit
    ? { background: colors.accent, border: `2px solid ${colors.accent}`, color: videoTheme.onAccent }
    : { background: colors.card, border: `2px solid ${colors.line}`, color: colors.ink };
}

/**
 * A diagram box: a card with its name only, the same padding everywhere. `lit` marks the one
 * the voice is on (a cobalt edge, no glow); `dim` steps it back to 40%.
 */
export function DiagramBox({
  rect,
  label,
  t,
  at,
  lit = 0,
  dim = 0,
  children,
  style,
}: {
  rect: Rect;
  label?: ReactNode;
  t: number;
  at: number;
  lit?: number;
  dim?: number;
  children?: ReactNode;
  style?: CSSProperties;
}) {
  const { colors } = useGround();
  const k = diagramBoxAt(t, at);
  if (k <= 0) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        boxSizing: 'border-box',
        padding: layout.pad,
        borderRadius: 19,
        ...boxColors(colors, lit > 0.5),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        fontFamily: videoTheme.font.sans,
        fontSize: 34,
        fontWeight: 600,
        opacity: k * (1 - 0.6 * dim),
        transform: `translateY(${(1 - k) * DIAGRAM.rise}px)`,
        ...style,
      }}
    >
      {label}
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Camera
// ---------------------------------------------------------------------------

export interface CameraKey {
  /** When the camera starts moving here (scene seconds). */
  at: number;
  /** What to frame (stage px); null is the whole frame. */
  focus: Rect | null;
}

/** The camera's pose for a focus: scale and offset that frame it with room around it. */
function poseFor(focus: Rect | null): { s: number; x: number; y: number } {
  if (!focus) return { s: 1, x: 0, y: 0 };
  const s = Math.max(1, Math.min(2.4, (1920 * 0.72) / focus.w, (1080 * 0.62) / focus.h));
  const cx = focus.x + focus.w / 2;
  const cy = focus.y + focus.h / 2;
  return { s, x: 960 - cx * s, y: 540 - cy * s };
}

/**
 * The camera at `t`: it holds each key's framing and moves to the next over 0.8 s with the move
 * ease (the kit's "camera 0.8 s MOVE"), starting at that key's time.
 */
export function cameraAt(t: number, keys: readonly CameraKey[], dur = 0.8): CSSProperties {
  if (!keys.length) return {};
  let pose = poseFor(keys[0]!.focus);
  for (let i = 1; i < keys.length; i++) {
    const k = segment(t, keys[i]!.at, dur, ease.move);
    if (k <= 0) break;
    const next = poseFor(keys[i]!.focus);
    pose = {
      s: pose.s + (next.s - pose.s) * k,
      x: pose.x + (next.x - pose.x) * k,
      y: pose.y + (next.y - pose.y) * k,
    };
  }
  return { transformOrigin: '0 0', transform: `translate(${pose.x}px, ${pose.y}px) scale(${pose.s})` };
}
