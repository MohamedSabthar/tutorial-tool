import { OPENER_CLOSER, openingEnd } from './cards';
import type { Timeline } from './schemas';

/**
 * The parts of a video that carry the demo-video identity and belong to the studio and the user,
 * never to the agent: the opening and closing cards (the intro, the end card or outro; what they
 * show, how long, and where they sit), the transitions into the closing card and out of the
 * opening (the intro and any series cards the agent put after it), the ground and the freeze-zoom
 * setting. Every video made by anyone opens, closes and sits on its ground
 * the same way; the agent works on what is between.
 */

const NAMES: Record<string, string> = {
  'core:Intro': 'the intro',
  'core:EndCard': 'the end card',
  'core:Outro': 'the outro',
};

/** The cards with what the identity fixes about them, in order. */
function cards(tl: Timeline) {
  const n = tl.scenes.length;
  return tl.scenes.flatMap((s, i) =>
    s.kind === 'explainer' && OPENER_CLOSER.has(s.component)
      ? [
          {
            id: s.id,
            component: s.component,
            props: s.props,
            duration: s.duration,
            // Openers count from the start, closers from the end, so the agent may add scenes
            // between them but never before the opening or after the closing.
            at: s.component === 'core:EndCard' || s.component === 'core:Outro' ? i - n : i,
          },
        ]
      : [],
  );
}

/**
 * Each card's transitions by side and kind (not by neighbour: the agent may add a scene next to a
 * card). The intro's way out is the opening's: series cards may sit between it and the wipe.
 */
const cardTransitions = (tl: Timeline, ids: string[]) => {
  const intro = openingEnd(tl) >= 0 ? tl.scenes[0]!.id : null;
  const last = intro ? tl.scenes[openingEnd(tl)]!.id : null;
  return Object.fromEntries(
    ids.map((id) => [
      id,
      tl.transitions
        .flatMap((t) =>
          t.between[0] === (id === intro ? last : id)
            ? [`out ${t.component} ${t.duration}`]
            : t.between[1] === id
              ? [`in ${t.component} ${t.duration}`]
              : [],
        )
        .sort(),
    ]),
  );
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Why `after` breaks the locked identity of `before`, or null when it keeps it. Used on every
 * change the agent makes; the user and the studio change these freely.
 */
export function identityLockIssue(before: Timeline, after: Timeline): string | null {
  const problems: string[] = [];
  const a = cards(before);
  const b = cards(after);
  if (!same(a, b)) {
    const byId = new Map(b.map((c) => [c.id, c]));
    const what = new Set<string>();
    for (const c of a) {
      const now = byId.get(c.id);
      const name = NAMES[c.component] ?? c.component;
      if (!now) what.add(`removed ${name}`);
      else if (!same(now, c))
        what.add(
          !same(now.props, c.props)
            ? `changed what ${name} shows`
            : now.duration !== c.duration
              ? `changed how long ${name} is`
              : `moved ${name} (scenes go after the opening cards and before the closing card)`,
        );
    }
    const had = new Set(a.map((c) => c.id));
    for (const c of b) if (!had.has(c.id)) what.add(`added ${NAMES[c.component] ?? c.component}`);
    problems.push(what.size ? [...what].join(', ') : 'changed the opening or closing cards');
  }
  const both = a.map((c) => c.id).filter((id) => b.some((x) => x.id === id));
  if (!same(cardTransitions(before, both), cardTransitions(after, both)))
    problems.push('changed a transition into or out of the opening or closing cards');
  if (before.ground !== after.ground) problems.push(`changed the ground to ${after.ground}`);
  if (before.holdZoom !== after.holdZoom) problems.push('changed the freeze zoom setting');
  if (!problems.length) return null;
  return `This change ${problems.join('; ')}. The intro, the closing card, their transitions, the ground and the freeze zoom are the demo-video identity: every video keeps them as the studio sets them, so the agent never changes them. Leave them as they are and change only what is between (the part title and So far after the intro are yours: series_card); if the user asks for a change there, tell them to make it in the editor.`;
}
