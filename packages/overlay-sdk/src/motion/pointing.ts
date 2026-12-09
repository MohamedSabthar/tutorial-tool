import { clamp, ease, lerp, segment } from './ease';

/**
 * Pointing out on the recording, from the kit's "Point out" tiles. Sizes are stage px at
 * 1920 × 1080 (the kit's 1 cqw = 19.2 px); times are seconds from the overlay's start. Every
 * function is pure: the same time always gives the same frame.
 */
export const POINTER = {
  /**
   * Click ring: a ripple at the pointer tip on every click. `rings` thin accent rings (two) (`stroke` px
   * on screen, with a soft glow) spread out one after another, `gap` seconds apart, each growing
   * from `from` to full `size` over `spread` seconds (decelerating, like water) and fading as it
   * goes; a soft accent drop (`core` opacity) sits at the centre for the first `coreFor` seconds.
   * Light enough that what was clicked stays readable. `length` is the whole ripple.
   */
  ring: {
    size: 96,
    rings: 2,
    gap: 0.18,
    spread: 0.6,
    length: 0.78,
    stroke: 3,
    opacity: 0.85,
    from: 0.12,
    core: 0.35,
    coreFor: 0.3,
    coreSize: 26,
  },
  /** Highlight box: draws in 6 f, then a faint fill; same padding on every side, no gap. */
  box: { stroke: 5, radius: 19, padding: 10, draw: 6 / 30, fill: 0.08, fillIn: 0.4, out: 0.3 },
  /** Focus: everything else steps back in 12 f; a box draws round the area in 0.5 s. */
  focus: { dim: 0.62, in: 12 / 30, boxDelay: 0.2, boxDraw: 0.5, stroke: 6, out: 0.5 },
  /** Arrow: solid accent with a white keyline, 115 px long, glides in with a back ease. */
  arrow: {
    scale: 19.2,
    keyline: 6,
    in: 0.5,
    slide: 134,
    nudge: 11.5,
    nudgeAt: 0.7,
    nudgeFor: 1.6,
    out: 0.45,
    gap: 6,
  },
  /** Callout: an ink tooltip with a notch and the step number; ≤ 4 words. */
  callout: {
    width: 442,
    radius: 19,
    padX: 25,
    padY: 21,
    font: 27,
    badge: 50,
    notch: 14,
    gap: 16,
    slide: 29,
    in: 0.5,
    textAt: 0.3,
    textIn: 0.4,
    out: 0.3,
  },
  /** Hide: blur in place, with a small "Hidden" tag (blur 10 f). */
  hide: { blur: 14, tagIn: 10 / 30, out: 0.3 },
  /** Step pin: a numbered map pin whose point rests on the target's top edge. */
  pin: { width: 56, height: 72, font: 24, pop: 0.42, rise: 23, out: 0.3 },
  /** 2× badge and skipped label: ink pills in the card's top-right corner. */
  /** One size for every tag (2×, skipped, Hidden): 24 px text, the smallest allowed. */
  badge: { font: 24, padX: 14, padY: 6, gap: 8, icon: 24, in: 0.2, out: 0.25 },
  skip: { in: 0.3, rise: 19, out: 0.3, show: 1.7 },
  /** Cut a part out: a short dip towards Blackout (4 f each side of the cut). */
  dip: { peak: 0.35, length: 8 / 30, color: '#050A1C' },
} as const;

/** In and out envelope: eased in over `inFor` from 0, eased out over `outFor` ending at `dur`. */
export function envelope(t: number, dur: number, inFor: number, outFor: number, inEase = ease.enter): number {
  return segment(t, 0, inFor, inEase) * (1 - segment(t, dur - outFor, outFor, ease.exit));
}

/**
 * The click ripple at `u` seconds after the click: each visible ring's scale and opacity, and
 * the centre drop's, or null once it is gone. `length` stretches or shortens the whole ripple.
 */
export function ringAt(
  u: number,
  length: number = POINTER.ring.length,
): { rings: { scale: number; opacity: number }[]; core: { scale: number; opacity: number } | null } | null {
  const r = POINTER.ring;
  if (u < 0 || u >= length) return null;
  // Time in the ripple's own seconds.
  const v = u * (r.length / length);
  const rings: { scale: number; opacity: number }[] = [];
  for (let i = 0; i < r.rings; i++) {
    const x = (v - i * r.gap) / r.spread;
    if (x < 0 || x >= 1) continue;
    const grow = 1 - (1 - x) * (1 - x);
    rings.push({ scale: lerp(r.from, 1, grow), opacity: r.opacity * Math.pow(1 - x, 1.3) });
  }
  const core = v < r.coreFor ? { scale: 1 + v, opacity: r.core * (1 - v / r.coreFor) } : null;
  return { rings, core };
}

/** Highlight box: how much of the outline is drawn (0..1) and the fill's opacity. */
export function boxAt(t: number, dur: number): { draw: number; fill: number } {
  const b = POINTER.box;
  const out = 1 - segment(t, dur - b.out, b.out, ease.exit);
  return {
    draw: segment(t, 0, b.draw, ease.move) * out,
    fill: b.fill * segment(t, b.draw, b.fillIn) * out,
  };
}

/** Focus: how far the rest has stepped back (0..1) and how much of the box is drawn. */
export function focusAt(t: number, dur: number): { dim: number; draw: number } {
  const f = POINTER.focus;
  return {
    dim: segment(t, 0, f.in, ease.move) * (1 - segment(t, dur - f.out, f.out, ease.move)),
    draw:
      segment(t, f.boxDelay, f.boxDraw, ease.move) * (1 - segment(t, dur - f.out, f.out * 0.9, ease.exit)),
  };
}

/** The kit's back ease for the arrow's landing (overshoots by about 10%, then settles). */
const backOut = (x: number) => {
  const c = 1.7;
  const k = clamp(x) - 1;
  return 1 + (c + 1) * k * k * k + c * k * k;
};

/** Arrow: distance (px) back from the target along its line, and opacity. */
export function arrowAt(t: number, dur: number): { back: number; opacity: number } {
  const a = POINTER.arrow;
  const land = backOut(t / a.in);
  const o = segment(t, dur - a.out, a.out, ease.move);
  const n = t - a.nudgeAt;
  // Two small nudges towards the target, easing in and out over `nudgeFor`.
  const nudge =
    n > 0 && n < a.nudgeFor
      ? Math.sin((n / a.nudgeFor) * Math.PI * 4) * a.nudge * Math.sin((n / a.nudgeFor) * Math.PI)
      : 0;
  return {
    back: (1 - land) * a.slide + o * a.slide - nudge,
    opacity: (t < 0 ? 0 : Math.min(1, t / 0.15)) * (1 - o),
  };
}

/** Callout: the card's progress (for slide and scale), its opacity, and the text's opacity. */
export function calloutAt(t: number, dur: number): { k: number; opacity: number; text: number } {
  const c = POINTER.callout;
  const k = segment(t, 0, c.in, ease.standard);
  const out = 1 - segment(t, dur - c.out, c.out, ease.exit);
  return { k, opacity: clamp(k * 1.4) * out, text: segment(t, c.textAt, c.textIn) * out };
}

/** Step pin: scale (settle ease, with its one overshoot), rise (px above rest) and opacity. */
export function pinAt(t: number, dur: number): { scale: number; rise: number; opacity: number } {
  const p = POINTER.pin;
  const k = segment(t, 0, p.pop, ease.settle);
  const o = segment(t, dur - p.out, p.out, ease.exit);
  return {
    scale: Math.max(0, k) * (1 - o * 0.3),
    rise: (1 - clamp(k)) * p.rise,
    opacity: clamp(t / 0.1) * (1 - o),
  };
}

/** 2× badge opacity. */
export const badgeAt = (t: number, dur: number) => envelope(t, dur, POINTER.badge.in, POINTER.badge.out);

/** Skipped label: opacity and rise (px above rest, dropping in from above). */
export function skipAt(t: number, dur: number): { opacity: number; rise: number } {
  const s = POINTER.skip;
  const k = segment(t, 0, s.in);
  return { opacity: k * (1 - segment(t, dur - s.out, s.out, ease.exit)), rise: (1 - k) * s.rise };
}

/** Dip: opacity of the Blackout veil, peaking in the middle of the overlay. */
export function dipAt(t: number, dur: number): number {
  if (dur <= 0 || t < 0 || t > dur) return 0;
  return POINTER.dip.peak * (1 - Math.abs(t - dur / 2) / (dur / 2));
}

/** A whole-pixel tip position for an arrow coming from `from`, pointing at `a`. */
export type ArrowFrom =
  'left' | 'right' | 'top' | 'bottom' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** The angle (degrees) the arrow points along: the kit's diagonal is 35° from top-left. */
export const ARROW_ANGLE: Record<ArrowFrom, number> = {
  left: 0,
  right: 180,
  top: 90,
  bottom: -90,
  'top-left': 35,
  'top-right': 145,
  'bottom-left': -35,
  'bottom-right': -145,
};

/** Where the arrow's tip lands: on the target's edge along its line, `gap` px outside. */
export function arrowTip(
  a: { x: number; y: number; w: number; h: number },
  from: ArrowFrom,
  gap: number = POINTER.arrow.gap,
): { x: number; y: number; angle: number } {
  const angle = ARROW_ANGLE[from];
  const dx = Math.cos((angle * Math.PI) / 180);
  const dy = Math.sin((angle * Math.PI) / 180);
  const s = Math.min(
    Math.abs(dx) > 1e-6 ? a.w / 2 / Math.abs(dx) : Infinity,
    Math.abs(dy) > 1e-6 ? a.h / 2 / Math.abs(dy) : Infinity,
  );
  return { x: a.x + a.w / 2 - dx * (s + gap), y: a.y + a.h / 2 - dy * (s + gap), angle };
}
