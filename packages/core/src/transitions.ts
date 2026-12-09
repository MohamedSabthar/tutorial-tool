import { outputRemapper, remapOutputItems } from './scenes';
import type { Scene, Timeline, Transition } from './schemas';

/**
 * Transitions of the demo-video identity: the brand wipe, A · Match cut, B · Push and C · Rise
 * (up, left, right). One per change between explainer and recording; never between two
 * recording steps.
 */
export const TRANSITION = {
  wipe: 'core:BrandWipe',
  match: 'core:MatchCut',
  push: 'core:Push',
  riseUp: 'core:RiseUp',
  riseLeft: 'core:RiseLeft',
  riseRight: 'core:RiseRight',
} as const;

/** Each transition's length in seconds, from the kit's timings. */
export const TRANSITION_LENGTH: Record<string, number> = {
  'core:BrandWipe': 0.9,
  'core:MatchCut': 1.4,
  'core:Push': 0.85,
  'core:RiseUp': 1.2,
  'core:RiseLeft': 1.4,
  'core:RiseRight': 1.4,
};

/** The cards a video opens with: leaving them is moving into a new part (the brand wipe). */
const OPENERS = new Set(['core:Intro', 'core:PartTitle', 'core:SoFar']);

/**
 * The transition for a switch, chosen by its job (the guideline's "which one when"): the brand
 * wipe into a new part, rise up after a section card or into a closing card, push for routine
 * switches. None between two recording scenes, or between two cards.
 */
export function pickTransition(from: Scene, to: Scene): string | null {
  if (from.kind === 'recording' && to.kind === 'recording') return null;
  if (from.kind === 'explainer' && to.kind === 'explainer') return null;
  if (from.kind === 'explainer' && OPENERS.has(from.component)) return TRANSITION.wipe;
  if (from.kind === 'explainer' && from.component === 'core:SectionCard') return TRANSITION.riseUp;
  if (to.kind === 'explainer' && (to.component === 'core:EndCard' || to.component === 'core:Outro'))
    return TRANSITION.riseUp;
  return TRANSITION.push;
}

/**
 * Adds the default transitions on both sides of a scene (where its neighbour is a recording),
 * replacing any there. Transitions overlap the scenes, so later items move by what the video
 * actually lost.
 */
export function withTransitionsAround(tl: Timeline, sceneId: string): Timeline {
  const i = tl.scenes.findIndex((s) => s.id === sceneId);
  if (i < 0) return tl;
  const pairs = [
    [tl.scenes[i - 1], tl.scenes[i]],
    [tl.scenes[i], tl.scenes[i + 1]],
  ] as const;
  const add: Transition[] = [];
  for (const [a, b] of pairs) {
    if (!a || !b) continue;
    const component = pickTransition(a, b);
    if (component)
      add.push({
        id: `tr-${a.id}-${b.id}`,
        between: [a.id, b.id],
        component,
        duration: TRANSITION_LENGTH[component] ?? 1,
      });
  }
  const touched = new Set(add.map((t) => t.between.join('>')));
  const next: Timeline = {
    ...tl,
    transitions: [...tl.transitions.filter((t) => !touched.has(t.between.join('>'))), ...add],
  };
  return remapOutputItems(next, outputRemapper(tl, next));
}
