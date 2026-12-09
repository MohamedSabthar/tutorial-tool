import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OverlayContext, route, linePath } from '@studio/overlay-sdk';
import type * as StageModule from '@studio/stage';

const clock = vi.hoisted(() => ({ t: 0 }));
vi.mock('@studio/stage', async (original) => ({
  ...(await original<typeof StageModule>()),
  useStageTime: () => ({ t: clock.t, fps: 30, width: 1920, height: 1080, mode: 'preview' as const }),
}));

const { coreScenes } = await import('../src/index');

const PATTERNS = [
  'core:ShortExplainer',
  'core:HowItFits',
  'core:PartSwitchesOn',
  'core:ChatMemory',
  'core:ApiToTools',
  'core:BeforeAfter',
  'core:TableRows',
  'core:PickExplain',
  'core:CodeCloseUp',
  'core:AgentAtWork',
];

/** Renders a built-in scene at scene time t (a 9 s scene); props go through its schema. */
function frame(id: string, t: number, props: Record<string, unknown> = {}): string {
  const mod = coreScenes[id]!;
  clock.t = t;
  return renderToStaticMarkup(
    createElement(
      OverlayContext.Provider,
      { value: { id: 'sc-1', start: 0, end: 9, anchor: null } },
      createElement(mod.default, { props: mod.meta.props!.parse(props) } as never),
    ),
  );
}

describe('explainer patterns', () => {
  it('are all registered as scenes', () => {
    for (const id of PATTERNS) expect(coreScenes[id]?.meta.kind).toBe('scene');
  });

  it('render the same frame for the same time, with no NaN, across the scene', () => {
    for (const id of PATTERNS)
      for (const t of [0, 0.4, 1.3, 2.9, 4.5, 6.2, 8.1, 9]) {
        expect(frame(id, t)).toBe(frame(id, t));
        expect(frame(id, t)).not.toContain('NaN');
      }
  });

  it('build with the voice: parts arrive on their beat, the picture is whole only at the end', () => {
    // Two parts over 9 s: steps at 2.25 s and 6.75 s.
    expect(frame('core:ShortExplainer', 1)).not.toContain('Agent');
    expect(frame('core:ShortExplainer', 3)).toContain('Agent');
    expect(frame('core:ShortExplainer', 3)).not.toContain('Get holidays');
    expect(frame('core:ShortExplainer', 8.5)).toContain('Get holidays');
  });

  it('show a box only once its line has reached it', () => {
    const before = frame('core:HowItFits', 6.2);
    const after = frame('core:HowItFits', 8.9);
    expect(before).not.toContain('Memory');
    expect(after).toContain('Memory');
  });

  it('show the tool chip only when there is one', () => {
    expect(frame('core:ChatMemory', 8.9)).not.toContain('get_leave');
    expect(frame('core:ChatMemory', 8.9, { tool: 'get_leave' })).toContain('get_leave');
  });

  it('open retired scenes with their content migrated', () => {
    const flow = {
      title: 'How a request flows',
      nodes: [
        { id: 'a', label: 'Client' },
        { id: 'b', label: 'Listener' },
      ],
    };
    expect(frame('core:ShortExplainer', 8.9, flow)).toContain('Listener');
    const cards = {
      cards: [
        { title: 'Listener', text: 'Accepts requests.' },
        { title: 'Service', text: 'Groups resources.' },
      ],
    };
    expect(frame('core:PickExplain', 3, cards)).toContain('Accepts requests.');
    const code = { code: 'a\nb\nc', steps: [{ lines: [2, 2], note: 'x' }] };
    expect(frame('core:CodeCloseUp', 8.9, code)).toContain('>b<');
    const arch = {
      boxes: [
        { id: 'c', label: 'Clients', x: 0, y: 0, w: 2, h: 2 },
        { id: 'i', label: 'Integrator', x: 4, y: 0, w: 2, h: 2 },
      ],
      links: [['c', 'i']],
    };
    expect(frame('core:HowItFits', 8.9, arch)).toContain('Clients');
  });
});

describe('diagram lines', () => {
  const a = { x: 100, y: 100, w: 200, h: 100 };
  it('run as one straight line between boxes that line up, touching both edges', () => {
    expect(route(a, { x: 500, y: 120, w: 200, h: 100 })).toEqual([
      [300, 160],
      [500, 160],
    ]);
  });
  it('turn at right angles otherwise, starting and ending on the edges', () => {
    const pts = route(a, { x: 500, y: 400, w: 200, h: 100 });
    expect(pts[0]).toEqual([300, 150]);
    expect(pts[pts.length - 1]).toEqual([500, 450]);
    for (let i = 1; i < pts.length; i++)
      expect(pts[i]![0] === pts[i - 1]![0] || pts[i]![1] === pts[i - 1]![1]).toBe(true);
  });
  it('round their corners with a small radius, not a curve', () => {
    expect(linePath(route(a, { x: 500, y: 400, w: 200, h: 100 }))).toMatch(/Q/);
    expect(linePath(route(a, { x: 500, y: 120, w: 200, h: 100 }))).not.toMatch(/Q/);
  });
});
