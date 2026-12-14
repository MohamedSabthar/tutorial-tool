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

/** Something wrong with how a video opens (the guideline's Part title and Section card). */
export interface OpeningProblem {
  rule: 'opening' | 'part-title' | 'own-title';
  /** The overlay or scene at fault, or null. */
  id: string | null;
  from: number;
  to: number;
  message: string;
}

/** A section-card overlay saying what only the part title or end card says. */
const PART_WORDS = /\bpart\s+\d+\b|\bup next\b|\b\d+\s+of\s+\d+\b/i;
/** Agent-written components named as a card the kit already has. */
const OWN_CARD = /^(project|series|workspace):\w*(title|opener|intro|outro|sofar|recap|endcard)\w*$/i;

/**
 * How the video opens, by the guideline: the intro (the brand reveal), then the part title (on a
 * series part with its dot-matrix numeral). A section card (`core:TitleCard`) is a centred beat
 * between steps, never the video's title, a part label or a "next part" before the end card;
 * the kit's cards are never rebuilt.
 */
export function openingProblems(tl: Timeline): OpeningProblem[] {
  const tm = buildTimeMap(tl);
  const span = (id: string) => tm.scenes.find((x) => x.sceneId === id);
  const out: OpeningProblem[] = [];
  const e = openingEnd(tl);
  const openEnd = e >= 0 ? (span(tl.scenes[e]!.id)?.end ?? 0) : 0;
  if (e < 0)
    out.push({
      rule: 'opening',
      id: null,
      from: 0,
      to: Math.min(1, tm.duration),
      message: 'the video does not open with the intro (the brand reveal)',
    });
  else {
    const next = tl.scenes[1];
    if (next?.kind !== 'explainer' || next.component !== CARD_SCENE.partTitle) {
      const intro = span(tl.scenes[0]!.id);
      out.push({
        rule: 'part-title',
        id: null,
        from: intro?.start ?? 0,
        to: intro?.end ?? 0,
        message:
          'the intro is not followed by the part title: add it with series_card part_title (a series part shows its number as the dot-matrix numeral)',
      });
    }
  }
  // Where the closing card starts (or the video ends): a section card just before it names the next part.
  const last = tl.scenes.at(-1);
  const closeAt =
    last?.kind === 'explainer' && (last.component === CARD_SCENE.end || last.component === CARD_SCENE.outro)
      ? (span(last.id)?.start ?? tm.duration)
      : tm.duration;
  for (const o of tl.overlays) {
    const text = JSON.stringify(o.props ?? {});
    if (o.component === 'core:TitleCard' && o.end > closeAt - 10)
      out.push({
        rule: 'own-title',
        id: o.id,
        from: o.start,
        to: o.end,
        message: `${o.id} (a section card) closes the video or names the next part: the end card does that (NEXT · PART, the next part's title and its dot-matrix numeral), and the studio adds it with the opening and closing`,
      });
    else if (o.component === 'core:TitleCard' && (PART_WORDS.test(text) || o.start < openEnd + 12))
      out.push({
        rule: 'own-title',
        id: o.id,
        from: o.start,
        to: o.end,
        message: `${o.id} (a section card) is used as the video's title or a part label: the title is the part title right after the intro (series_card part_title); a section card is only a few centred words between steps`,
      });
    else if (OWN_CARD.test(o.component))
      out.push({
        rule: 'own-title',
        id: o.id,
        from: o.start,
        to: o.end,
        message: `${o.component} (${o.id}) rebuilds a card the kit has: use the part title or So far (series_card), and leave the intro and closing to the studio`,
      });
  }
  for (const s of tl.scenes)
    if (s.kind === 'explainer' && OWN_CARD.test(s.component)) {
      const sp = span(s.id);
      out.push({
        rule: 'own-title',
        id: s.id,
        from: sp?.start ?? 0,
        to: sp?.end ?? 0,
        message: `${s.component} (${s.id}) rebuilds a card the kit has: use the part title or So far (series_card), and leave the intro and closing to the studio`,
      });
    }
  return out;
}
