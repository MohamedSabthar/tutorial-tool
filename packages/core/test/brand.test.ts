import { describe, expect, it } from 'vitest';
import { brandTimelineHash, stableJson } from '../src';

describe('brand check report', () => {
  it('hashes the timeline the same in the app and the engine, whatever the key order', () => {
    expect(stableJson({ b: 1, a: [{ y: 2, x: 1 }] })).toBe(stableJson({ a: [{ x: 1, y: 2 }], b: 1 }));
    expect(brandTimelineHash({ b: 1, a: 2 })).toBe(brandTimelineHash({ a: 2, b: 1 }));
  });

  it('leaves notes out, so sending items to the agent keeps the report current', () => {
    const tl = { steps: [1], annotations: [] as unknown[] };
    expect(brandTimelineHash({ ...tl, annotations: [{ id: 'an-1' }] })).toBe(brandTimelineHash(tl));
    expect(brandTimelineHash({ ...tl, steps: [2] })).not.toBe(brandTimelineHash(tl));
  });
});
