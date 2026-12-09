/**
 * The demo-video identity's Bézier eases (the kit's `bz`). Lives here so the camera can use the
 * guideline's move ease; overlay-sdk's motion module re-exports it with the named eases.
 */

export type Ease = (k: number) => number;

/** A CSS-style cubic Bézier ease, solved by bisection. Returns exactly 0 and 1 at the ends. */
export function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let lo = 0;
    let hi = 1;
    let u = t;
    for (let i = 0; i < 24; i++) {
      u = (lo + hi) / 2;
      const x = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
      if (x < t) lo = u;
      else hi = u;
    }
    return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
  };
}

/** Camera and layout moves ("MOVE" in the kit): zoom, push, settle. */
export const moveEase: Ease = bezier(0.65, 0, 0.35, 1);
