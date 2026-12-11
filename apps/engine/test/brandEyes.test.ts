import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTimeMap, sampleTimeline, type BrandItem, type BrandReport } from '@studio/core';
import { BrandCheck } from '../src/brandCheck';
import { BrandEyes, eyeInstruction, eyeItem, eyeTimes } from '../src/brandEyes';

const png = execFileSync('ffmpeg', [
  ...['-v', 'error', '-f', 'lavfi', '-i', 'color=c=white:s=192x108', '-frames:v', '1'],
  ...['-f', 'image2pipe', '-vcodec', 'png', '-'],
]);

describe('brand check: review by eye', () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'brand-eyes-'));
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('picks the key moments in a range, spaced out and capped', () => {
    const tl = sampleTimeline();
    const duration = buildTimeMap(tl).duration;
    const all = eyeTimes(tl, { from: 0, to: duration });
    expect(all.length).toBeGreaterThan(2);
    expect(all.length).toBeLessThanOrEqual(54);
    for (let i = 1; i < all.length; i++) expect(all[i]! - all[i - 1]!).toBeGreaterThanOrEqual(1.5 - 1e-9);
    const part = eyeTimes(tl, { from: 10, to: 20 });
    expect(part.every((t) => t >= 10 && t <= 20)).toBe(true);
  });

  it('turns a reported issue into an open item by eye, clamped to the range', () => {
    const tl = sampleTimeline();
    const item = eyeItem(
      tl,
      { from: 5, to: 30 },
      { from: 40, to: 3, message: 'Two Cobalt things compete here', severity: 'warning' },
    );
    expect(item).toMatchObject({
      rule: 'visual',
      source: 'visual',
      status: 'open',
      from: 5,
      to: 30,
      box: null,
    });
    // The same words give the same fingerprint, so ignoring carries over.
    expect(
      eyeItem(
        tl,
        { from: 0, to: 60 },
        { from: 9, to: 9, message: 'two cobalt things compete here!', severity: 'error' },
      ).fingerprint,
    ).toBe(item.fingerprint);
  });

  it('asks for a review only, with the skill, the kit and every sheet', () => {
    const text = eyeInstruction({
      skillDir: '/ws/.claude/skills/id',
      kit: '/docs/kit.html',
      sheets: [{ file: '/p/sheet-1.jpg', times: [1, 2.5] }],
      ground: 'mist',
      range: { from: 10, to: 20 },
    });
    expect(text).toContain('do not change any file');
    expect(text).toContain('/ws/.claude/skills/id/SKILL.md');
    expect(text).toContain('/docs/kit.html');
    expect(text).toContain('/p/sheet-1.jpg: #1 1.00 s, #2 2.50 s');
    expect(text).toContain('0:10.0–0:20.0');
  });

  it('names the explainer on screen, and looks at its start, middle and end', () => {
    const tl = sampleTimeline();
    const tm = buildTimeMap(tl);
    const span = tm.scenes.find((x) => x.kind === 'explainer');
    if (!span) return;
    const scene = tl.scenes.find((s) => s.id === span.sceneId)!;
    const item = eyeItem(
      tl,
      { from: 0, to: tm.duration },
      {
        from: span.start + 0.5,
        to: span.start + 1,
        message: 'Crowded',
        severity: 'warning',
      },
    );
    expect(item.target).toEqual({ id: scene.id, component: (scene as { component: string }).component });
    const times = eyeTimes(tl, { from: span.start, to: span.end });
    expect(times.some((t) => Math.abs(t - (span.start + 0.8)) < 0.01)).toBe(true);
  });

  it('says so when Claude Code is missing', async () => {
    const eyes = new BrandEyes({
      workspace: dir,
      dir: () => dir,
      render: async () => [],
      claude: async () => ({ executable: undefined }) as never,
      model: async () => 'm',
      skills: async () => [],
      kit: null,
      activity: () => {},
    });
    const r = await eyes.review(
      'p',
      sampleTimeline(),
      { from: 0, to: 10 },
      {
        whole: true,
        signal: new AbortController().signal,
        progress: () => {},
      },
    );
    expect(r.items).toEqual([]);
    expect(r.note).toMatch(/not found/);
  });

  it('adds items by eye to the report and keeps them through a measured-only run', async () => {
    const tl = sampleTimeline();
    let eyeRuns = 0;
    const done = () =>
      new Promise<void>((resolve) => {
        waiters.push(resolve);
      });
    const waiters: (() => void)[] = [];
    const check = new BrandCheck({
      dir: () => dir,
      timeline: async () => tl,
      stage: {
        audit: async (_slug, times) => times.map((t) => ({ t, errors: {}, look: {} })),
        render: async (_slug, times) => times.map((t) => ({ t, png })) as never,
      },
      progress: (p) => {
        if (p.state === 'done' || p.state === 'failed') waiters.shift()?.();
        if (p.state === 'failed') throw new Error(p.message);
      },
      changed: () => {},
      eyes: {
        review: async (_slug, timeline, range) => {
          eyeRuns++;
          return {
            items: [
              eyeItem(timeline, range, {
                from: 2,
                to: 3,
                message: 'The diagram is crowded',
                severity: 'warning',
              }),
            ],
            note: 'stopped early',
          };
        },
      },
    });
    const read = async () =>
      JSON.parse(await readFile(path.join(dir, '.studio', 'brand-check.json'), 'utf8')) as BrandReport;
    const visual = (r: BrandReport) => r.items.filter((i: BrandItem) => i.source === 'visual');

    let wait = done();
    check.start('p', null, true);
    await wait;
    let r = await read();
    expect(eyeRuns).toBe(1);
    expect(r.visual).toBe(true);
    expect(r.note).toBe('stopped early');
    expect(visual(r)).toHaveLength(1);
    expect(visual(r)[0]!.image).toMatch(/^\.studio\/brand\/.+\.jpg$/);

    wait = done();
    check.start('p', null, false);
    await wait;
    r = await read();
    expect(eyeRuns).toBe(1);
    expect(r.visual).toBe(false);
    expect(visual(r)).toHaveLength(1);
  });
});
