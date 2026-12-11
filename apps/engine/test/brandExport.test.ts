import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { brandTimelineHash, sampleTimeline, type BrandReport, type Timeline } from '@studio/core';
import { BrandCheck } from '../src/brandCheck';

describe('brand check: export needs a passing check', () => {
  const dirs: string[] = [];
  afterAll(async () => {
    for (const d of dirs) await rm(d, { recursive: true, force: true });
  });

  const setup = async (tl: Timeline, report: Omit<BrandReport, 'slug'> | null) => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'brand-export-'));
    dirs.push(dir);
    if (report) {
      await mkdir(path.join(dir, '.studio'), { recursive: true });
      await writeFile(
        path.join(dir, '.studio', 'brand-check.json'),
        JSON.stringify({ ...report, slug: 'p' }),
      );
    }
    let timeline = tl;
    const check = new BrandCheck({
      dir: () => dir,
      timeline: async () => timeline,
      stage: { audit: async () => [], render: async () => [] },
      progress: () => {},
      changed: () => {},
    });
    return { check, edit: (next: Timeline) => (timeline = next) };
  };
  const item = (status: 'open' | 'ignored' | 'fixed' | 'sent') => ({
    id: `i-${status}`,
    fingerprint: status,
    rule: 'weight' as const,
    severity: 'warning' as const,
    source: 'measured' as const,
    from: 1,
    to: 2,
    target: null,
    box: null,
    message: 'weight 500',
    image: null,
    status,
  });
  const report = (tl: Timeline, items: ReturnType<typeof item>[]) => ({
    runAt: 1,
    timelineHash: brandTimelineHash(tl),
    range: null,
    frames: 10,
    durationMs: 1,
    visual: false,
    items,
    ignored: [],
  });

  it('blocks with no check, open or sent items, or a check from before the last edits', async () => {
    const tl = sampleTimeline();
    expect(await (await setup(tl, null)).check.exportBlock('p')).toMatch(/run the brand check/);
    expect(await (await setup(tl, report(tl, [item('open')]))).check.exportBlock('p')).toMatch(
      /1 brand problem is still open/,
    );
    expect(await (await setup(tl, report(tl, [item('sent')]))).check.exportBlock('p')).toMatch(/still open/);
    const { check, edit } = await setup(tl, report(tl, [item('fixed'), item('ignored')]));
    expect(await check.exportBlock('p')).toBeNull();
    edit({ ...tl, overlays: [] });
    expect(await check.exportBlock('p')).toMatch(/before your last edits/);
  });
});
