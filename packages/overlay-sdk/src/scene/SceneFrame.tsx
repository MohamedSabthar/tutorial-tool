import type { CSSProperties, ReactNode } from 'react';
import { z } from 'zod';
import { useGround } from '../ground';
import { groundColors } from '../identity';
import { theme } from '../theme';

/** Type sizes on the 1920×1080 stage for explainer scenes (nothing under 24 px: the identity). */
export const sceneType = { display: 76, title: 56, heading: 40, body: 30, caption: 24, small: 24 } as const;

/** Safe margin inside the frame, in stage px: the identity's 7% margin. */
export const SAFE = 134;

/**
 * The demo-video identity's grounds, flat (no pattern, no glow): Blackout for the dark theme,
 * Mist for the light one. Older names (node, wire, lit…) map onto the identity's colours so
 * scenes written against them keep working.
 */
const BLACKOUT = groundColors('blackout');
const MIST = groundColors('mist');
const THEMES = {
  'choreo-dark': {
    background: BLACKOUT.ground,
    ink: BLACKOUT.ink,
    /** Body text. */
    muted: BLACKOUT.muted,
    /** Labels and things not in play yet. */
    dim: BLACKOUT.muted,
    /** Card fill and border. */
    panel: BLACKOUT.card,
    line: BLACKOUT.line,
    /** Diagram nodes and wires at rest. */
    node: BLACKOUT.card,
    nodeLine: BLACKOUT.line,
    wire: BLACKOUT.accent,
    /** A lit card or row: the soft accent fill with an accent edge (no glow). */
    litFill: BLACKOUT.soft,
    litLine: BLACKOUT.accent,
    /** Numbers and lit text on this ground. */
    number: BLACKOUT.accent,
  },
  'choreo-light': {
    background: MIST.ground,
    ink: MIST.ink,
    muted: MIST.muted,
    dim: MIST.muted,
    panel: MIST.card,
    line: MIST.line,
    node: MIST.card,
    nodeLine: MIST.line,
    wire: MIST.accent,
    litFill: MIST.soft,
    litLine: MIST.accent,
    number: MIST.accent,
  },
} as const;
export type SceneTheme = keyof typeof THEMES;
/** Names saved before the Choreo Labs rebrand. */
type LegacySceneTheme = 'wso2-dark' | 'wso2-light';

/** Old theme names map to the new ones; anything else falls back to dark. */
export const resolveSceneTheme = (name: SceneTheme | LegacySceneTheme | undefined): SceneTheme =>
  name === 'choreo-light' || name === 'wso2-light' ? 'choreo-light' : 'choreo-dark';

/**
 * The `theme` prop of an explainer scene. Scenes saved before the rebrand say `wso2-dark` or
 * `wso2-light`; those still load (as the Choreo Labs equivalent).
 */
export const sceneThemeSchema = z
  .enum(['choreo-dark', 'choreo-light'])
  .default('choreo-dark')
  .catch((ctx) => resolveSceneTheme(ctx.input as LegacySceneTheme));

/** Colours of a scene theme, for content drawn inside the frame. */
export const scenePalette = (name: SceneTheme | LegacySceneTheme = 'choreo-dark') => ({
  ...THEMES[resolveSceneTheme(name)],
  /** Structure and things already covered: lines, lit borders, highlights in text. */
  accent: theme.color.blue,
  /** What the narration is about right now: the moving request, the current node, rules. */
  signal: theme.color.orange,
  /** The current item's edge (the identity has no glows). */
  signalGlow: `0 0 0 2px ${THEMES[resolveSceneTheme(name)].litLine}`,
  /**
   * The card the narration is on now (choreolabs.com's highlighted "The Model" card): keep the
   * blue lit fill, add an orange edge and an orange glow underneath.
   */
  nowBorder: THEMES[resolveSceneTheme(name)].litLine,
  nowShadow: 'none',
  /** A closing result (the reply): an orange pill with midnight text, like the site's CTA. */
  resultFill: THEMES[resolveSceneTheme(name)].litLine,
  resultInk: '#FFFFFF',
});

/**
 * The short orange rule that sits above a heading (choreolabs.com section headers). Put it as
 * the first child of the title block; the title animates it with its own opacity and slide.
 */
export function SceneRule({ style }: { style?: CSSProperties }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'block',
        width: 54,
        height: 4,
        marginBottom: 26,
        background: theme.color.orange,
        ...style,
      }}
    />
  );
}

/** Headline type for scene titles: Sora 600, tight, as on choreolabs.com. */
export const sceneTitleStyle = { fontWeight: 600, letterSpacing: '-0.04em', lineHeight: 1.05 } as const;

/** Small uppercase label above a heading or a group. */
export const sceneEyebrowStyle = {
  fontSize: 24,
  fontWeight: 600,
  letterSpacing: '0.04em',
  textTransform: 'uppercase',
} as const;

/**
 * The frame every explainer scene sits in: the flat ground and the 7% margins. Without `theme`
 * it is the video's ground (Mist or Blackout, from the timeline); a given theme picks one
 * (children are laid out inside them). Nothing else: the identity has no eyebrows, footers or
 * logos in explainers. `eyebrow` and `footer` are kept so older scenes still compile; they are
 * not drawn.
 */
export function SceneFrame({
  theme: given,
  children,
  style,
}: {
  theme?: SceneTheme | LegacySceneTheme;
  eyebrow?: string;
  footer?: string;
  children?: ReactNode;
  style?: CSSProperties;
}) {
  // Without a theme the scene sits on the video's ground (one ground for the whole video).
  const { ground } = useGround();
  const name = given ?? (ground === 'mist' ? 'choreo-light' : 'choreo-dark');
  const p = THEMES[resolveSceneTheme(name)];
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: p.background,
        color: p.ink,
        fontFamily: theme.font.sans,
        overflow: 'hidden',
        ...style,
      }}
    >
      {/* 7% at the sides; top and bottom stay where scenes already lay out (84 px). */}
      <div style={{ position: 'absolute', inset: `84px ${SAFE}px` }}>{children}</div>
    </div>
  );
}
