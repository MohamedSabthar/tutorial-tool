import { describe, expect, it } from 'vitest';
import {
  bezier,
  ease,
  fitTitle,
  frames,
  inOut,
  layout,
  lineStyle,
  lineTimes,
  recordingMotion,
  segment,
  textSettledAt,
  wordStyle,
  type MeasureText,
} from '../src';

describe('eases', () => {
  it('start and end exactly on 0 and 1, so every move stops on its final value', () => {
    for (const e of Object.values(ease)) {
      expect(e(0)).toBe(0);
      expect(e(1)).toBe(1);
      expect(e(-1)).toBe(0);
      expect(e(2)).toBe(1);
    }
  });

  it('match the kit curves', () => {
    // enter (.16,1,.3,1) is fast out of the gate; exit (.7,0,.84,0) is slow to leave.
    expect(ease.enter(0.2)).toBeGreaterThan(0.6);
    expect(ease.exit(0.5)).toBeLessThan(0.2);
    expect(ease.move(0.5)).toBeCloseTo(0.5, 2);
    // Only settle overshoots.
    const peak = Math.max(...Array.from({ length: 99 }, (_, i) => ease.settle((i + 1) / 100)));
    expect(peak).toBeGreaterThan(1);
    for (const name of ['enter', 'exit', 'move', 'standard'] as const)
      for (let i = 1; i < 100; i++) expect(ease[name](i / 100)).toBeLessThanOrEqual(1);
  });

  it('a linear bezier is the identity', () => {
    const lin = bezier(0.25, 0.25, 0.75, 0.75);
    expect(lin(0.3)).toBeCloseTo(0.3, 4);
  });

  it('segment and inOut follow the clock', () => {
    expect(segment(0.9, 1, 0.5)).toBe(0);
    expect(segment(1.5, 1, 0.5)).toBe(1);
    expect(inOut(2, 1, 0.5, 3)).toBe(1);
    expect(inOut(3.3, 1, 0.5, 3)).toBe(0);
    expect(frames(12)).toBeCloseTo(0.4);
  });
});

describe('text motion', () => {
  it('staggers lines 0.06 s apart and words 0.05 s apart', () => {
    const lines = ['Connect your agent', 'to the tools'];
    expect(lineTimes(lines, 'blur', 1, 5).map((l) => l.at)).toEqual([1, 1.06]);
    expect(lineTimes(lines, 'blur', 1, 5).map((l) => l.outAt)).toEqual([5, 5.04]);
    expect(lineTimes(lines, 'word', 1, 5)[1]?.at).toBeCloseTo(1.15);
    expect(textSettledAt(lines, 'line', 1)).toBeCloseTo(1.56);
    expect(textSettledAt(lines, 'word', 1)).toBeCloseTo(1.15 + 0.6 + 0.1);
  });

  it('a settled line has no transform or filter, so it sits on whole pixels', () => {
    expect(lineStyle('blur', 1, -1)).toEqual({ transform: 'none', opacity: 1, filter: 'none' });
    expect(wordStyle('word', 3, 5, -1)).toEqual({ transform: 'none', opacity: 1, filter: 'none' });
  });

  it('a line enters from below, blurred, and leaves upwards', () => {
    const start = lineStyle('blur', 0, -1);
    expect(start.transform).toBe('translateY(105%)');
    expect(start.opacity).toBe(0);
    expect(start.filter).toBe('blur(0.220em)');
    expect(lineStyle('line', 0, -1).filter).toBeUndefined();
    expect(lineStyle('line', 1, 1).transform).toBe('translateY(-105%)');
  });
});

describe('fitTitle', () => {
  // A fake font: every character is half its size wide.
  const mono: MeasureText = (text, size) => text.length * size * 0.5;
  const fit = (text: string) => fitTitle(text, { measureText: mono });

  it('keeps a short title at 142 px on one line, never upscaled', () => {
    expect(fit('Connect tools')).toEqual({ size: 142, lines: ['Connect tools'], fits: true });
  });

  it('steps down the ladder and balances lines, avoiding a break after a short word', () => {
    expect(fit('Give your agent a memory that lasts')).toEqual({
      size: 120,
      lines: ['Give your agent', 'a memory that lasts'],
      fits: true,
    });
  });

  it('never leaves one word alone on the last line, and keeps every line within 62% of the frame', () => {
    for (const title of [
      'Add a knowledge base to your agent',
      'Human in the loop approvals for durable agents',
      'Deploy and observe your integration in production',
    ]) {
      const r = fit(title);
      expect(r.fits).toBe(true);
      if (r.lines.length > 1) expect(r.lines[r.lines.length - 1]!.split(' ').length).toBeGreaterThan(1);
      for (const line of r.lines) expect(mono(line, r.size)).toBeLessThanOrEqual(layout.measure);
    }
  });

  it('says when even 96 px on three lines does not fit', () => {
    const r = fit('A very long title that keeps going and going well past what three lines can hold at all');
    expect(r.fits).toBe(false);
    expect(r.size).toBe(96);
  });
});

describe('video tokens', () => {
  it('the ui package mirrors the overlay-sdk grounds exactly', async () => {
    // Loaded by path at run time: packages/ui is outside this package's TypeScript project.
    const uiTokens = new URL('../../ui/src/tokens.ts', import.meta.url).pathname;
    const { tokens } = (await import(/* @vite-ignore */ uiTokens)) as {
      tokens: { video: { mist: unknown; blackout: unknown; signal: string } };
    };
    const { grounds, videoTheme } = await import('../src');
    expect(tokens.video.mist).toEqual(grounds.mist);
    expect(tokens.video.blackout).toEqual(grounds.blackout);
    expect(tokens.video.signal).toBe(videoTheme.signal);
  });
});

describe('recording motion', () => {
  const rec = (start: number, end: number) => ({ sceneId: 'r', kind: 'recording' as const, start, end });
  const seg = (kind: 'play' | 'hold', start: number, end: number) => ({
    sceneId: 'r',
    index: 0,
    segment: (kind === 'hold'
      ? { kind: 'hold', at: 0, duration: end - start }
      : { kind: 'play', from: 0, to: end - start, speed: 1 }) as never,
    start,
    end,
  });

  it('starts full screen and settles into the card once, 18 frames after the recording appears', () => {
    const { settleAt } = recordingMotion({
      scenes: [{ ...rec(4, 20), kind: 'explainer' }, rec(10, 40)],
      segments: [],
    });
    expect(settleAt(0)).toBe(0);
    expect(settleAt(10.6)).toBe(0);
    expect(settleAt(10.9)).toBeGreaterThan(0);
    expect(settleAt(10.9)).toBeLessThan(1);
    expect(settleAt(11.2)).toBe(1);
    expect(settleAt(30)).toBe(1);
    // No recording: always in the card.
    expect(recordingMotion({ scenes: [], segments: [] }).settleAt(0)).toBe(1);
  });

  it('eases in 4% over a hold of a second or more, then eases back out and stops', () => {
    const { holdZoomAt } = recordingMotion({
      scenes: [rec(0, 20)],
      segments: [
        seg('play', 0, 5),
        seg('hold', 5, 7),
        seg('play', 7, 9),
        seg('hold', 9, 9.5),
        seg('play', 9.5, 20),
      ],
    });
    expect(holdZoomAt(4.9)).toBe(1);
    expect(holdZoomAt(6)).toBeCloseTo(1.02);
    expect(holdZoomAt(6.999)).toBeCloseTo(1.04, 3);
    expect(holdZoomAt(7.3)).toBeLessThan(1.04);
    expect(holdZoomAt(7.6)).toBe(1);
    // A short hold gets no zoom.
    expect(holdZoomAt(9.2)).toBe(1);
  });
});
