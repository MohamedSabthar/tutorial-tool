/**
 * Eases and timing helpers of the demo-video identity, ported from the kit
 * (`docs/video-identity/demo-video-kit.html`). All are pure functions of time: no clocks, no
 * randomness. Every move ends exactly on its final value (an ease returns exactly 0 and 1 at the
 * ends) and then stops.
 */

export type Ease = (k: number) => number;

/** A CSS-style cubic Bézier ease, solved by bisection (the kit's `bz`). */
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

/** The control points of each ease, for CSS (`cubic-bezier(...)`) and GSAP (`CustomEase`). */
export const EASE_POINTS = {
  /** Things arriving: text, boxes, chips. */
  enter: [0.16, 1, 0.3, 1],
  /** Things leaving. */
  exit: [0.7, 0, 0.84, 0],
  /** Camera and layout moves ("MOVE" in the kit): zoom, push, settle, scroll. */
  move: [0.65, 0, 0.35, 1],
  /** The only overshoot allowed: the dot-numeral dots and step pins settling. */
  settle: [0.34, 1.56, 0.64, 1],
  /** Soft rise and small slides. */
  standard: [0.2, 0.8, 0.2, 1],
  /** Zoom in on a target. */
  zoom: [0.45, 0, 0.12, 1],
  /** The brand wipe's closing dots and the chat views' grow. */
  wipe: [0.3, 0, 0.25, 1],
  /** Expanding a panel (chat view: bring to front). */
  expand: [0.8, 0, 0.2, 1],
  /** A card travelling and sticking (chat view: copy from source). */
  stick: [0.7, 0, 0.15, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

export type EaseName = keyof typeof EASE_POINTS;

const make = (n: EaseName) => {
  const [x1, y1, x2, y2] = EASE_POINTS[n];
  return bezier(x1, y1, x2, y2);
};

export const ease = {
  enter: make('enter'),
  exit: make('exit'),
  move: make('move'),
  settle: make('settle'),
  standard: make('standard'),
  zoom: make('zoom'),
  wipe: make('wipe'),
  expand: make('expand'),
  stick: make('stick'),
  linear: ((k: number) => Math.min(1, Math.max(0, k))) as Ease,
} as const satisfies Record<EaseName | 'linear', Ease>;

/** `cubic-bezier(...)` for an ease, for inline styles that are driven by time (never transitions). */
export const cssEase = (n: EaseName) => `cubic-bezier(${EASE_POINTS[n].join(', ')})`;

export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
/** Raw progress clamped to 0..1, with float residue (0.3 / 0.3 = 0.9999…) snapped to the ends. */
export const progress = (k: number) => (k >= 1 - 1e-9 ? 1 : k <= 1e-9 ? 0 : k);
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Eased progress 0 → 1 of a move that starts at `at` and lasts `dur` seconds (the kit's `sg`). */
export function segment(t: number, at: number, dur: number, e: Ease = ease.enter): number {
  if (dur <= 0) return t >= at ? 1 : 0;
  // A finished move lands exactly on its value.
  return e(progress((t - at) / dur));
}

/**
 * Comes in at `at` over `dur`, goes out at `outAt` over `outDur` (the kit's `io`): 0 → 1 → 0.
 */
export function inOut(t: number, at: number, dur: number, outAt: number, outDur = 0.3): number {
  return segment(t, at, dur) * (1 - segment(t, outAt, outDur, ease.exit));
}

/** The video's frame rate for timings the kit gives in frames ("12 f"). */
export const FPS = 30;
/** Seconds for a number of frames at 30 fps. */
export const frames = (n: number) => n / FPS;

/** Rounds to a whole pixel, so text and edges never sit on half pixels once a move has ended. */
export const px = (v: number) => Math.round(v);
