import { useEffect, useMemo, useRef, useState } from 'react';
import { parseTimeline, type Timeline } from '@studio/core';
import {
  collectShapes,
  collectText,
  frameBackground,
  type FrameLook,
  type TextSample,
} from '@studio/overlay-sdk';
import { canvasCommits, exportFrameReady, videosSettled } from '@studio/stage';
import { useLatestTake } from '../useTake';
import { resolveTimeline } from '../studio/resolve';
import { StageHost } from '../studio/StageHost';
import { useOverlayRegistry } from '../studio/useOverlayRegistry';
import { useTimeline } from '../studio/useTimeline';

interface RenderRequest {
  t: number;
  /** Renders this timeline instead of the project's (check_overlay adds a test instance). */
  timeline?: unknown;
  /** Overlay or scene ids whose visible text to measure for the guideline checks; '*' for all. */
  audit?: string[] | '*';
  /** Measure everything the brand check needs (text, shapes, background) of every overlay and scene. */
  look?: boolean;
  /** Don't wait for the recording to seek (the brand check measures overlays and scenes only). */
  fast?: boolean;
}
interface RenderResult {
  /** Overlay id or component → error message, for overlays that failed to load or render. */
  errors: Record<string, string>;
  /** Visible text per overlay or scene id, when the request asked for an audit. */
  audit?: Record<string, TextSample[]>;
  /** Text, shapes and background per overlay or scene id, when the request asked for a look. */
  look?: Record<string, FrameLook>;
}

/** The brand check's measurements of every overlay and scene on the stage. */
function lookFrame(): Record<string, FrameLook> {
  const surface = document.querySelector('[data-stage-surface]');
  if (!surface) return {};
  const out: Record<string, FrameLook> = {};
  for (const el of surface.querySelectorAll('[data-overlay-id]')) {
    const id = el.getAttribute('data-overlay-id')!;
    const cur = (out[id] ??= { texts: [], shapes: [], bg: null });
    cur.texts.push(...collectText(el, surface));
    cur.shapes.push(...collectShapes(el, surface));
    cur.bg ??= frameBackground(el, surface);
  }
  return out;
}

/** The text of the requested overlays and scenes, measured on the stage. */
function auditFrame(ids: string[] | '*'): Record<string, TextSample[]> {
  const surface = document.querySelector('[data-stage-surface]');
  if (!surface) return {};
  const out: Record<string, TextSample[]> = {};
  for (const el of surface.querySelectorAll('[data-overlay-id]')) {
    const id = el.getAttribute('data-overlay-id')!;
    if (ids !== '*' && !ids.includes(id)) continue;
    (out[id] ??= []).push(...collectText(el, surface));
  }
  return out;
}

declare global {
  interface Window {
    __studioReady?: boolean;
    __studioRender?: (req: RenderRequest) => Promise<RenderResult>;
    /** Many frames in one call, measured for the brand check (no screenshots). */
    __studioAudit?: (req: { times: number[] }) => Promise<{ t: number; errors: Record<string, string>; look: Record<string, FrameLook> }[]>;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The headless renderer's page: one Stage at 1920×1080, driven by the engine through
 * `window.__studioRender({t, timeline?})`, which resolves once overlays are loaded, the video
 * has seeked and the frame is drawn. With `?export=1` the stage is in export mode: recorded
 * frames come exact from WebCodecs and the canvas is drawn once per request (exportFrameReady).
 * Opened by Playwright, never by people.
 */
export function RenderScreen({ slug }: { slug: string }) {
  const tl = useTimeline(slug);
  const exportMode = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('export') === '1';
  const { take, events, media } = useLatestTake(slug);
  const { registry, status } = useOverlayRegistry(slug);
  const [req, setReq] = useState<{
    t: number;
    timeline: Timeline | null;
    audit?: string[] | '*';
    look?: boolean;
    fast?: boolean;
    /** The canvases' commit counts before this request (export waits for the next commit). */
    commits: Map<number, number>;
    done: (r: RenderResult) => void;
  } | null>(null);
  const errors = useRef<Record<string, string>>({});
  const live = useRef({ registry, status });
  useEffect(() => {
    live.current = { registry, status };
  }, [registry, status]);

  const timeline = req?.timeline ?? tl.timeline;
  const resolved = useMemo(() => (timeline ? resolveTimeline(timeline, events) : null), [timeline, events]);
  const ready = !!(tl.timeline && take && resolved);

  useEffect(() => {
    if (!ready) return;
    window.__studioRender = (r) =>
      new Promise((done) => {
        errors.current = {};
        setReq({
          t: r.t,
          timeline: r.timeline ? parseTimeline(r.timeline) : null,
          ...(r.audit ? { audit: r.audit } : {}),
          ...(r.look ? { look: true } : {}),
          ...(r.fast ? { fast: true } : {}),
          commits: canvasCommits(),
          done,
        });
      });
    window.__studioAudit = async ({ times }) => {
      const out = [];
      for (const t of times) {
        const r = await window.__studioRender!({ t, look: true, fast: true });
        out.push({ t, errors: r.errors, look: r.look ?? {} });
      }
      return out;
    };
    window.__studioReady = true;
    return () => {
      window.__studioReady = false;
    };
  }, [ready]);

  // After a request renders: wait for its components, the video seek and the drawn frame.
  useEffect(() => {
    if (!req || !timeline) return;
    let cancelled = false;
    void (async () => {
      const wanted = [...new Set(timeline.overlays.map((o) => o.component))];
      const until = performance.now() + 15_000;
      for (;;) {
        const { registry: reg, status: st } = live.current;
        if (wanted.every((c) => reg[c] || st[c]?.error) || performance.now() > until) break;
        await sleep(50);
      }
      if (req.fast) {
        // Overlays and scenes only: one paint after the commit, no video seek.
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      } else if (exportMode) {
        // Exact recorded frames, then one explicit draw (the canvas doesn't render on its own).
        await exportFrameReady(req.t, req.commits).catch((e: unknown) => {
          errors.current.recording = e instanceof Error ? e.message : String(e);
        });
      } else await videosSettled();
      if (cancelled) return;
      const { status: st, registry: reg } = live.current;
      for (const c of wanted) {
        if (st[c]?.error) errors.current[c] = st[c]!.error!;
        else if (!reg[c]) errors.current[c] = 'the component did not load';
      }
      req.done({
        errors: { ...errors.current },
        ...(req.audit ? { audit: auditFrame(req.audit) } : {}),
        ...(req.look ? { look: lookFrame() } : {}),
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [req, timeline, exportMode]);

  if (!take || !resolved || !timeline) return null;
  const src = media(take.video);
  if (!src) return null;
  const t = req?.t ?? 0;
  return (
    <div style={{ width: 1920, height: 1080 }}>
      <StageHost
        take={take}
        src={src}
        events={events}
        instances={resolved.instances}
        t={t}
        playing={false}
        sourceTime={resolved.sourceTime}
        registry={registry}
        captions={timeline.captions}
        layers={resolved.layersAt(t)}
        ground={resolved.ground}
        settle={resolved.settleAt(t)}
        holdZoom={resolved.holdZoomAt(t)}
        mode={exportMode ? 'export' : 'preview'}
        onOverlayError={(id, e) => {
          errors.current[id] = e.message;
        }}
      />
    </div>
  );
}
