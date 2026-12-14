import { z } from 'zod';

/**
 * Brand check: a review of a video against the demo-video identity (the identity skill's
 * SKILL.md and the kit). Measured on every frame by the engine, optionally reviewed by eye by the
 * agent; the user picks items and sends them to the agent to fix.
 */

/** The rules a brand check reports, with the words the user sees and the guideline they quote. */
export const BRAND_RULES = {
  'text-size': {
    title: 'Text too small',
    severity: 'error',
    guideline: 'Nothing under 24 px at 1080p.',
  },
  'orange-text': {
    title: 'Orange text',
    severity: 'error',
    guideline: 'Signal orange appears only as one small dot or rule, never on text, boxes or lines.',
  },
  truncated: {
    title: 'Text shortened with "…"',
    severity: 'error',
    guideline: 'Text fits its box: shorten the words or give it more room.',
  },
  'cut-off': {
    title: 'Text cut off',
    severity: 'error',
    guideline: 'Text fits its box: shorten the words or grow the box.',
  },
  'box-spill': {
    title: 'Text spills out of its box',
    severity: 'error',
    guideline: 'A box grows with its text; 20 px padding on every side.',
  },
  'box-padding': {
    title: 'Text touches its box',
    severity: 'warning',
    guideline: 'Box padding is 20 px on every side (chips 13 px).',
  },
  'caption-zone': {
    title: 'In the caption zone',
    severity: 'error',
    guideline: 'The bottom 15% of the frame is left to captions.',
  },
  margins: {
    title: 'Outside the side margins',
    severity: 'error',
    guideline: 'Explainers keep 134 px (7%) side margins.',
  },
  'top-margin': {
    title: 'Too close to the top',
    severity: 'error',
    guideline: 'Explainers keep 5% clear at the top.',
  },
  'frame-edge': {
    title: 'Cut off by the frame edge',
    severity: 'error',
    guideline: 'Everything that matters sits inside the frame.',
  },
  overlap: {
    title: 'Text over text',
    severity: 'error',
    guideline: 'Text never sits on other text.',
  },
  font: {
    title: 'Wrong typeface',
    severity: 'error',
    guideline: 'Sora for every word on screen (a monospace face only for code).',
  },
  weight: {
    title: 'Wrong weight',
    severity: 'warning',
    guideline: 'Sora 400 for text, 600 for titles and stressed words; nothing bolder.',
  },
  'text-colour': {
    title: 'Text colour not in the palette',
    severity: 'error',
    guideline: 'Ink for text, muted for secondary text, Cobalt for what matters, white on Cobalt.',
  },
  'off-palette': {
    title: 'Colour not in the palette',
    severity: 'warning',
    guideline:
      "Use the ground's colours exactly (ground, card, ink, muted, line, Cobalt, soft); never invent a colour.",
  },
  'orange-shape': {
    title: 'Orange used as a fill',
    severity: 'error',
    guideline: 'Signal orange is only one small dot or rule, never a box, line or fill.',
  },
  'orange-count': {
    title: 'More than one orange mark',
    severity: 'warning',
    guideline: 'One small orange dot or rule per frame, at most.',
  },
  gradient: {
    title: 'Gradient',
    severity: 'error',
    guideline: 'One flat ground per video: no gradients, glows or dot grids.',
  },
  ground: {
    title: 'Wrong ground',
    severity: 'error',
    guideline: 'One plain, flat ground for the whole video (Mist, or Blackout).',
  },
  'logo-text': {
    title: 'Company name typed as the logo',
    severity: 'error',
    guideline: 'Draw the logo with the logo component; never type the company name as a logo.',
  },
  subpixel: {
    title: 'Text on a half pixel',
    severity: 'warning',
    guideline: 'Every move ends exactly on its final value; text sits on whole pixels, never half pixels.',
  },
  drift: {
    title: 'Text drifts',
    severity: 'error',
    guideline: 'Text never moves unless it is animating: no drift, slow zoom, pan or idle bob.',
  },
  'one-pointer': {
    title: 'Two pointers on one target',
    severity: 'error',
    guideline: 'One pointer per target (the click ring inside a zoom is the only pair).',
  },
  'callout-words': {
    title: 'Callout too long',
    severity: 'warning',
    guideline: 'A callout is four words at most, with its step number.',
  },
  closing: {
    title: 'Wrong ending',
    severity: 'warning',
    guideline: 'Each part ends on its end card; the last part ends on the outro.',
  },
  opening: {
    title: 'No intro',
    severity: 'warning',
    guideline: 'Every video opens with the logo intro (the brand reveal).',
  },
  'part-title': {
    title: 'No part title',
    severity: 'error',
    guideline:
      'The part title opens each part, right after the intro: series line, title and the part number as a big dot-matrix numeral, on the 134 px margin. Nothing else on screen.',
  },
  'own-title': {
    title: 'Homemade title or card',
    severity: 'error',
    guideline:
      'The title is the part title; a section card is a plain beat between steps (a few words, centred). Never rebuild the part title, So far, intro or end card.',
  },
  'caption-length': {
    title: 'Caption too long',
    severity: 'warning',
    guideline: 'Captions are one line of 42 characters at most.',
  },
  'caption-time': {
    title: 'Caption too short on screen',
    severity: 'warning',
    guideline: 'A caption stays long enough to read.',
  },
  render: {
    title: 'Failed to draw',
    severity: 'error',
    guideline: 'Every overlay and scene renders.',
  },
  visual: {
    title: 'Seen by eye',
    severity: 'warning',
    guideline: 'The demo-video identity (SKILL.md and the kit).',
  },
} as const satisfies Record<string, { title: string; severity: 'error' | 'warning'; guideline: string }>;

export type BrandRule = keyof typeof BRAND_RULES;

/**
 * What the agent does with an item of a rule on the locked identity (the cards; see
 * `identityLockIssue`): the user fixes these in the editor, the agent only says so.
 */
export const BRAND_USER_FIXES: Partial<Record<BrandRule, string>> = {
  closing:
    'The opening and closing cards are the studio\'s: do not add, move or change them. Tell the user to click "Add opening and closing" in the editor.',
  opening:
    'The intro is the studio\'s: do not add, move or change it. Tell the user to click "Add opening and closing" in the editor.',
};
export const BrandRuleId = z.enum(Object.keys(BRAND_RULES) as [BrandRule, ...BrandRule[]]);

export const BrandBox = z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() });
export type BrandBox = z.infer<typeof BrandBox>;

export const BrandItemStatus = z.enum(['open', 'sent', 'fixed', 'ignored']);
export type BrandItemStatus = z.infer<typeof BrandItemStatus>;

export const BrandItem = z.object({
  /** Unique in the report: the fingerprint and where it starts. */
  id: z.string(),
  /** The same problem in later runs (rule, component, text): ignoring carries over by it. */
  fingerprint: z.string(),
  rule: BrandRuleId,
  severity: z.enum(['error', 'warning']),
  /** Measured by the engine, or seen by the agent's visual review. */
  source: z.enum(['measured', 'visual']),
  /** Output seconds the problem is on screen. */
  from: z.number(),
  to: z.number(),
  /** The overlay or scene it is in, when known. */
  target: z.object({ id: z.string(), component: z.string() }).nullable(),
  /** Where on the 1920 × 1080 frame. */
  box: BrandBox.nullable(),
  message: z.string(),
  /** The frame at `from` with the box drawn, relative to the project. */
  image: z.string().nullable(),
  status: BrandItemStatus,
  /** The note it was sent to the agent as. */
  noteId: z.string().optional(),
});
export type BrandItem = z.infer<typeof BrandItem>;

export const BrandRange = z.object({ from: z.number().min(0), to: z.number().min(0) });
export type BrandRange = z.infer<typeof BrandRange>;

export const BrandReport = z.object({
  slug: z.string(),
  runAt: z.number(),
  /**
   * A hash of the timeline the report was made from (notes left out, see `brandTimelineHash`): a
   * later edit makes the report out of date.
   */
  timelineHash: z.string(),
  /** The last range checked; null for the whole video. */
  range: BrandRange.nullable(),
  frames: z.number(),
  durationMs: z.number(),
  /** Whether the agent's visual review ran with it. */
  visual: z.boolean(),
  /** A note when the visual review couldn't run or ended early. */
  note: z.string().optional(),
  items: z.array(BrandItem),
  /** Fingerprints the user ignored: they stay ignored in later runs. */
  ignored: z.array(z.string()).default([]),
});
export type BrandReport = z.infer<typeof BrandReport>;

export const BrandProgress = z.object({
  slug: z.string(),
  state: z.enum(['measuring', 'imaging', 'reviewing', 'done', 'failed', 'stopped']),
  done: z.number(),
  total: z.number(),
  message: z.string(),
});
export type BrandProgress = z.infer<typeof BrandProgress>;

/** A stable hash (FNV-1a) of a string, base 36. */
export function hashString(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** JSON with object keys sorted, so the same value gives the same text in the app and the engine. */
export function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object')
    return `{${Object.keys(v)
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}

/** The timeline as the brand check sees it: notes left out (sending items changes only those). */
export function brandTimelineHash(tl: object): string {
  return hashString(stableJson({ ...tl, annotations: [] }));
}
