import { CHOREO_MARK } from '../brand';
import { bezier, segment } from './ease';

/**
 * The mark's tick, as marketing's logo animation moves it: the plates sit on a ring of ten
 * slots, nine shown and one hidden in the gap on the right. Each tick slides every plate one slot
 * clockwise round the ring (up the left side, down the right): the plate above the gap fades
 * into it and a new one fades out of it below. After a whole tick the ring is the logo again.
 * Measured frame by frame from the reference recording (one tick ≈ 0.16 s, one every ≈ 0.46 s).
 */

/** The ring the slots sit on, in the mark's 172 × 182 box. */
const RING = { cx: 86, cy: 90.5, rx: 59.5, ry: 85.5 };

interface Slot {
  /** Angle round the ring, clockwise from the top, in radians. */
  angle: number;
  /** Where the slot really sits, less where the ring puts it (keeps the logo exact). */
  dx: number;
  dy: number;
  rx: number;
  ry: number;
  opacity: number;
}

const onRing = (a: number) => ({
  x: RING.cx + RING.rx * Math.sin(a),
  y: RING.cy - RING.ry * Math.cos(a),
});

function slotOf(cx: number, cy: number, rx: number, ry: number, opacity: number): Slot {
  let angle = Math.atan2((cx - RING.cx) / RING.rx, -(cy - RING.cy) / RING.ry);
  if (angle < 0) angle += 2 * Math.PI;
  const p = onRing(angle);
  return { angle, dx: cx - p.x, dy: cy - p.y, rx, ry, opacity };
}

/** The ten slots, clockwise from the top: the logo's nine plates and the hidden one in the gap. */
const SLOTS: Slot[] = [
  ...CHOREO_MARK.map(([cx, cy, rx, ry]) => slotOf(cx, cy, rx, ry, 1)),
  // In the gap a plate is narrow and thin as well as gone (the reference's last frames: 15 × 3).
  slotOf(RING.cx + RING.rx, RING.cy, 16, 2.5, 0),
].sort((a, b) => a.angle - b.angle);

export interface MarkPlate {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  opacity: number;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/**
 * The plates after `steps` ticks (fractions are mid-tick). Whole numbers give the logo.
 */
export function markPlates(steps: number): MarkPlate[] {
  const n = SLOTS.length;
  const whole = Math.floor(steps);
  const k = steps - whole;
  return SLOTS.map((_, i) => {
    const a = SLOTS[(i + whole) % n]!;
    const b = SLOTS[(i + whole + 1) % n]!;
    let to = b.angle;
    if (to < a.angle) to += 2 * Math.PI;
    const p = onRing(lerp(a.angle, to, k));
    return {
      cx: p.x + lerp(a.dx, b.dx, k),
      cy: p.y + lerp(a.dy, b.dy, k),
      rx: lerp(a.rx, b.rx, k),
      ry: lerp(a.ry, b.ry, k),
      opacity: lerp(a.opacity, b.opacity, k),
    };
  }).filter((p) => p.opacity > 0.01);
}

/** The reference's tick: how long one takes and how often they come. */
export const LOGO_TICK = { duration: 0.16, every: 0.46 } as const;
/** Its speed: a gentle start, steady through the middle, settling (least-squares fit to the reference: 5/25/45/62/73/85/93% at 60 fps). */
const TICK_EASE = bezier(0.2, 0, 0.4, 1);

/** How many ticks have played by `t`, for `count` ticks starting at `at` (fractions mid-tick). */
export function logoTicks(t: number, at: number, count: number): number {
  let s = 0;
  for (let i = 0; i < count; i++) s += segment(t, at + i * LOGO_TICK.every, LOGO_TICK.duration, TICK_EASE);
  return s;
}
