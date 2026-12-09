import { describe, expect, it } from 'vitest';
import {
  CHOREO_MARK,
  LOGO_TICK,
  logoTicks,
  markPlates,
  dotAt,
  numeralDots,
  numeralWidth,
  arrowAt,
  arrowTip,
  badgeAt,
  bezier,
  boxAt,
  calloutAt,
  dipAt,
  focusAt,
  pinAt,
  POINTER,
  ringAt,
  skipAt,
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

  const held = {
    scenes: [rec(0, 20)],
    segments: [
      seg('play', 0, 5),
      seg('hold', 5, 7),
      seg('play', 7, 9),
      seg('hold', 9, 9.5),
      seg('play', 9.5, 20),
    ],
  };

  it('keeps holds as plain still frames unless the hold zoom is turned on', () => {
    const { holdZoomAt } = recordingMotion(held);
    expect(holdZoomAt(6)).toBe(1);
    expect(holdZoomAt(6.999)).toBe(1);
  });

  it('eases in 4% over a hold of a second or more, then eases back out and stops', () => {
    const { holdZoomAt } = recordingMotion(held, { holdZoom: true });
    expect(holdZoomAt(4.9)).toBe(1);
    expect(holdZoomAt(6)).toBeCloseTo(1.02);
    expect(holdZoomAt(6.999)).toBeCloseTo(1.04, 3);
    expect(holdZoomAt(7.3)).toBeLessThan(1.04);
    expect(holdZoomAt(7.6)).toBe(1);
    // A short hold gets no zoom.
    expect(holdZoomAt(9.2)).toBe(1);
  });
});

describe('pointing out', () => {
  it('click ripple: one very light ring spreading out from the click, then gone', () => {
    const r = POINTER.ring;
    expect(r.opacity).toBeLessThanOrEqual(0.3);
    expect(ringAt(-0.01)).toBeNull();
    expect(ringAt(0)).toEqual({ rings: [{ scale: r.from, opacity: r.opacity }] });
    const mid = ringAt(0.3)!;
    expect(mid.rings).toHaveLength(1);
    expect(mid.rings[0]!.scale).toBeGreaterThan(0.6);
    expect(mid.rings[0]!.opacity).toBeLessThan(r.opacity);
    for (let u = 0; u < r.length; u += 0.02) expect(ringAt(u)!.rings.length).toBe(1);
    // A shorter length plays the same ripple faster.
    expect(ringAt(0.15, r.length / 2)).toEqual(mid);
    expect(ringAt(r.length)).toBeNull();
  });

  it('highlight box draws in 6 frames, fills to 8%, and is gone at the end', () => {
    expect(boxAt(0, 3).draw).toBe(0);
    expect(boxAt(6 / 30, 3).draw).toBe(1);
    expect(boxAt(1, 3)).toEqual({ draw: 1, fill: 0.08 });
    expect(boxAt(3, 3)).toEqual({ draw: 0, fill: 0 });
  });

  it('focus steps the rest back in 12 frames and draws its box by 0.7 s', () => {
    expect(focusAt(12 / 30, 4).dim).toBe(1);
    expect(focusAt(0.1, 4).draw).toBe(0);
    expect(focusAt(0.7, 4).draw).toBe(1);
    expect(focusAt(4, 4)).toEqual({ dim: 0, draw: 0 });
  });

  it('arrow lands with an overshoot, nudges, and glides back out the way it came', () => {
    expect(arrowAt(0, 3).back).toBeCloseTo(POINTER.arrow.slide);
    // The back ease passes the target (negative distance) before it settles on it.
    const passes = [0.3, 0.35, 0.4, 0.45].some((t) => arrowAt(t, 3).back < 0);
    expect(passes).toBe(true);
    expect(arrowAt(0.5, 3).back).toBe(0);
    expect(Math.abs(arrowAt(0.9, 3).back)).toBeGreaterThan(1);
    expect(arrowAt(2.4, 3).back).toBe(0);
    expect(arrowAt(3, 3)).toEqual({ back: POINTER.arrow.slide, opacity: 0 });
  });

  it('arrow tip sits just outside the target along its line', () => {
    const a = { x: 100, y: 100, w: 200, h: 50 };
    expect(arrowTip(a, 'left')).toEqual({ x: 100 - POINTER.arrow.gap, y: 125, angle: 0 });
    expect(arrowTip(a, 'bottom')).toMatchObject({ x: 200, y: 150 + POINTER.arrow.gap });
    const d = arrowTip(a, 'top-left');
    expect(d.y).toBeLessThan(100);
    expect(d.x).toBeGreaterThan(100);
  });

  it('callout slides out in 0.5 s, with its text 0.3 s later', () => {
    expect(calloutAt(0.5, 4)).toMatchObject({ k: 1, opacity: 1 });
    expect(calloutAt(0.3, 4).text).toBe(0);
    expect(calloutAt(0.7, 4).text).toBe(1);
    expect(calloutAt(4, 4).opacity).toBe(0);
  });

  it('step pin pops with the settle overshoot and rests on its point', () => {
    const peak = Math.max(...[0.15, 0.2, 0.25, 0.3].map((t) => pinAt(t, 4).scale));
    expect(peak).toBeGreaterThan(1);
    expect(pinAt(POINTER.pin.pop, 4)).toEqual({ scale: 1, rise: 0, opacity: 1 });
  });

  it('badges ease in and out; the dip peaks at the cut', () => {
    expect(badgeAt(0, 3)).toBe(0);
    expect(badgeAt(1, 3)).toBe(1);
    expect(badgeAt(3, 3)).toBe(0);
    expect(skipAt(0.3, 1.7)).toEqual({ opacity: 1, rise: 0 });
    expect(skipAt(0, 1.7).rise).toBe(POINTER.skip.rise);
    expect(dipAt(0.1, 0.2)).toBeCloseTo(POINTER.dip.peak);
    expect(dipAt(0, 0.2)).toBe(0);
    expect(dipAt(0.3, 0.2)).toBe(0);
  });
});

describe('dot numeral', () => {
  it('draws part numbers as two Sora digits on the kit grid', () => {
    const four = numeralDots(4);
    // "04": the "0" is 24 cells wide, then a 2-cell gap, then the "4".
    expect(four.cols).toBe(24 + 2 + 23);
    expect(four.dots.some((d) => d.x === 0)).toBe(true);
    expect(four.dots.every((d) => d.y >= 0 && d.y < 29)).toBe(true);
    expect(numeralDots(12).cols).toBe(11 + 2 + 19);
    expect(numeralWidth(4, 290)).toBeCloseTo(49 * 10, 6);
  });

  it('each dot pops on the wave, overshoots once, settles, and leaves right to left', () => {
    const d = { x: 0, y: 0 };
    expect(dotAt(d, 49, 0, 0, 9)).toMatchObject({ scale: 0, opacity: 0 });
    const peak = Math.max(...[0.15, 0.2, 0.25, 0.3].map((t) => dotAt(d, 49, t, 0, 9).scale));
    expect(peak).toBeGreaterThan(1);
    expect(dotAt(d, 49, 2, 0, 9)).toEqual({ scale: 1, opacity: 1, fresh: false });
    // A dot on the right lands later and leaves earlier.
    const right = { x: 48, y: 0 };
    expect(dotAt(right, 49, 0.3, 0, 9).scale).toBeLessThan(dotAt(d, 49, 0.3, 0, 9).scale);
    expect(dotAt(right, 49, 9.2, 0, 9).scale).toBeLessThan(dotAt(d, 49, 9.2, 0, 9).scale);
    expect(dotAt(d, 49, 10, 0, 9).scale).toBe(0);
  });
});

describe('logo tick', () => {
  const sorted = (ps: { cx: number; cy: number }[]) =>
    [...ps]
      .sort((a, b) => a.cy - b.cy || a.cx - b.cx)
      .map((p) => [Math.round(p.cx * 100) / 100, Math.round(p.cy * 100) / 100]);
  const logo = sorted(CHOREO_MARK.map(([cx, cy]) => ({ cx, cy })));
  it('rests on the logo, and every whole tick lands on it again', () => {
    expect(sorted(markPlates(0))).toEqual(logo);
    expect(sorted(markPlates(1))).toEqual(logo);
    expect(sorted(markPlates(3))).toEqual(logo);
    expect(markPlates(0).every((p) => p.opacity === 1)).toBe(true);
    expect(sorted(markPlates(0.5))).not.toEqual(logo);
  });

  it('turns clockwise: the left side goes up, the right side down, through the gap on the right', () => {
    const mid = markPlates(0.4);
    // The middle-left plate (27.5, 87.5) has moved up; one plate is fading into or out of the gap.
    expect(mid.some((p) => p.cx < 40 && p.cy < 87 && p.cy > 55)).toBe(true);
    expect(mid.some((p) => p.cx > 135 && p.opacity < 1)).toBe(true);
  });

  it('ticks three times, one every 0.46 s, and holds the logo between', () => {
    expect(logoTicks(0, 0.3, 3)).toBe(0);
    expect(logoTicks(0.3 + LOGO_TICK.duration, 0.3, 3)).toBeCloseTo(1, 6);
    expect(logoTicks(0.7, 0.3, 3)).toBeCloseTo(1, 6);
    expect(logoTicks(5, 0.3, 3)).toBeCloseTo(3, 6);
  });
});
