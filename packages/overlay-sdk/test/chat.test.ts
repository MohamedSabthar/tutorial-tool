import { describe, expect, it } from 'vitest';
import {
  chatLayoutAt,
  DEFAULT_CARD,
  PIP,
  pipAt,
  pipPlan,
  pipSlots,
  productTransform,
  VIEW_LOOKS,
} from '../src/index';

const pip = pipSlots()[0]!;

describe('chat views', () => {
  it('sit in picture in picture with no cue: the product untouched, the chat in its slot', () => {
    const l = chatLayoutAt(3, [], pip);
    expect(l.view).toBeNull();
    expect(l.product).toEqual(DEFAULT_CARD);
    expect(l.chat).toEqual(pip);
    expect(l.font).toBe(PIP.font);
  });

  it('grow into a view over its move time, hold, and go back by the cue end', () => {
    const cue = { view: 'split' as const, start: 2, end: 6 };
    expect(chatLayoutAt(2, [cue], pip).k).toBe(0);
    const held = chatLayoutAt(4, [cue], pip);
    expect(held.k).toBe(1);
    expect(held.chat).toEqual(VIEW_LOOKS.split.chat);
    // Half the frame each: the product is the kit's 47 cqw wide, keeping the card's shape.
    expect(held.product.w).toBeCloseTo(47 * 19.2);
    expect(held.product.h / held.product.w).toBeCloseTo(DEFAULT_CARD.h / DEFAULT_CARD.w);
    expect(chatLayoutAt(6, [cue], pip).k).toBe(0);
  });

  it('step the product back in C, hide it in F, and leave no chat card in E', () => {
    expect(chatLayoutAt(4, [{ view: 'front', start: 2, end: 6 }], pip).productOpacity).toBeCloseTo(0.22);
    expect(chatLayoutAt(4, [{ view: 'systems', start: 2, end: 6 }], pip).productOpacity).toBe(0);
    expect(chatLayoutAt(4, [{ view: 'copy', start: 2, end: 6 }], pip).chatOpacity).toBe(0);
  });

  it('move the product with one scale and offset that land the card on its place', () => {
    const p = { x: 58, y: 303, w: 902, h: 507 };
    const { s, dx, dy } = productTransform(p);
    expect(DEFAULT_CARD.x * s + dx).toBeCloseTo(p.x);
    expect(DEFAULT_CARD.y * s + dy).toBeCloseTo(p.y);
    expect(DEFAULT_CARD.w * s).toBeCloseTo(p.w);
  });
});

describe('picture in picture', () => {
  it('stays still when nothing would land under it', () => {
    const plan = pipPlan([{ rect: { x: 900, y: 400, w: 100, h: 40 }, start: 2, end: 4 }]);
    expect(plan).toHaveLength(1);
    expect(pipAt(3, plan)).toEqual(pip);
  });

  it('moves to free space before a target lands under it, and gets there first', () => {
    const under = { x: pip.x + 20, y: pip.y + 20, w: 100, h: 40 };
    const plan = pipPlan([{ rect: under, start: 5, end: 7 }]);
    expect(plan).toHaveLength(2);
    const there = pipAt(5, plan);
    expect(there).toEqual(pipSlots()[plan[1]!.slot]);
    expect(there.x !== pip.x || there.y !== pip.y).toBe(true);
    // Still in place well before.
    expect(pipAt(3, plan)).toEqual(pip);
  });

  it('keeps clear of the caption zone', () => {
    for (const s of pipSlots()) expect(s.y + s.h).toBeLessThanOrEqual(1080 * 0.85);
  });
});
