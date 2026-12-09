import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createPlayer, installVirtualClock, Stage, useStageTime } from '../src/index';

describe('virtual clock', () => {
  it('controls Date, performance.now and timers', () => {
    const clock = installVirtualClock();
    try {
      const fired: number[] = [];
      setTimeout(() => fired.push(performance.now()), 100);
      const iv = setInterval(() => fired.push(performance.now()), 40);
      expect(performance.now()).toBe(0);
      const d0 = Date.now();
      clock.advanceTo(130);
      expect(fired).toEqual([40, 80, 100, 120]);
      expect(Date.now() - d0).toBe(130);
      expect(new Date().getTime()).toBe(Date.now());
      clearInterval(iv);
      clock.advanceTo(500);
      expect(fired).toHaveLength(4);
    } finally {
      clock.restore();
    }
    expect(Date.now()).toBeGreaterThan(1_700_000_000_000);
  });

  it('runs animation-frame callbacks once per advance with the virtual time', () => {
    const g = globalThis as typeof globalThis & {
      requestAnimationFrame?: (cb: (t: number) => void) => number;
    };
    const clock = installVirtualClock();
    try {
      const seen: number[] = [];
      const loop = (t: number) => {
        seen.push(t);
        g.requestAnimationFrame!(loop);
      };
      g.requestAnimationFrame!(loop);
      clock.advanceTo(16);
      clock.advanceTo(33);
      expect(seen).toEqual([16, 33]);
    } finally {
      clock.restore();
    }
  });
});

describe('player', () => {
  function fakeRaf() {
    let wall = 0;
    const queue: ((ms: number) => void)[] = [];
    return {
      deps: { raf: (cb: (ms: number) => void) => queue.push(cb), caf: () => {}, now: () => wall },
      step(ms: number) {
        wall += ms;
        queue.splice(0).forEach((cb) => cb(wall));
      },
    };
  }

  it('plays at the given rate and stops at the end', () => {
    const f = fakeRaf();
    const p = createPlayer(2, f.deps);
    p.play();
    f.step(500);
    expect(p.get().t).toBeCloseTo(0.5);
    p.setRate(2);
    f.step(500);
    expect(p.get().t).toBeCloseTo(1.5);
    f.step(1000);
    expect(p.get()).toMatchObject({ t: 2, playing: false });
  });

  it('seeks, scrubs backwards and loops', () => {
    const f = fakeRaf();
    const p = createPlayer(2, f.deps);
    p.seek(1.5);
    p.seek(0.25);
    expect(p.get().t).toBe(0.25);
    p.seek(99);
    expect(p.get().t).toBe(2);
    p.setLoop(true);
    p.seek(1.8);
    p.play();
    f.step(400);
    expect(p.get().t).toBeCloseTo(0.2);
    expect(p.get().playing).toBe(true);
  });
});

describe('stage determinism', () => {
  function Probe() {
    const { t } = useStageTime();
    // A pure function of t: position and opacity.
    return (
      <div
        style={{ transform: `translateX(${Math.round(Math.sin(t) * 400)}px)`, opacity: (t % 1).toFixed(3) }}
      >
        {t.toFixed(3)}
      </div>
    );
  }
  const render = (t: number) =>
    renderToStaticMarkup(
      <Stage t={t} mode="export">
        <Probe />
      </Stage>,
    );

  it('renders identical markup for the same t, including after scrubbing back', () => {
    const forward = [0, 0.5, 1.25, 3].map(render);
    const backward = [3, 1.25, 0.5, 0].map(render).reverse();
    expect(backward).toEqual(forward);
    expect(new Set(forward).size).toBe(4);
  });
});

import {
  blendCamera,
  cameraAt,
  clampCamera,
  fitSource,
  fullFrameCamera,
  project,
  RECORDING_CARD,
  restCamera,
  sourceToStage,
} from '../src/camera';

describe('camera math', () => {
  const stage = { width: 1920, height: 1080 };
  const fit = fitSource({ width: 2268, height: 1472 }, stage);

  it('puts the recording card at 1690 × 883 from (115, 96), the same for every recording', () => {
    const card = { x: 115, y: 96, w: 1690, h: 883 };
    expect(fit.card).toEqual(card);
    expect(fitSource({ width: 1920, height: 1080 }, stage).card).toEqual(card);
    expect(RECORDING_CARD.radius).toBe(23);
  });

  it('covers the card edge to edge, centred, whatever the recording shape', () => {
    // 3:2-ish: taller than the card, so the width fills it and the top and bottom are clipped.
    expect(fit.rect.w).toBeCloseTo(1690);
    expect(fit.rect.x).toBeCloseTo(115);
    expect(fit.rect.y + fit.rect.h / 2).toBeCloseTo(96 + 883 / 2);
    expect(fit.rect.h).toBeGreaterThan(883);
    // 16:9: also wider than tall relative to the card, so it fills the width too.
    const wide = fitSource({ width: 1920, height: 1080 }, stage);
    expect(wide.rect.w).toBeCloseTo(1690);
    expect(wide.rect.h).toBeCloseTo(1690 * (1080 / 1920));
    // Ultra-wide: the height fills it.
    const ultra = fitSource({ width: 3440, height: 1440 }, stage);
    expect(ultra.rect.h).toBeCloseTo(883);
    expect(ultra.rect.x + ultra.rect.w / 2).toBeCloseTo(960);
    expect(sourceToStage({ x: 0, y: 0, w: 2268, h: 1472 }, fit)).toEqual(fit.rect);
  });

  it('starts full screen: the card fills the frame before it settles', () => {
    const full = fullFrameCamera(stage);
    expect(full.zoom).toBeCloseTo(1080 / 883);
    const top = project({ x: 115, y: 96 }, full, stage);
    const bottom = project({ x: 115 + 1690, y: 96 + 883 }, full, stage);
    expect(top.y).toBeCloseTo(0);
    expect(bottom.y).toBeCloseTo(1080);
    expect(top.x).toBeLessThan(0);
    expect(bottom.x).toBeGreaterThan(1920);
  });

  it('projects the focus point to the stage centre at any zoom', () => {
    const cam = { zoom: 2.5, focusX: 700, focusY: 400 };
    expect(project({ x: 700, y: 400 }, cam, stage)).toEqual({ x: 960, y: 540 });
    expect(project({ x: 710, y: 400 }, cam, stage).x).toBeCloseTo(985);
  });

  it('never shows the ground around the card when zoomed', () => {
    const c = clampCamera({ zoom: 2, focusX: fit.card.x, focusY: 0 }, fit.card, stage);
    expect(c.focusX).toBeCloseTo(fit.card.x + 480);
    expect(c.focusY).toBeCloseTo(fit.card.y + 270);
  });

  it('eases into a move, holds still (no drift), and eases back', () => {
    const rest = restCamera(stage);
    const moves = [{ start: 2, end: 6, to: { zoom: 2, focusX: 900, focusY: 500 }, ease: 1 }];
    expect(cameraAt(1, moves, rest, fit.rect, stage).zoom).toBe(1);
    // Log-space zoom: halfway is the geometric mean.
    expect(cameraAt(2.5, moves, rest, fit.rect, stage).zoom).toBeCloseTo(Math.SQRT2, 2);
    expect(cameraAt(3.2, moves, rest, fit.rect, stage).zoom).toBe(2);
    expect(cameraAt(4.8, moves, rest, fit.rect, stage).zoom).toBe(2);
    expect(cameraAt(6.5, moves, rest, fit.rect, stage).zoom).toBe(1);
  });

  it('zooms about a fixed point, so the target grows in place instead of sliding', () => {
    const rest = restCamera(stage);
    const target = { zoom: 2, focusX: 900, focusY: 500 };
    // The pivot: the stage point at the same screen position in both views.
    const pivot = { x: (900 * 2 - 960) / (2 - 1), y: (500 * 2 - 540) / (2 - 1) };
    const at = (u: number) => project(pivot, blendCamera(rest, target, u, stage), stage);
    expect(at(0.3).x).toBeCloseTo(at(0.8).x, 6);
    expect(at(0.3).y).toBeCloseTo(at(0.8).y, 6);
  });

  it('glides between close moves instead of returning to rest', () => {
    const rest = restCamera(stage);
    const moves = [
      { start: 2, end: 4, to: { zoom: 1.8, focusX: 700, focusY: 400 }, ease: 0.8 },
      { start: 4.8, end: 7, to: { zoom: 1.8, focusX: 1100, focusY: 600 }, ease: 0.8 },
    ];
    for (let t = 3.3; t <= 5.6; t += 0.1)
      expect(cameraAt(t, moves, rest, fit.rect, stage).zoom).toBeGreaterThan(1.5);
    const far = [moves[0]!, { ...moves[1]!, start: 8, end: 10 }];
    expect(cameraAt(6, far, rest, fit.rect, stage).zoom).toBe(1);
  });
});
