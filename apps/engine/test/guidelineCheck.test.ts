import { describe, expect, it } from 'vitest';
import type { Timeline } from '@studio/core';
import { guidelineIssues } from '@studio/overlay-sdk';
import { closingIssue, frameIssues, timelineIssues } from '../src/guidelineCheck';

const sample = (over: Partial<Parameters<typeof guidelineIssues>[0][number]> = {}) => ({
  text: 'Add Tool',
  size: 34,
  color: 'rgb(11, 22, 51)',
  x: 400,
  y: 300,
  w: 200,
  h: 40,
  ...over,
});

describe('frame rules', () => {
  it('pass text that follows the guideline', () => {
    expect(guidelineIssues([sample()], { scene: true })).toEqual([]);
  });

  it('flag small text, orange text and text in the caption zone', () => {
    expect(guidelineIssues([sample({ size: 18 })])[0]).toMatch(/18 px: nothing under 24 px/);
    expect(guidelineIssues([sample({ color: 'rgb(255, 70, 0)' })])[0]).toMatch(/orange/);
    expect(guidelineIssues([sample({ y: 950 })])[0]).toMatch(/caption zone/);
    expect(guidelineIssues([sample({ y: 950 })], { captionZone: true })).toEqual([]);
  });

  it('flag text that spills out of, touches or is cut off by its box, and text on text', () => {
    const box = { x: 380, y: 280, w: 240, h: 80 };
    expect(guidelineIssues([sample({ box })], { scene: true })).toEqual([]);
    expect(guidelineIssues([sample({ box: { ...box, w: 150 } })])[0]).toMatch(/spills out of its box/);
    expect(guidelineIssues([sample({ box: { ...box, x: 395, w: 210 } })])[0]).toMatch(
      /touches its box's border/,
    );
    expect(guidelineIssues([sample({ cut: true })])[0]).toMatch(/cut off by its container/);
    expect(guidelineIssues([sample({ truncated: true })])[0]).toMatch(/shortened with "…"/);
    expect(guidelineIssues([sample(), sample({ text: 'Remove', x: 450, y: 310 })])).toEqual([
      '"Add Tool" overlaps "Remove": move one of them or give them more room',
    ]);
    // Neighbours on one line (or a word running into the next) don't count.
    expect(guidelineIssues([sample(), sample({ text: 'next', x: 598 })])).toEqual([]);
  });

  it('keep explainer text inside the 7% margins and clear of the top', () => {
    expect(guidelineIssues([sample({ x: 90 })], { scene: true })[0]).toMatch(/7% side margins/);
    expect(guidelineIssues([sample({ y: 20 })], { scene: true })[0]).toMatch(/top/);
    // Overlays may sit anywhere on the frame, but not off it.
    expect(guidelineIssues([sample({ x: 90 })])).toEqual([]);
    expect(guidelineIssues([sample({ x: 1800 })])[0]).toMatch(/cut off/);
  });

  it('report each problem once across frames, with when', () => {
    const frames = [1, 2].map((t) => ({ t, audit: { o1: [sample({ size: 20 })] } }));
    expect(frameIssues(frames, 'o1', 'project:Badge', false)).toEqual([
      'at 1.00 s: "Add Tool" is 20 px: nothing under 24 px at 1080p',
    ]);
  });
});

describe('timeline rules', () => {
  const tl = (overlays: unknown[], scenes: unknown[] = []) =>
    ({
      steps: [{ id: 's1', bbox: { x: 100, y: 100, w: 200, h: 60 } }],
      overlays,
      scenes,
    }) as unknown as Timeline;
  const ov = (id: string, component: string, start: number, end: number, props = {}) => ({
    id,
    component,
    start,
    end,
    author: 'agent',
    anchor: { stepId: 's1', target: 'primary' },
    props,
  });

  it('flag two pointers on one target at once', () => {
    const issues = timelineIssues(tl([ov('a', 'core:Arrow', 1, 3), ov('b', 'core:Box', 2, 4)]));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/one pointer per target/);
    expect(timelineIssues(tl([ov('a', 'core:Arrow', 1, 3), ov('b', 'core:Box', 5, 6)]))).toEqual([]);
  });

  it('keep callouts to four words', () => {
    expect(
      timelineIssues(
        tl([ov('c', 'core:Callout', 1, 3, { title: 'Type the port', text: '9090 here now' })]),
      )[0],
    ).toMatch(/6 words/);
    expect(timelineIssues(tl([ov('c', 'core:Callout', 1, 3, { title: 'Port 9090' })]))).toEqual([]);
  });

  it('end the part on the end card or the outro', () => {
    expect(closingIssue(tl([], [{ kind: 'recording' }]))).toMatch(/ends on a recording/);
    expect(closingIssue(tl([], [{ kind: 'explainer', component: 'core:EndCard' }]))).toBeNull();
    expect(closingIssue(tl([], [{ kind: 'explainer', component: 'core:Outro' }]))).toBeNull();
  });
});

describe('identity tokens', () => {
  it('the seeded tokens.json matches the components (pnpm --filter @studio/engine tokens rewrites it)', async () => {
    const { readFile } = await import('node:fs/promises');
    const path = await import('node:path');
    const { identityTokensJson } = await import('../src/identityTokens');
    const file = path.resolve(
      import.meta.dirname,
      '../seed/workspace/.claude/skills/choreo-labs-demo-video-identity/reference/tokens.json',
    );
    expect(await readFile(file, 'utf8')).toBe(identityTokensJson());
  });
});

describe('camera moves', () => {
  it('hold magnified text to size and colour, not to the margins', () => {
    expect(guidelineIssues([sample({ x: 20, y: -40, zoomed: true })], { scene: true })).toEqual([]);
    expect(guidelineIssues([sample({ size: 20, zoomed: true })], { scene: true })[0]).toMatch(/20 px/);
  });
});
