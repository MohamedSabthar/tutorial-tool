import { describe, expect, it } from 'vitest';
import {
  frameFindings,
  guidelineIssues,
  mergeFindings,
  MotionTracker,
  settledOnly,
  spanItem,
  type FrameLook,
  type ShapeSample,
  type TextSample,
} from '../src';

const text = (over: Partial<TextSample> = {}): TextSample => ({
  text: 'Add a tool',
  size: 48,
  color: 'rgb(11, 22, 51)',
  x: 300,
  y: 300,
  w: 400,
  h: 60,
  font: 'Sora',
  weight: 600,
  ...over,
});
const shape = (over: Partial<ShapeSample> = {}): ShapeSample => ({
  kind: 'fill',
  color: 'rgb(255, 255, 255)',
  x: 200,
  y: 200,
  w: 600,
  h: 300,
  ...over,
});
const look = (over: Partial<FrameLook> = {}): FrameLook => ({ texts: [], shapes: [], bg: null, ...over });
const scene = { sc1: { component: 'project:Roadmap', scene: true } };
const overlay = { ov1: { component: 'core:Callout', scene: false } };
const rules = (looks: Record<string, FrameLook>, targets: typeof scene | typeof overlay = scene) =>
  frameFindings(looks, targets, 'mist').map((f) => f.rule);

describe('brand rules: one frame', () => {
  it('passes text and shapes drawn in the Mist palette, in Sora', () => {
    expect(
      rules({
        sc1: look({
          texts: [text(), text({ text: 'muted', color: 'rgb(90, 96, 114)', weight: 400, y: 400 })],
          shapes: [shape(), shape({ color: 'rgb(31, 79, 255)', w: 40, h: 40 }), shape({ color: 'rgb(255, 70, 0)', w: 12, h: 12 })],
          bg: { color: 'rgb(234, 246, 255)', image: '' },
        }),
      }),
    ).toEqual([]);
  });

  it('flags the wrong typeface and weight, but lets code be monospace', () => {
    expect(rules({ sc1: look({ texts: [text({ font: 'Geist' })] }) })).toEqual(['font']);
    expect(rules({ sc1: look({ texts: [text({ weight: 700 })] }) })).toEqual(['weight']);
    expect(rules({ sc1: look({ texts: [text({ font: 'ui-monospace', weight: 500 })] }) })).toEqual([]);
  });

  it('flags text colours outside the palette, and orange text', () => {
    expect(rules({ sc1: look({ texts: [text({ color: 'rgb(19, 33, 59)' })] }) })).toEqual(['text-colour']);
    expect(rules({ sc1: look({ texts: [text({ color: 'rgb(255, 70, 0)' })] }) })).toEqual(['orange-text']);
  });

  it('allows one small orange dot or rule, not a fill or a second mark', () => {
    expect(rules({ sc1: look({ shapes: [shape({ color: 'rgb(255, 70, 0)', w: 300, h: 60 })] }) })).toEqual([
      'orange-shape',
    ]);
    expect(
      rules({
        sc1: look({
          shapes: [
            shape({ color: 'rgb(255, 70, 0)', w: 12, h: 12 }),
            shape({ color: 'rgb(255, 70, 0)', x: 900, w: 200, h: 4 }),
          ],
        }),
      }),
    ).toEqual(['orange-count']);
  });

  it('flags gradients, a scene on the wrong ground, and colours off the palette', () => {
    expect(
      rules({ sc1: look({ shapes: [shape({ gradient: true, color: 'linear-gradient(red, blue)' })] }) }),
    ).toEqual(['gradient']);
    expect(rules({ sc1: look({ bg: { color: 'rgb(5, 10, 28)', image: '' } }) })).toEqual(['ground']);
    expect(rules({ sc1: look({ bg: { color: 'rgb(234, 246, 255)', image: 'radial-gradient(x)' } }) })).toEqual([
      'gradient',
    ]);
    expect(rules({ sc1: look({ shapes: [shape({ color: 'rgb(19, 33, 59)' })] }) })).toEqual(['off-palette']);
  });

  it('leaves the logo sequences their own look', () => {
    expect(
      frameFindings(
        { i: look({ shapes: [shape({ gradient: true, color: 'linear-gradient(a)' })], bg: { color: 'rgb(0, 0, 0)', image: '' } }) },
        { i: { component: 'core:Intro', scene: true } },
        'mist',
      ),
    ).toEqual([]);
  });

  it('flags the company name typed where the logo belongs', () => {
    expect(rules({ sc1: look({ texts: [text({ text: 'Choreo Labs' })] }) })).toEqual(['logo-text']);
    expect(rules({ sc1: look({ texts: [text({ text: 'Choreo Agent Builder' })] }) })).toEqual([]);
  });

  it('keeps the text rules and their messages (check_video reads them)', () => {
    expect(rules({ ov1: look({ texts: [text({ size: 18, y: 960 })] }) }, overlay)).toEqual([
      'text-size',
      'caption-zone',
    ]);
    expect(guidelineIssues([text({ size: 18 })])[0]).toBe('"Add a tool" is 18 px: nothing under 24 px at 1080p');
  });

  it('judges a Blackout video against the Blackout palette', () => {
    const dark = frameFindings(
      { sc1: look({ texts: [text({ color: 'rgb(244, 246, 250)' })], bg: { color: 'rgb(5, 10, 28)', image: '' } }) },
      scene,
      'blackout',
    );
    expect(dark).toEqual([]);
  });
});

describe('brand rules: across frames', () => {
  const frame = 1 / 30;
  const at = (i: number) => i * frame;

  it('reports text that keeps creeping by under a pixel a frame', () => {
    const m = new MotionTracker(frame);
    for (let i = 0; i < 45; i++) m.add(at(i), { sc1: look({ texts: [text({ x: 300 + i * 0.2 })] }) });
    const spans = m.spans();
    expect(spans.map((s) => s.rule)).toEqual(['drift']);
    expect(spans[0]!.to - spans[0]!.from).toBeGreaterThan(1);
  });

  it("doesn't report an entrance that eases in and stops, or a camera move", () => {
    const m = new MotionTracker(frame);
    for (let i = 0; i < 60; i++) {
      const k = Math.min(1, i / 18);
      m.add(at(i), { sc1: look({ texts: [text({ y: 300 + (1 - (1 - (1 - k) ** 3)) * 40 })] }) });
    }
    for (let i = 60; i < 120; i++) m.add(at(i), { sc1: look({ texts: [text({ x: 300 + i * 0.2 })] }) }, true);
    expect(m.spans()).toEqual([]);
  });

  it('reports text resting on a half pixel, but not while it moves', () => {
    const m = new MotionTracker(frame);
    for (let i = 0; i < 30; i++) m.add(at(i), { sc1: look({ texts: [text({ subpixel: true })] }) });
    expect(m.spans().map((s) => s.rule)).toEqual(['subpixel']);
    const moving = new MotionTracker(frame);
    for (let i = 0; i < 30; i++) moving.add(at(i), { sc1: look({ texts: [text({ x: 300 + i * 5, subpixel: true })] }) });
    expect(moving.spans()).toEqual([]);
  });
});

describe('brand rules: resting layout', () => {
  it('skips layout problems of text that moved since the last frame, keeps them once it rests', () => {
    const at = (y: number) => ({ sc1: look({ texts: [text({ text: 'A', y }), text({ text: 'B', y: 310 })] }) });
    let prev = new Map<string, { x: number; y: number }>();
    const run = (y: number) => {
      const looks = at(y);
      const r = settledOnly(frameFindings(looks, scene, 'mist'), looks, prev);
      prev = r.positions;
      return r.findings.map((f) => f.rule);
    };
    expect(run(250)).toEqual([]); // first frame: no previous position, treated as moving
    expect(run(300)).toEqual([]); // still moving onto B
    expect(run(300)).toEqual(['overlap']); // at rest on top of B
  });
});

describe('brand rules: report items', () => {
  it('merges the same problem in consecutive frames into one item with a stable fingerprint', () => {
    const f = (t: number) => ({
      t,
      findings: frameFindings({ sc1: look({ texts: [text({ font: 'Geist' })] }) }, scene, 'mist'),
    });
    const spans = mergeFindings([f(0), f(1 / 30), f(2 / 30), f(1), f(1 + 1 / 30)], 0.05);
    expect(spans.map((s) => [s.from, s.to])).toEqual([
      [0, 2 / 30],
      [1, 1 + 1 / 30],
    ]);
    const [a, b] = spans.map((s) => spanItem(s, scene));
    expect(a!.fingerprint).toBe(b!.fingerprint);
    expect(a!.id).not.toBe(b!.id);
    expect(a).toMatchObject({ rule: 'font', severity: 'error', status: 'open', target: { id: 'sc1', component: 'project:Roadmap' } });
  });
});
