import type { Rect } from '@studio/core';

/** Overlays that point at one target on the recording. */
export const POINTERS = new Set(['core:Arrow', 'core:Box', 'core:Highlight', 'core:Callout', 'core:StepPin']);

interface Placed {
  id: string;
  component: string;
  start: number;
  end: number;
  author?: string;
  anchor: Rect | null;
}

/** Two boxes mark the same target when they overlap by at least half of the smaller one. */
export function sameTarget(a: Rect, b: Rect): boolean {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return false;
  return w * h >= 0.5 * Math.min(a.w * a.h, b.w * b.h);
}

/**
 * The guideline's "one pointer per target": two pointers on the same target at the same time,
 * or a pointer inside a zoom on its target (the click ring is the only marker allowed there).
 * Automatic zooms follow every click, so only zooms added by hand or by the agent count.
 * Returns, for each overlay that breaks the rule, the id of the overlay it clashes with.
 */
export function pointerClashes(overlays: Placed[]): Map<string, string> {
  const marks = overlays.filter(
    (o) => o.anchor && (POINTERS.has(o.component) || (o.component === 'core:Zoom' && o.author !== 'auto')),
  );
  const out = new Map<string, string>();
  for (let i = 0; i < marks.length; i++) {
    for (let j = i + 1; j < marks.length; j++) {
      const a = marks[i]!;
      const b = marks[j]!;
      if (a.component === 'core:Zoom' && b.component === 'core:Zoom') continue;
      if (Math.min(a.end, b.end) - Math.max(a.start, b.start) <= 0.05) continue;
      if (!sameTarget(a.anchor!, b.anchor!)) continue;
      if (!out.has(a.id)) out.set(a.id, b.id);
      if (!out.has(b.id)) out.set(b.id, a.id);
    }
  }
  return out;
}
