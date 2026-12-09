import type { VideoGround } from '@studio/core';

/**
 * The Choreo Labs demo-video identity (marketing's motion guideline,
 * `docs/video-identity/SKILL.md`, values from `demo-video-kit.html`). Every video is drawn on
 * one plain, flat ground: Mist (light, the default) or Blackout (dark). Use these values
 * exactly; never approximate or invent a colour.
 *
 * Colour roles:
 * - `accent` (Cobalt) marks the one thing that matters: lines, the click ring, the highlight
 *   box, step pins, the active box.
 * - `signal` (orange) appears only as a single small dot or rule, never on text, boxes or lines.
 * - `ink` for text, `muted` for secondary text, `line` for borders, `card` for boxes,
 *   `soft` for accent-tinted fills (chips, the active row).
 */

export type Ground = VideoGround;

export interface GroundColors {
  /** The flat background of the whole video. */
  ground: string;
  /** Boxes, cards, the recording card's surround. */
  card: string;
  ink: string;
  muted: string;
  line: string;
  /** Cobalt. */
  accent: string;
  /** An accent-tinted fill. */
  soft: string;
  /** The colour of the one soft drop shadow. */
  shadow: string;
}

export const grounds: Record<Ground, GroundColors> = {
  mist: {
    ground: '#EAF6FF',
    card: '#FFFFFF',
    ink: '#0B1633',
    muted: '#5A6072',
    line: '#CBD6EA',
    accent: '#1F4FFF',
    soft: '#DCE8FF',
    shadow: 'rgba(11, 22, 51, 0.14)',
  },
  blackout: {
    ground: '#050A1C',
    card: '#0B1633',
    ink: '#F4F6FA',
    muted: '#AEB6C6',
    line: '#23314F',
    accent: '#3D8BFF',
    soft: '#14224A',
    shadow: 'rgba(0, 0, 0, 0.45)',
  },
};

export const DEFAULT_GROUND: Ground = 'mist';

export const videoTheme = {
  grounds,
  /** Signal orange: one small dot or rule per frame, at most. */
  signal: '#FF4600',
  /** Text on a Cobalt fill. */
  onAccent: '#FFFFFF',
  font: {
    sans: "'Sora', system-ui, sans-serif",
    mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  },
  /** Sora weights in use: 400 for text, 600 for titles and stressed words. Nothing bolder. */
  weight: { regular: 400, semibold: 600 },
  /** Letter spacing of titles and display lines. */
  tracking: { title: '-0.02em', section: '-0.025em', tag: '0.18em' },
} as const;

export type VideoTheme = typeof videoTheme;

/** The colours for a ground (Mist when none is given). */
export function groundColors(ground: Ground = DEFAULT_GROUND): GroundColors {
  return grounds[ground];
}
