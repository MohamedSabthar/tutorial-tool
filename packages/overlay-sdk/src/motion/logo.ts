import { CHOREO_MARK } from '../brand';

/**
 * The mark as a ball of plates: each of its nine plates sits on a sphere (the mark's 172 × 182
 * box, centre 86,91, radius 91) at its own height and angle, worked out from where it sits in
 * the logo. Turning the ball about its vertical axis spins the plates round: the ones swinging
 * behind go thin and grey, and a whole number of turns lands exactly on the logo again.
 */
const CENTRE = { x: 86, y: 91 };
const RADIUS = 91;

const PLATES = CHOREO_MARK.map(([cx, cy, rx, ry]) => {
  const dy = cy - CENTRE.y;
  const ring = Math.sqrt(Math.max(1, RADIUS * RADIUS - dy * dy));
  const angle = Math.asin(Math.max(-1, Math.min(1, (cx - CENTRE.x) / ring)));
  return { ring, angle, cy, rx, ry };
});

export interface SpinPlate {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** 1 facing the viewer, -1 at the back. */
  depth: number;
  /** How solid the plate is drawn: 1 in front, fading as it turns away. */
  opacity: number;
}

/**
 * The plates with the ball turned by `turn` radians (0 is the logo), back to front so they can
 * be drawn in order.
 */
export function markPlates(turn: number): SpinPlate[] {
  return PLATES.map((p) => {
    const a = p.angle + turn;
    const depth = Math.cos(a);
    // Turning away, a plate narrows a little and goes thin and faint (the reference's grey plates).
    const front = (depth + 1) / 2;
    return {
      cx: CENTRE.x + p.ring * Math.sin(a),
      cy: p.cy,
      rx: p.rx * (0.78 + 0.22 * front),
      ry: p.ry * (0.45 + 0.55 * front),
      depth,
      opacity: depth >= 0 ? 1 : 0.25 + 0.75 * (1 + depth) * 0.6,
    };
  }).sort((a, b) => a.depth - b.depth);
}

/** The intro's spin: the ball turns this many times before it settles on the logo. */
export const LOGO_SPIN = { turns: 1.5, duration: 1.6 } as const;
