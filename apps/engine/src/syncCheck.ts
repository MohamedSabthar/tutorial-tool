import { buildTimeMap, cueToken, findCue, voiceSpans, type RecorderEvent, type Timeline } from '@studio/core';
import { contactSheet } from './overlayCheck';
import type { HeadlessStage } from './render';

/**
 * check_sync: the voice-over against the picture, action by action. Every click, key and
 * typed value of the recording is placed on the video's clock next to the word that names it
 * (its cue word in a paced take, otherwise the first word of the step's narration that matches
 * its label), with the words being spoken at that moment and the frame it shows. The agent goes
 * through it frame by frame and aligns voice and picture with freezes, cuts of dead time and
 * moved lines; nothing is sped up.
 */

/** An action this much before its word reads as the picture running ahead of the voice. */
export const EARLY = 0.3;
/** An action this much after its word reads as the voice running ahead of the picture. */
export const LATE = 0.6;
/** Most frames one check sends (ask for steps to see the rest). */
const MAX_FRAMES = 12;

export interface SyncAction {
  stepId: string;
  /** Output seconds. */
  at: number;
  what: string;
  /** The word that names it, where it is spoken (output seconds), and how it was matched. */
  word: string | null;
  wordAt: number | null;
  match: 'cue' | 'name' | null;
  /** Seconds the action happens after its word (negative: before it). */
  offset: number | null;
  /** The words spoken around it ("(no voice)" when nothing is). */
  spoken: string;
}

export interface SyncStep {
  stepId: string;
  title: string;
  start: number;
  end: number;
  lines: { id: string; start: number; end: number; text: string }[];
  actions: SyncAction[];
}

export interface SyncIssue {
  stepId: string | null;
  at: number;
  message: string;
}

export interface SyncReport {
  steps: SyncStep[];
  issues: SyncIssue[];
}

const r2 = (n: number) => Math.round(n * 100) / 100;
export const clock = (t: number) => {
  const m = Math.floor(t / 60);
  return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`;
};
/** Words too common to tie an action to. */
const COMMON = new Set([
  'the',
  'and',
  'for',
  'with',
  'this',
  'that',
  'your',
  'you',
  'from',
  'into',
  'button',
  'panel',
]);
const clip = (s: string, n = 28) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** What an action does, in a few words. */
function describe(e: Extract<RecorderEvent, { kind: 'click' | 'type' | 'key' }>): string {
  if (e.kind === 'click') return `click "${clip(e.target)}"`;
  if (e.kind === 'type') return `type "${clip(e.text, 20)}" in "${clip(e.target, 20)}"`;
  return `press ${e.key}`;
}

/** The video's actions next to their words, step by step, and what is out of sync. */
export function syncReport(tl: Timeline, events: RecorderEvent[]): SyncReport {
  const tm = buildTimeMap(tl);
  const spans = voiceSpans(tl, tm);
  const issues: SyncIssue[] = [];
  // Every spoken word on the video's clock.
  const allWords = spans.flatMap(({ line, start }) =>
    line.words.map((w) => ({ w: w.w, start: start + w.start, end: start + w.end, owner: line.owner })),
  );
  const spokenAround = (t: number) => {
    const near = allWords.filter((w) => w.end >= t - 0.8 && w.start <= t + 0.8).map((w) => w.w);
    return near.length ? near.join(' ') : '(no voice)';
  };
  const out = (take: string, t: number) => tm.toOutput(take, t)[0];

  const steps: SyncStep[] = [];
  for (const step of tl.steps) {
    const start = out(step.take, step.from);
    if (start === undefined) continue;
    const endTake = tm.toOutput(step.take, step.to - 0.01)[0];
    const end = endTake ?? start;
    const lines = spans
      .filter((s) => s.line.owner === step.id)
      .map((s) => ({ id: s.line.id, start: r2(s.start), end: r2(s.end), text: s.line.text }));
    const words = allWords.filter((w) => w.owner === step.id).sort((a, b) => a.start - b.start);
    let next = 0;
    const actions: SyncAction[] = [];
    for (const e of events) {
      if (e.kind !== 'click' && e.kind !== 'type' && e.kind !== 'key') continue;
      if (e.stepId !== step.id) continue;
      const at = out(step.take, e.t);
      if (at === undefined) continue; // cut out of the video
      let idx = -1;
      let match: SyncAction['match'] = null;
      const cue = e.kind !== 'type' ? e.cue?.word : undefined;
      if (cue) {
        idx = findCue(words, cue, next);
        if (idx >= 0) match = 'cue';
      }
      if (idx < 0 && e.kind !== 'key') {
        const tokens = e.target
          .split(/\s+/)
          .map(cueToken)
          .filter((x) => x.length >= 3 && !COMMON.has(x));
        const found = tokens.map((x) => findCue(words, x, next)).filter((i) => i >= 0);
        if (found.length) {
          idx = Math.min(...found);
          match = 'name';
        }
      }
      const w = idx >= 0 ? words[idx]! : null;
      if (idx >= 0) next = idx + 1;
      const offset = w ? r2(at - w.start) : null;
      const what = describe(e);
      actions.push({
        stepId: step.id,
        at: r2(at),
        what,
        word: w?.w ?? null,
        wordAt: w ? r2(w.start) : null,
        match,
        offset,
        spoken: spokenAround(at),
      });
      if (w && offset !== null && offset < -EARLY)
        issues.push({
          stepId: step.id,
          at: r2(at),
          message: `${what} happens ${(-offset).toFixed(1)} s before "${w.w}" is said: the picture runs ahead of the voice`,
        });
      if (w && offset !== null && offset > LATE)
        issues.push({
          stepId: step.id,
          at: r2(at),
          message: `${what} happens ${offset.toFixed(1)} s after "${w.w}" is said: the voice runs ahead of the picture`,
        });
    }
    // A line still speaking once the next step's picture has started.
    const nextStart = tl.steps
      .map((s) => out(s.take, s.from))
      .filter((t): t is number => t !== undefined && t > start + 0.01)
      .sort((a, b) => a - b)[0];
    for (const l of lines)
      if (nextStart !== undefined && l.end > nextStart + 0.1)
        issues.push({
          stepId: step.id,
          at: r2(nextStart),
          message: `the line "${clip(l.text, 40)}" is still speaking ${(l.end - nextStart).toFixed(1)} s into the next step`,
        });
    steps.push({ stepId: step.id, title: step.title, start: r2(start), end: r2(end), lines, actions });
  }

  // Sped-up recording: the voice can't stay on a picture that runs fast. Neighbouring pieces
  // join into one stretch.
  const fast: { start: number; end: number; rates: number[]; manual: boolean }[] = [];
  for (const span of tm.segments) {
    const seg = span.segment;
    if (seg.kind !== 'speed' || Math.abs(seg.rate - 1) < 0.01) continue;
    const prev = fast.at(-1);
    if (prev && span.start - prev.end < 0.05) {
      prev.end = span.end;
      prev.rates.push(seg.rate);
      prev.manual ||= !!seg.manual;
    } else fast.push({ start: span.start, end: span.end, rates: [seg.rate], manual: !!seg.manual });
  }
  for (const f of fast) {
    const lo = Math.min(...f.rates);
    const hi = Math.max(...f.rates);
    const rate = lo === hi ? `${r2(hi)}×` : `${r2(lo)}–${r2(hi)}×`;
    issues.push({
      stepId: null,
      at: r2(f.start),
      message: `${clock(f.start)}–${clock(f.end)} plays at ${rate} (sped up${f.manual ? ' by hand' : ''}): play it as recorded (edit_recording "normal") and fix the timing with freezes, cuts of dead time and moved lines, unless the user asked for that speed`,
    });
  }
  issues.sort((a, b) => a.at - b.at);
  return { steps, issues };
}

/** The report as text for the agent, one block per step. */
export function syncText(r: SyncReport, only?: string[]): string {
  const steps = only?.length ? r.steps.filter((s) => only.includes(s.stepId)) : r.steps;
  const blocks = steps.map((s) => {
    const head = `${s.stepId} "${s.title}" ${clock(s.start)}–${clock(s.end)}`;
    const lines = s.lines.map((l) => `  voice ${l.id} ${clock(l.start)}–${clock(l.end)}: "${l.text}"`);
    const acts = s.actions.map((a) => {
      const word =
        a.word === null
          ? 'no word names it'
          : `"${a.word}" said at ${clock(a.wordAt!)} (${a.match === 'cue' ? 'its cue' : 'by name'}), ${a.offset! >= 0 ? '+' : ''}${a.offset!.toFixed(2)} s`;
      return `  ${clock(a.at)} ${a.what} · ${word} · hearing: "${a.spoken}"`;
    });
    return [head, ...lines, ...(acts.length ? acts : ['  (no clicks or keys)'])].join('\n');
  });
  const issues = r.issues.filter((i) => !only?.length || i.stepId === null || only.includes(i.stepId));
  return [
    issues.length
      ? `Out of sync (${issues.length}):\n${issues.map((i) => `- ${clock(i.at)}${i.stepId ? ` ${i.stepId}` : ''}: ${i.message}`).join('\n')}`
      : 'In sync: every action lands on its word (within the tolerance), no line runs into the next step and nothing is sped up.',
    ...blocks,
  ].join('\n\n');
}

/**
 * Frames at the actions (the steps asked for, or the out-of-sync ones first), as a contact sheet
 * labelled with the time, the action and what is being said.
 */
export async function syncFrames(
  stage: Pick<HeadlessStage, 'render'>,
  slug: string,
  r: SyncReport,
  only?: string[],
): Promise<{ sheet: Buffer | null; labels: string[]; total: number }> {
  const actions = r.steps.filter((s) => !only?.length || only.includes(s.stepId)).flatMap((s) => s.actions);
  const flagged = new Set(r.issues.map((i) => `${i.stepId}@${i.at}`));
  const ordered = only?.length
    ? actions
    : [
        ...actions.filter((a) => flagged.has(`${a.stepId}@${a.at}`)),
        ...actions.filter((a) => !flagged.has(`${a.stepId}@${a.at}`)),
      ];
  const pick = ordered.slice(0, MAX_FRAMES).sort((a, b) => a.at - b.at);
  if (!pick.length) return { sheet: null, labels: [], total: actions.length };
  const frames = await stage.render(
    slug,
    pick.map((a) => r2(Math.max(0, a.at - 0.03))),
  );
  const labels = pick.map((a) => `${clock(a.at)} ${a.what} - hearing "${clip(a.spoken, 30)}"`);
  const sheet = await contactSheet(frames.map((f, i) => ({ png: f.png, label: labels[i]! })));
  return { sheet, labels, total: actions.length };
}
