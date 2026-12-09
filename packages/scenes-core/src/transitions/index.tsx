import type { CSSProperties, ReactNode } from 'react';
import { TRANSITION_LENGTH, type Rect } from '@studio/core';
import { bezier, ease, groundColors, segment } from '@studio/overlay-sdk';

/**
 * Scene transitions of the demo-video identity (the kit's "Explainer to recording" and
 * "Transition · A–C" tiles). A transition is a pure function of its progress u (0 → 1 across the
 * overlap of two scenes): the outgoing and incoming layers' styles, which is on top, and anything
 * it draws over both (the wipe's panel, the push's seam). Timings are the kit's, in seconds of
 * the transition's own length; a longer or shorter transition plays the same moves slower or
 * faster.
 *
 * The kit moves the pieces of its sample explainer one after another (headline, then boxes) and
 * the product's sidebar a beat after its window. Our scenes are drawn by any component, so the
 * transitions move whole layers and keep the kit's timing for the first piece.
 */
export interface TransitionContext {
  from: 'recording' | 'explainer';
  to: 'recording' | 'explainer';
  /** Where the recorded frame sits in the explainer's layout (stage px), for the match cut. */
  target: Rect;
  stage: { width: number; height: number };
}

export interface TransitionFrame {
  from: CSSProperties;
  to: CSSProperties;
  top: 'from' | 'to';
}

export interface TransitionModule {
  meta: { name: string; description: string; defaultDuration: number; freezes?: boolean };
  frame: (u: number, ctx: TransitionContext) => TransitionFrame;
  /** Drawn over both scenes while the transition plays (stage px). */
  Overlay?: (p: { u: number; stage: { width: number; height: number } }) => ReactNode;
}

/** The kit's extra eases for these tiles. */
const XP = bezier(0.8, 0, 0.2, 1);
const CQW = 19.2;
/** The brand panel is Cobalt on both grounds (the kit draws it in #1F4FFF). */
const BRAND = groundColors('mist').accent;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const len = (id: string) => TRANSITION_LENGTH[id] ?? 1;

// ---------------------------------------------------------------------------
// Brand wipe
// ---------------------------------------------------------------------------

/** The wipe's leading edge and the cut between the scenes, in cqw (0–100 across the frame). */
export function wipeAt(u: number) {
  const k = ease.move(clamp01(u));
  const x = -2 + 168 * k;
  return { k, x, cut: x - WIPE.width / 2 };
}
const WIPE = { width: 64, edge: 11, grid: 1.6 };

function WipePanel({ u, stage }: { u: number; stage: { width: number; height: number } }) {
  const { k, x } = wipeAt(u);
  if (k <= 0 || k >= 1) return null;
  const left = x - WIPE.width;
  const rows = Math.ceil((stage.height / CQW + WIPE.grid) / WIPE.grid);
  const dots: ReactNode[] = [];
  for (let cx = left + WIPE.grid / 2; cx < x; cx += WIPE.grid) {
    const d = Math.min(cx - left, x - cx);
    if (d >= WIPE.edge) continue;
    // Dots shrink towards the panel's edges: the kit's dot-matrix edge.
    const r = WIPE.grid * 0.5 * Math.pow(clamp01(d / WIPE.edge), 0.7) * 1.02;
    if (r < 0.05) continue;
    for (let j = 0; j < rows; j++)
      dots.push(
        <circle
          key={`${cx.toFixed(2)}-${j}`}
          cx={cx * CQW}
          cy={(WIPE.grid / 2 + j * WIPE.grid) * CQW}
          r={r * CQW}
        />,
      );
  }
  return (
    <svg
      width={stage.width}
      height={stage.height}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <g fill={BRAND}>
        <rect
          x={(left + WIPE.edge) * CQW}
          y={0}
          width={(WIPE.width - 2 * WIPE.edge) * CQW}
          height={stage.height}
        />
        {dots}
      </g>
    </svg>
  );
}

export const BrandWipe: TransitionModule = {
  meta: {
    name: 'Brand wipe',
    description: 'A Cobalt panel with dot-matrix edges sweeps across and carries the video into a new part.',
    defaultDuration: len('core:BrandWipe'),
  },
  frame: (u) => {
    const { k, cut } = wipeAt(u);
    const c = Math.min(100, Math.max(0, cut));
    return {
      from: { clipPath: `inset(0 0 0 ${c}%)` },
      to: { clipPath: k >= 1 ? 'none' : `inset(0 ${100 - c}% 0 0)` },
      top: 'to',
    };
  },
  Overlay: WipePanel,
};

// ---------------------------------------------------------------------------
// A · Match cut
// ---------------------------------------------------------------------------

/**
 * From an explainer into the recording: the explainer drifts away while the product grows in
 * softly around the shared thing, from 105% to 100%. Into an explainer it plays in reverse. The
 * recording holds its frame meanwhile.
 */
function matchIn(s: number, ctx: TransitionContext): TransitionFrame {
  const g = 1 - segment(s, 0, 0.6, ease.move);
  const r = segment(s, 0.5, 0.9, ease.move);
  const { target } = ctx;
  const ox = target.x + target.w / 2;
  const oy = target.y + target.h / 2;
  return {
    from: { opacity: g, transform: `translateY(${-(1 - g) * 1.5 * CQW}px)`, background: 'transparent' },
    to: { opacity: r, transformOrigin: `${ox}px ${oy}px`, transform: `scale(${1.05 - 0.05 * r})` },
    top: 'to',
  };
}

export const MatchCut: TransitionModule = {
  meta: {
    name: 'Match cut',
    description:
      'The explainer and the product show the same thing: the explainer drifts away and the product grows in around it, from 105%.',
    defaultDuration: len('core:MatchCut'),
    freezes: true,
  },
  frame: (u, ctx) => {
    const D = len('core:MatchCut');
    if (ctx.from === 'recording' && ctx.to === 'explainer') {
      // The same move backwards: the product shrinks away to 105% while the explainer settles in.
      const f = matchIn((1 - u) * D, { ...ctx, from: 'explainer', to: 'recording' });
      return { from: f.to, to: f.from, top: 'from' };
    }
    return matchIn(u * D, ctx);
  },
};

// ---------------------------------------------------------------------------
// B · Push
// ---------------------------------------------------------------------------

/** How far the push has gone (0 → 1) and its speed in frames per second, for the motion blur. */
export function pushAt(u: number) {
  const m = XP(clamp01(u));
  const du = 0.01;
  const v = Math.abs(XP(clamp01(u + du)) - XP(clamp01(u - du))) / (2 * du) / len('core:Push');
  return { m, blur: Math.min(1920 * 0.012, v * 1920 * 0.0022) };
}

function Seam({ u, stage }: { u: number; stage: { width: number; height: number } }) {
  const { m } = pushAt(u);
  if (m <= 0 || m >= 1) return null;
  return (
    <i
      aria-hidden="true"
      style={{
        position: 'absolute',
        top: 0,
        height: stage.height,
        left: ((1 - m) * 100 - 0.3) * CQW,
        width: 0.6 * CQW,
        background: BRAND,
        pointerEvents: 'none',
      }}
    />
  );
}

export const Push: TransitionModule = {
  meta: {
    name: 'Push',
    description:
      'A fast sideways push with a thin Cobalt seam: the explainer leaves left and the product arrives from the right.',
    defaultDuration: len('core:Push'),
  },
  frame: (u, ctx) => {
    const { m, blur } = pushAt(u);
    const filter = blur > 0.4 ? `blur(${blur.toFixed(1)}px)` : undefined;
    return {
      from: { transform: `translateX(${-m * ctx.stage.width}px)`, filter },
      to: { transform: `translateX(${(1 - m) * ctx.stage.width}px)`, filter },
      top: 'to',
    };
  },
  Overlay: Seam,
};

// ---------------------------------------------------------------------------
// C · Rise up, left, right
// ---------------------------------------------------------------------------

export const RiseUp: TransitionModule = {
  meta: {
    name: 'Rise up',
    description:
      'A calm switch after a pause or a section card: the explainer rises away and the product rises in behind it.',
    defaultDuration: len('core:RiseUp'),
  },
  frame: (u) => {
    const s = u * len('core:RiseUp');
    return {
      from: {
        transform: `translateY(${-segment(s, 0, 0.55, ease.exit) * 62 * CQW}px)`,
        background: 'transparent',
      },
      to: {
        transform: `translateY(${(1 - segment(s, 0.32, 0.85, ease.enter)) * 60 * CQW}px)`,
        background: 'transparent',
      },
      top: 'to',
    };
  },
};

/** Sideways rise: -1 goes back a step (out to the left), 1 moves on (out to the right). */
function rise(dir: -1 | 1, id: string): TransitionModule['frame'] {
  return (u) => {
    const s = u * len(id);
    return {
      from: {
        transform: `translateX(${dir * segment(s, 0, 0.75, ease.move) * 34 * CQW}px)`,
        opacity: 1 - segment(s, 0, 0.42),
        background: 'transparent',
      },
      to: {
        transform: `translateX(${-dir * (1 - segment(s, 0.3, 1.05, ease.enter)) * 22 * CQW}px)`,
        opacity: segment(s, 0.32, 0.55),
        background: 'transparent',
      },
      top: 'to',
    };
  };
}

export const RiseLeft: TransitionModule = {
  meta: {
    name: 'Rise left',
    description:
      'Going back a step: the explainer leaves to the left and the product comes in from the right.',
    defaultDuration: len('core:RiseLeft'),
  },
  frame: rise(-1, 'core:RiseLeft'),
};

export const RiseRight: TransitionModule = {
  meta: {
    name: 'Rise right',
    description:
      'Moving on to the next step: the explainer leaves to the right and the product comes in from the left.',
    defaultDuration: len('core:RiseRight'),
  },
  frame: rise(1, 'core:RiseRight'),
};

/** Built-in transitions by component id (old ids are mapped when a timeline loads). */
export const coreTransitions: Record<string, TransitionModule> = {
  'core:BrandWipe': BrandWipe,
  'core:MatchCut': MatchCut,
  'core:Push': Push,
  'core:RiseUp': RiseUp,
  'core:RiseLeft': RiseLeft,
  'core:RiseRight': RiseRight,
};

/** The transitions in the editor's order, with when to use each (the guideline's table). */
export const transitionLooks: { id: string; name: string; hint: string; duration: number }[] = [
  { id: 'core:Push', name: 'Push', hint: 'Routine switches mid-video', duration: len('core:Push') },
  {
    id: 'core:BrandWipe',
    name: 'Brand wipe',
    hint: 'Into a new part of the series',
    duration: len('core:BrandWipe'),
  },
  {
    id: 'core:MatchCut',
    name: 'Match cut',
    hint: 'The explainer and the product show the same thing',
    duration: len('core:MatchCut'),
  },
  {
    id: 'core:RiseUp',
    name: 'Rise up',
    hint: 'A calm switch after a pause or a section card',
    duration: len('core:RiseUp'),
  },
  { id: 'core:RiseLeft', name: 'Rise left', hint: 'Going back a step', duration: len('core:RiseLeft') },
  {
    id: 'core:RiseRight',
    name: 'Rise right',
    hint: 'Moving on to the next step',
    duration: len('core:RiseRight'),
  },
];

/** Where the recording lands in an explainer by default: a centred box at 42% of the stage. */
export const DEFAULT_MORPH_TARGET = (stage: { width: number; height: number }): Rect => {
  const w = stage.width * 0.42;
  const h = stage.height * 0.42;
  return { x: (stage.width - w) / 2, y: (stage.height - h) / 2, w, h };
};
