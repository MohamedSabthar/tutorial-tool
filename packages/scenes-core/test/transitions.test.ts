import { describe, expect, it } from 'vitest';
import { TRANSITION_LENGTH } from '@studio/core';
import { coreTransitions, DEFAULT_MORPH_TARGET, pushAt, transitionLooks, wipeAt } from '../src/index';

const stage = { width: 1920, height: 1080 };
const target = DEFAULT_MORPH_TARGET(stage);
const ctx = (from: 'recording' | 'explainer', to: 'recording' | 'explainer') => ({ from, to, target, stage });
const num = (v: unknown) => Number(String(v).match(/-?[\d.]+/)![0]);

describe('transitions', () => {
  it('the brand wipe uncovers the next scene behind a panel that crosses the whole frame', () => {
    const f = coreTransitions['core:BrandWipe']!.frame;
    expect(wipeAt(0).x).toBe(-2);
    expect(wipeAt(1).x).toBe(166);
    // Halfway, the cut sits behind the panel: the old scene right of it, the new one left of it.
    const mid = f(0.5, ctx('explainer', 'recording'));
    const cut = wipeAt(0.5).cut;
    expect(mid.from.clipPath).toBe(`inset(0 0 0 ${cut}%)`);
    expect(mid.to.clipPath).toBe(`inset(0 ${100 - cut}% 0 0)`);
    expect(f(1, ctx('explainer', 'recording')).to.clipPath).toBe('none');
    expect(TRANSITION_LENGTH['core:BrandWipe']).toBeCloseTo(26 / 30, 1);
  });

  it('the match cut grows the product in from 105% around the target, and plays backwards into an explainer', () => {
    const f = coreTransitions['core:MatchCut']!.frame;
    const start = f(0, ctx('explainer', 'recording'));
    expect(start.to.opacity).toBe(0);
    expect(start.to.transform).toBe('scale(1.05)');
    expect(start.to.transformOrigin).toBe(`${target.x + target.w / 2}px ${target.y + target.h / 2}px`);
    const end = f(1, ctx('explainer', 'recording'));
    expect(end.to.opacity).toBe(1);
    expect(end.to.transform).toBe('scale(1)');
    expect(end.from.opacity).toBe(0);
    const back = f(0, ctx('recording', 'explainer'));
    expect(back.from.opacity).toBe(1);
    expect(back.from.transform).toBe('scale(1)');
    expect(f(1, ctx('recording', 'explainer')).to.opacity).toBe(1);
    expect(coreTransitions['core:MatchCut']!.meta.freezes).toBe(true);
  });

  it('push slides both scenes a full frame left, blurring only at speed', () => {
    const f = coreTransitions['core:Push']!.frame;
    expect(num(f(0, ctx('explainer', 'recording')).to.transform)).toBe(1920);
    expect(num(f(1, ctx('explainer', 'recording')).from.transform)).toBe(-1920);
    expect(f(0, ctx('explainer', 'recording')).to.filter).toBeUndefined();
    expect(f(0.5, ctx('explainer', 'recording')).to.filter).toMatch(/^blur\(/);
    expect(pushAt(0.5).blur).toBeLessThanOrEqual(1920 * 0.012);
  });

  it('rise up and sideways move out first and in after, ending at rest', () => {
    const up = coreTransitions['core:RiseUp']!.frame;
    expect(num(up(0, ctx('explainer', 'recording')).to.transform)).toBeCloseTo(60 * 19.2, 3);
    expect(num(up(1, ctx('explainer', 'recording')).to.transform)).toBeCloseTo(0, 6);
    expect(num(up(1, ctx('explainer', 'recording')).from.transform)).toBeLessThan(-1000);
    const left = coreTransitions['core:RiseLeft']!.frame(0.5, ctx('explainer', 'recording'));
    expect(num(left.from.transform)).toBeLessThan(0);
    expect(num(left.to.transform)).toBeGreaterThan(0);
    const right = coreTransitions['core:RiseRight']!.frame(0.5, ctx('explainer', 'recording'));
    expect(num(right.from.transform)).toBeGreaterThan(0);
    const done = coreTransitions['core:RiseRight']!.frame(1, ctx('explainer', 'recording'));
    expect(done.to.opacity).toBe(1);
    expect(done.from.opacity).toBe(0);
  });

  it('every transition is listed for the editor with the kit length, and is a pure function of progress', () => {
    expect(transitionLooks.map((t) => t.id).sort()).toEqual(Object.keys(coreTransitions).sort());
    for (const t of transitionLooks) expect(t.duration).toBe(TRANSITION_LENGTH[t.id]);
    for (const m of Object.values(coreTransitions))
      expect(JSON.stringify(m.frame(0.37, ctx('explainer', 'recording')))).toBe(
        JSON.stringify(m.frame(0.37, ctx('explainer', 'recording'))),
      );
  });
});
