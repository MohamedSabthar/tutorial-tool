import { buildTimeMap } from './timemap';
import { insertExplainerScene, outputRemapper, remapOutputItems, removeExplainerScene } from './scenes';
import type { Timeline } from './schemas';
import { withTransitionsAround } from './transitions';

/**
 * Openers and closers (demo-video identity): the intro (the brand reveal) opens a video; the end
 * card (or, on the last part of a series, the outro) closes it. The part title and So far may
 * follow the intro: the agent adds them where they help (`withSeriesCard`). They are explainer
 * scenes with fixed lengths, so they get their own time and nothing else is on screen with them.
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

/**
 * Scenes "Add opening and closing" owns, locked against the agent: it replaces them each time
 * (the part title, So far and section cards are the agent's and yours).
 */
export const OPENER_CLOSER = new Set<string>([CARD_SCENE.intro, CARD_SCENE.end, CARD_SCENE.outro]);

/** Series cards the agent may put right after the intro (part title first, then So far). */
export const SERIES_CARDS = new Set<string>([CARD_SCENE.partTitle, CARD_SCENE.soFar]);

/** Index of the last scene of the opening (the intro and series cards after it), or -1 without an intro. */
export function openingEnd(tl: Pick<Timeline, 'scenes'>): number {
  const first = tl.scenes[0];
  if (first?.kind !== 'explainer' || first.component !== CARD_SCENE.intro) return -1;
  let e = 0;
  for (;;) {
    const s = tl.scenes[e + 1];
    if (s?.kind !== 'explainer' || !SERIES_CARDS.has(s.component)) return e;
    e++;
  }
}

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
 * intro at the start and the end card or outro at the end, with the brand wipe into the recording
 * and a rise into the closing card. Series cards already after the intro stay. Everything after an
 * inserted card moves later by its length (voice-over, captions, overlays).
 */
export function withCards(tl: Timeline, plan: CardPlan): Timeline {
  let next = tl;
  for (const s of tl.scenes)
    if (s.kind === 'explainer' && OPENER_CLOSER.has(s.component)) next = removeExplainerScene(next, s.id);
  next = insertExplainerScene(next, 0, scene(CARD_SCENE.intro, {})).timeline;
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
  next = withOpeningOut(next);
  if (closingId) next = withTransitionsAround(next, closingId);
  return next;
}

/** The timeline with fewer transitions; what plays after them keeps its place in the picture. */
function withoutTransitions(tl: Timeline, transitions: Timeline['transitions']): Timeline {
  const next = { ...tl, transitions };
  return remapOutputItems(next, outputRemapper(tl, next));
}

/** Transitions only between scenes that are next to each other (an insert or removal can leave others). */
function adjacentOnly(tl: Timeline): Timeline {
  const pairs = new Set(tl.scenes.slice(1).map((s, i) => `${tl.scenes[i]!.id}>${s.id}`));
  const transitions = tl.transitions.filter((t) => pairs.has(t.between.join('>')));
  return transitions.length === tl.transitions.length ? tl : withoutTransitions(tl, transitions);
}

/** The opening's transitions picked again: none between its cards, the brand wipe out of its last. */
function withOpeningOut(tl: Timeline): Timeline {
  let next = adjacentOnly(tl);
  const e = openingEnd(next);
  for (let i = 0; i <= e; i++) next = withTransitionsAround(next, next.scenes[i]!.id);
  return next;
}

/**
 * Puts a series card (`core:PartTitle` or `core:SoFar`) right after the intro, part title first,
 * replacing one already there; `props: null` takes it out. The opening's transitions follow.
 */
export function withSeriesCard(
  tl: Timeline,
  component: string,
  props: Record<string, unknown> | null,
): Timeline {
  if (!SERIES_CARDS.has(component)) throw new Error(`${component} is not a series card`);
  let next = tl;
  for (const s of tl.scenes)
    if (s.kind === 'explainer' && s.component === component) next = removeExplainerScene(next, s.id);
  next = withOpeningOut(next);
  if (props) {
    const e = openingEnd(next);
    if (e < 0) throw new Error('the video has no intro yet: add the opening and closing first');
    // The part title goes straight after the intro; So far at the end of the opening.
    const after = component === CARD_SCENE.partTitle ? 0 : e;
    const anchor = next.scenes[after]!.id;
    // Without the transition out of the anchor, the next scene starts where it ends.
    next = withoutTransitions(
      next,
      next.transitions.filter((t) => t.between[0] !== anchor),
    );
    const end = buildTimeMap(next).scenes.find((x) => x.sceneId === anchor)!.end;
    next = insertExplainerScene(next, end, scene(component, props)).timeline;
    next = withOpeningOut(next);
  }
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
