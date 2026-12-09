// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import type { RecorderEvent } from '@studio/core';
import {
  ChatLayoutContext,
  chatLayoutAt,
  OverlayRenderer,
  pipSlots,
  RecordingContext,
} from '@studio/overlay-sdk';
import { fitSource, Stage } from '@studio/stage';
import {
  coreOverlays,
  pointerAt,
  pointerClashes,
  resolveProps,
  roundedRectPath,
  sameTarget,
  withAlpha,
  zoomMove,
} from '../src/index';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const events: RecorderEvent[] = [
  {
    kind: 'mouse',
    t: 1,
    points: [
      [1, 100, 100],
      [1.5, 300, 200],
    ],
  },
  {
    kind: 'click',
    t: 1.6,
    stepId: 's1',
    x: 300,
    y: 200,
    target: 'button',
    bbox: { x: 250, y: 180, w: 100, h: 40 },
  },
];

describe('one pointer per target', () => {
  const box = { x: 100, y: 100, w: 200, h: 60 };
  const at = (id: string, component: string, start: number, end: number, anchor = box, author = 'agent') => ({
    id,
    component,
    start,
    end,
    author,
    anchor,
  });

  it('treats boxes that overlap by half the smaller one as the same target', () => {
    expect(sameTarget(box, { x: 120, y: 110, w: 60, h: 30 })).toBe(true);
    expect(sameTarget(box, { x: 280, y: 100, w: 200, h: 60 })).toBe(false);
    expect(sameTarget(box, { x: 400, y: 400, w: 10, h: 10 })).toBe(false);
  });

  it('flags two pointers on one target at once, and a pointer inside a zoom on it', () => {
    const c = pointerClashes([
      at('arrow', 'core:Arrow', 1, 3),
      at('box', 'core:Box', 2, 4),
      at('later', 'core:Callout', 5, 6),
      at('elsewhere', 'core:Box', 1, 3, { x: 900, y: 600, w: 100, h: 40 }),
    ]);
    expect(c.get('arrow')).toBe('box');
    expect(c.get('box')).toBe('arrow');
    expect(c.has('later')).toBe(false);
    expect(c.has('elsewhere')).toBe(false);
    expect(
      pointerClashes([at('z', 'core:Zoom', 1, 4, box, 'user'), at('b', 'core:Box', 2, 3)]).get('b'),
    ).toBe('z');
  });

  it('lets automatic zooms (which follow every click) and the click ring through', () => {
    expect(pointerClashes([at('z', 'core:Zoom', 1, 4, box, 'auto'), at('b', 'core:Box', 2, 3)]).size).toBe(0);
    expect(pointerClashes([at('r', 'core:ClickRipple', 0, 9), at('b', 'core:Box', 2, 3)]).size).toBe(0);
  });

  it('tints and outlines with exact values', () => {
    expect(withAlpha('#1F4FFF', 0.08)).toBe('rgba(31, 79, 255, 0.08)');
    expect(roundedRectPath(0, 0, 100, 40, 19)).toBe(
      'M19 0H81A19 19 0 0 1 100 19V21A19 19 0 0 1 81 40H19A19 19 0 0 1 0 21V19A19 19 0 0 1 19 0Z',
    );
  });
});

describe('core overlay helpers', () => {
  it('interpolates the pointer along recorded paths', () => {
    expect(pointerAt(events, 0.5)).toEqual({ x: 100, y: 100 });
    expect(pointerAt(events, 1.25)).toEqual({ x: 200, y: 150 });
    expect(pointerAt(events, 9)).toEqual({ x: 300, y: 200 });
  });

  it('fills defaults and validates props', () => {
    expect(resolveProps('core:Zoom', {})).toEqual({ zoom: 1.9, ease: 1 });
    expect(() => resolveProps('core:Zoom', { zoom: 9 })).toThrow();
    expect(zoomMove({ start: 1, end: 3, props: {} }, { x: 100, y: 100, w: 50, h: 20 }).to).toEqual({
      zoom: 1.9,
      focusX: 125,
      focusY: 110,
    });
  });
});

describe('every core overlay renders', () => {
  for (const [ref, mod] of Object.entries(coreOverlays)) {
    it(ref, () => {
      const host = document.createElement('div');
      const root = createRoot(host);
      const onError = vi.fn();
      const Comp = mod.default;
      const props = resolveProps(ref, ref === 'core:Captions' ? { text: 'Hello' } : {});
      act(() =>
        root.render(
          <Stage t={1.7} mode="export">
            <RecordingContext.Provider
              value={{
                events,
                fit: fitSource({ width: 1920, height: 1080 }, { width: 1920, height: 1080 }),
                sourceTime: (t) => t,
              }}
            >
              <OverlayRenderer
                id="x"
                start={1}
                end={4}
                anchor={{ x: 400, y: 300, w: 200, h: 60 }}
                onError={onError}
              >
                <Comp props={props} duration={3} />
              </OverlayRenderer>
            </RecordingContext.Provider>
          </Stage>,
        ),
      );
      expect(onError).not.toHaveBeenCalled();
      // Cues: Zoom moves the camera, Chat view the layout (it draws only in views E and F).
      if (ref !== 'core:Zoom' && ref !== 'core:ChatView')
        expect(host.querySelector('[data-stage-surface]')!.innerHTML.length).toBeGreaterThan(80);
      act(() => root.unmount());
    });
  }
});

describe('chat views', () => {
  const draw = (view: 'copy' | 'systems' | 'split', ref: string, props: Record<string, unknown> = {}) => {
    const host = document.createElement('div');
    const root = createRoot(host);
    const Comp = coreOverlays[ref]!.default;
    const layout = chatLayoutAt(5, [{ view, start: 2, end: 8 }], pipSlots()[0]!);
    act(() =>
      root.render(
        <Stage t={5} mode="export">
          <ChatLayoutContext.Provider value={layout}>
            <OverlayRenderer id="c" start={2} end={8} anchor={null}>
              <Comp props={resolveProps(ref, props)} duration={6} />
            </OverlayRenderer>
          </ChatLayoutContext.Provider>
        </Stage>,
      ),
    );
    const html = host.querySelector('[data-stage-surface]')!.innerHTML;
    act(() => root.unmount());
    return html;
  };

  it('E shows the source card and lands the value blurred when it is secret', () => {
    const html = draw('copy', 'core:ChatView', { view: 'copy' });
    expect(html).toContain('Acme HR Console');
    expect(html).toContain('blur(');
  });

  it('F shows the other system with the request and its answer', () => {
    const html = draw('systems', 'core:ChatView', { view: 'systems' });
    expect(html).toContain('GET /holidays?month=12');
    expect(html).toContain('200 OK');
  });

  it('the panel follows the view: larger text in a split', () => {
    expect(draw('split', 'core:ChatPanel')).toContain('font-size: 33.6px');
  });
});
