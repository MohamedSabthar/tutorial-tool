import { buildTimeMap } from './timemap';
import { insertExplainerScene, removeExplainerScene } from './scenes';
import type { Timeline } from './schemas';
import { withTransitionsAround } from './transitions';

/**
 * Openers and closers (demo-video identity): the intro, the part title and So far open a video;
 * the end card (or, on the last part of a series, the outro) closes it. They are explainer scenes
 * with fixed lengths, so they get their own time and nothing else is on screen with them.
 */
export const CARD_SCENE = {
  intro: 'core:Intro',
  partTitle: 'core:PartTitle',
  soFar: 'core:SoFar',
  section: 'core:SectionCard',
  end: 'core:EndCard',
  outro: 'core:Outro',
} as const;

/** The kit's length of each card, in seconds. */
export const CARD_LENGTH: Record<string, number> = {
  'core:Intro': 4.2,
  'core:PartTitle': 6.5,
  'core:SoFar': 8,
  'core:SectionCard': 4.5,
  'core:EndCard': 6,
  'core:Outro': 4.4,
};

/** Scenes "Add opening and closing" owns: it replaces them each time (section cards are yours). */
export const OPENER_CLOSER = new Set<string>([
  CARD_SCENE.intro,
  CARD_SCENE.partTitle,
  CARD_SCENE.soFar,
  CARD_SCENE.end,
  CARD_SCENE.outro,
]);

/** What a video opens and closes with, worked out from its series (see the engine's cardPlan). */
export interface CardPlan {
  partTitle: { series: string; title: string; part: number };
  /** The recap, on parts after the first. */
  soFar?: { done: string[]; current: string; line: string; part: number };
  /** The next part, on every part of a series but the last. */
  end?: { title: string; part: number; link: string };
  /** The last part of a series, or a video outside one, ends on the outro. */
  outro: boolean;
}

const scene = (component: string, props: Record<string, unknown>) => ({
  kind: 'explainer' as const,
  component,
  props,
  narration: [],
  beats: [],
  duration: CARD_LENGTH[component] ?? 5,
  estimatedDuration: CARD_LENGTH[component] ?? 5,
});

/**
 * Puts the opening and closing cards in: earlier ones go first (so this can run again), then the
 * intro, part title and So far at the start and the end card or outro at the end, with the brand
 * wipe into the recording and a rise into the closing card. Everything after an inserted card
 * moves later by its length (voice-over, captions, overlays).
 */
export function withCards(tl: Timeline, plan: CardPlan): Timeline {
  let next = tl;
  for (const s of tl.scenes)
    if (s.kind === 'explainer' && OPENER_CLOSER.has(s.component)) next = removeExplainerScene(next, s.id);
  // Inserted at 0 in reverse, so they end up as intro → part title → So far.
  const opening = [
    ...(plan.soFar ? [scene(CARD_SCENE.soFar, plan.soFar)] : []),
    scene(CARD_SCENE.partTitle, plan.partTitle),
    scene(CARD_SCENE.intro, {}),
  ];
  for (const s of opening) next = insertExplainerScene(next, 0, s).timeline;
  const closing = plan.end
    ? scene(CARD_SCENE.end, plan.end)
    : plan.outro
      ? scene(CARD_SCENE.outro, {})
      : null;
  let closingId: string | null = null;
  if (closing) {
    const r = insertExplainerScene(next, buildTimeMap(next).duration, closing);
    next = r.timeline;
    closingId = r.sceneId;
  }
  // The brand wipe out of the opening into the part; a calm rise into the closing card.
  const lastOpener = [...next.scenes]
    .reverse()
    .find((s) => s.kind === 'explainer' && OPENER_CLOSER.has(s.component) && s.id !== closingId);
  if (lastOpener) next = withTransitionsAround(next, lastOpener.id);
  if (closingId) next = withTransitionsAround(next, closingId);
  return next;
}

/** The cards' props brought up to date with the plan (series renamed, parts reordered), in place. */
export function refreshCards(tl: Timeline, plan: CardPlan): Timeline {
  const props: Record<string, Record<string, unknown> | undefined> = {
    [CARD_SCENE.partTitle]: plan.partTitle,
    [CARD_SCENE.soFar]: plan.soFar,
    [CARD_SCENE.end]: plan.end,
  };
  let changed = false;
  const scenes = tl.scenes.map((s) => {
    const p = s.kind === 'explainer' ? props[s.component] : undefined;
    if (!p || s.kind !== 'explainer' || JSON.stringify({ ...s.props, ...p }) === JSON.stringify(s.props))
      return s;
    changed = true;
    return { ...s, props: { ...s.props, ...p } };
  });
  return changed ? { ...tl, scenes } : tl;
}
