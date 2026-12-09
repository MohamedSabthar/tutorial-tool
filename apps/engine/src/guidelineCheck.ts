import type { Rect, Timeline } from '@studio/core';
import { guidelineIssues, type TextSample } from '@studio/overlay-sdk';
import { pointerClashes } from '@studio/overlays-core';

/**
 * The demo-video identity's checklist, as far as the engine can prove it: from rendered frames
 * (text size, orange text, caption zone, explainer margins; see overlay-sdk `guidelineIssues`)
 * and from the timeline (one pointer per target, callouts of four words at most, the part ends on
 * its closing card). Used by check_overlay, check_scene and check_video.
 */

/** Components the caption-zone rule doesn't apply to: the captions, and the kit's own cards. */
const CAPTION_ZONE_OK = new Set(['core:Captions', 'core:EndCard', 'core:Intro', 'core:Outro']);

/** Problems in the measured text of one component across frames, deduplicated. */
export function frameIssues(
  frames: { t: number; audit?: Record<string, TextSample[]> }[],
  id: string,
  component: string,
  scene: boolean,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const f of frames)
    for (const msg of guidelineIssues(f.audit?.[id] ?? [], {
      scene,
      captionZone: CAPTION_ZONE_OK.has(component),
    }))
      if (!seen.has(msg)) {
        seen.add(msg);
        out.push(`at ${f.t.toFixed(2)} s: ${msg}`);
      }
  return out;
}

/** An overlay's target, comparable between overlays: its step's box, or its rect on the stage. */
function targetOf(tl: Timeline, o: Timeline['overlays'][number]): Rect | null {
  if (o.anchor) return tl.steps.find((s) => s.id === o.anchor!.stepId)?.bbox ?? null;
  return (o as { rect?: Rect }).rect ?? null;
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Timeline rules, for every overlay or only `ids`. */
export function timelineIssues(tl: Timeline, ids?: string[]): string[] {
  const out: string[] = [];
  const named = (id: string) => {
    const o = tl.overlays.find((x) => x.id === id);
    return o ? `${o.component.replace(/^core:/, '')} ${id}` : id;
  };
  const clashes = pointerClashes(
    tl.overlays.map((o) => ({
      id: o.id,
      component: o.component,
      start: o.start,
      end: o.end,
      author: o.author,
      anchor: targetOf(tl, o),
    })),
  );
  const reported = new Set<string>();
  for (const [a, b] of clashes) {
    if (ids && !ids.includes(a) && !ids.includes(b)) continue;
    const key = [a, b].sort().join('|');
    if (reported.has(key)) continue;
    reported.add(key);
    out.push(
      `${named(a)} and ${named(b)} point at the same target at the same time: one pointer per target (the click ring inside a zoom is the only pair)`,
    );
  }
  for (const o of tl.overlays) {
    if (ids && !ids.includes(o.id)) continue;
    if (o.component !== 'core:Callout') continue;
    const p = o.props as { title?: string; text?: string };
    const n = words(`${p.title ?? ''} ${p.text ?? ''}`);
    if (n > 4) out.push(`${named(o.id)} has ${n} words: a callout is four words at most`);
  }
  return out;
}

/** The part ends on its closing card: the end card, or the outro on the last part. */
export function closingIssue(tl: Timeline): string | null {
  const last = tl.scenes.at(-1);
  if (!last || last.kind !== 'explainer')
    return 'the video ends on a recording: add the opening and closing (⋯ in the Studio, or cards.apply) so it ends on the end card or the outro';
  if (last.component !== 'core:EndCard' && last.component !== 'core:Outro')
    return `the video ends on ${last.component}: it should end on the end card, or on the outro when it is the last part`;
  return null;
}
