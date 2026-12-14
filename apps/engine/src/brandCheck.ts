import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  brandTimelineHash,
  BrandReport,
  buildTimeMap,
  RpcError,
  type BrandItem,
  type BrandProgress,
  type BrandRange,
  type Timeline,
  openingProblems,
} from '@studio/core';
import {
  frameFindings,
  mergeFindings,
  MotionTracker,
  settledOnly,
  spanItem,
  type BrandSpan,
  type BrandTarget,
  type FrameLook,
} from '@studio/overlay-sdk';
import { pointerClashes } from '@studio/overlays-core';
import type { AuditedFrame, RenderedFrame } from '@studio/exporters/node';
import type { BrandEyes } from './brandEyes';

/**
 * The brand check: every frame of the video (or of a range the user gives) measured against the
 * demo-video identity, merged into report items the user can send to the agent to fix. See
 * `BRAND_RULES` (core) for the rules and `brandRules` (overlay-sdk) for how frames are judged.
 */

export interface BrandCheckDeps {
  dir(slug: string): string;
  timeline(slug: string): Promise<Timeline>;
  stage: {
    audit(
      slug: string,
      times: number[],
      opts: { progress?: (done: number) => void; signal?: AbortSignal },
    ): Promise<AuditedFrame[]>;
    render(slug: string, times: number[]): Promise<RenderedFrame[]>;
  };
  progress(p: BrandProgress): void;
  changed(slug: string): void;
  /** The agent's review by eye (optional, step 16.4). */
  eyes?: Pick<BrandEyes, 'review'>;
}

/** Report items whose frame is drawn (the rest show without a picture). */
const MAX_IMAGES = 200;
/** Camera moves the drift rule leaves alone (seconds after a zoom or focus ends). */
const CAMERA_OUT = 0.6;
const CAPTION_CHARS = 42;
const CAPTION_MIN_S = 0.8;

const fmt = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

/** Which overlays and scenes the rules know: overlays, and explainer scenes. */
export function brandTargets(tl: Timeline): Record<string, BrandTarget> {
  const out: Record<string, BrandTarget> = {};
  for (const o of tl.overlays) out[o.id] = { component: o.component, scene: false };
  for (const s of tl.scenes)
    if (s.kind === 'explainer')
      out[s.id] = { component: (s as { component: string }).component, scene: true };
  return out;
}

/** Problems found from the timeline alone, with when they show. */
export function timelineSpans(tl: Timeline, duration: number): BrandSpan[] {
  const out: BrandSpan[] = [];
  const name = (id: string) => {
    const o = tl.overlays.find((x) => x.id === id);
    return o ? `${o.component.replace(/^core:/, '')} ${id}` : id;
  };
  const byId = new Map(tl.overlays.map((o) => [o.id, o]));
  const target = (o: Timeline['overlays'][number]) =>
    o.anchor
      ? (tl.steps.find((s) => s.id === o.anchor!.stepId)?.bbox ?? null)
      : ((o as { rect?: never }).rect ?? null);
  const seen = new Set<string>();
  for (const [a, b] of pointerClashes(
    tl.overlays.map((o) => ({
      id: o.id,
      component: o.component,
      start: o.start,
      end: o.end,
      author: o.author,
      anchor: target(o),
    })),
  )) {
    const key = [a, b].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    const oa = byId.get(a);
    const ob = byId.get(b);
    if (!oa || !ob) continue;
    out.push({
      rule: 'one-pointer',
      id: a,
      from: Math.max(oa.start, ob.start),
      to: Math.min(oa.end, ob.end),
      box: target(oa) ?? null,
      message: `${name(a)} and ${name(b)} point at the same target at the same time: one pointer per target`,
      key: `one-pointer|${key}`,
    });
  }
  for (const o of tl.overlays) {
    if (o.component !== 'core:Callout') continue;
    const p = o.props as { title?: string; text?: string };
    const n = `${p.title ?? ''} ${p.text ?? ''}`.trim().split(/\s+/).filter(Boolean).length;
    if (n > 4)
      out.push({
        rule: 'callout-words',
        id: o.id,
        from: o.start,
        to: o.end,
        box: null,
        message: `${name(o.id)} has ${n} words: a callout is four words at most`,
        key: `callout-words|${o.id}`,
      });
  }
  for (const p of openingProblems(tl))
    out.push({
      rule: p.rule,
      id: p.id,
      from: p.from,
      to: Math.max(p.to, p.from + 1 / 30),
      box: null,
      message: p.message,
      key: `${p.rule}|${p.id ?? ''}`,
    });
  const last = tl.scenes.at(-1);
  const closing =
    !last || last.kind !== 'explainer'
      ? 'the video ends on a recording: it should end on the end card, or the outro on the last part'
      : last.component !== 'core:EndCard' && last.component !== 'core:Outro'
        ? `the video ends on ${last.component}: it should end on the end card, or on the outro when it is the last part`
        : null;
  if (closing)
    out.push({
      rule: 'closing',
      id: null,
      from: Math.max(0, duration - 1),
      to: duration,
      box: null,
      message: closing,
      key: 'closing',
    });
  if (tl.showCaptions)
    for (const c of tl.captions) {
      const lines = c.text.split('\n');
      if (lines.length > 1 || lines.some((l) => l.length > CAPTION_CHARS))
        out.push({
          rule: 'caption-length',
          id: null,
          from: c.start,
          to: c.end,
          box: null,
          message: `caption at ${fmt(c.start)} is too long to read ("${c.text.replace(/\n/g, ' / ').slice(0, 60)}")`,
          key: `caption-length|${c.text}`,
        });
      if (c.end - c.start < CAPTION_MIN_S)
        out.push({
          rule: 'caption-time',
          id: null,
          from: c.start,
          to: c.end,
          box: null,
          message: `caption at ${fmt(c.start)} is on screen for only ${(c.end - c.start).toFixed(2)} s`,
          key: `caption-time|${c.text}`,
        });
    }
  return out;
}

/** Stretches where the camera moves on purpose (zoom and focus overlays, held frames with the zoom on). */
function cameraMoves(tl: Timeline): { from: number; to: number }[] {
  const out = tl.overlays
    .filter((o) => /^core:(Zoom|Highlight|Focus)$/.test(o.component))
    .map((o) => ({ from: o.start, to: o.end + CAMERA_OUT }));
  if (tl.holdZoom) {
    const tm = buildTimeMap(tl);
    for (const g of tm.segments)
      if (g.segment.kind === 'hold') out.push({ from: g.start, to: g.end + CAMERA_OUT });
  }
  return out;
}

function ffmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) =>
    execFile('ffmpeg', ['-v', 'error', ...args], (e, _o, stderr) =>
      e ? reject(new Error(stderr || e.message)) : resolve(),
    ),
  );
}

/** A frame as a JPEG with the item's box drawn in Cobalt (a little outside the box). */
export async function markedFrame(png: Buffer, box: BrandItem['box']): Promise<Buffer> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'studio-brand-'));
  try {
    const src = path.join(dir, 'f.png');
    const out = path.join(dir, 'f.jpg');
    await writeFile(src, png);
    const pad = 8;
    const vf = box
      ? `drawbox=x=${Math.max(0, box.x - pad)}:y=${Math.max(0, box.y - pad)}:w=${Math.max(8, box.w + 2 * pad)}:h=${Math.max(8, box.h + 2 * pad)}:color=0x1F4FFF@0.95:t=6`
      : 'null';
    await ffmpeg(['-i', src, '-vf', vf, '-q:v', '4', out]);
    return await readFile(out);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export class BrandCheck {
  private jobs = new Map<string, AbortController>();

  constructor(private readonly deps: BrandCheckDeps) {}

  private file(slug: string) {
    return path.join(this.deps.dir(slug), '.studio', 'brand-check.json');
  }

  async get(slug: string): Promise<BrandReport | null> {
    const raw = await readFile(this.file(slug), 'utf8').catch(() => null);
    if (!raw) return null;
    const r = BrandReport.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  }

  private async save(report: BrandReport) {
    const f = this.file(report.slug);
    await mkdir(path.dirname(f), { recursive: true });
    await writeFile(`${f}.tmp`, JSON.stringify(report, null, 2));
    await rename(`${f}.tmp`, f);
    this.deps.changed(report.slug);
  }

  running(slug: string): boolean {
    return this.jobs.has(slug);
  }

  /** Starts a check in the background; progress and the saved report follow as events. */
  start(slug: string, range: BrandRange | null, visual = false): void {
    if (this.jobs.has(slug)) throw new RpcError('a brand check is already running', 'bad_request');
    if (range && range.to <= range.from) throw new RpcError('the range ends before it starts', 'bad_request');
    const abort = new AbortController();
    this.jobs.set(slug, abort);
    void this.run(slug, range, visual, abort.signal)
      .catch((e: unknown) => {
        const stopped = abort.signal.aborted;
        this.deps.progress({
          slug,
          state: stopped ? 'stopped' : 'failed',
          done: 0,
          total: 0,
          message: stopped ? 'Stopped' : e instanceof Error ? e.message : String(e),
        });
      })
      .finally(() => this.jobs.delete(slug));
  }

  /**
   * Checks the whole video now (measured only) and returns the saved report: the agent's
   * check_video runs it, so the agent, QA and the editor share one verdict. Throws when a check
   * is already running.
   */
  async checkNow(slug: string, signal?: AbortSignal): Promise<BrandReport> {
    if (this.jobs.has(slug)) throw new RpcError('a brand check is already running', 'bad_request');
    const abort = new AbortController();
    signal?.addEventListener('abort', () => abort.abort());
    this.jobs.set(slug, abort);
    try {
      return await this.run(slug, null, false, abort.signal);
    } catch (e) {
      this.deps.progress({
        slug,
        state: abort.signal.aborted ? 'stopped' : 'failed',
        done: 0,
        total: 0,
        message: e instanceof Error ? e.message : String(e),
      });
      throw e;
    } finally {
      this.jobs.delete(slug);
    }
  }

  stop(slug: string): void {
    this.jobs.get(slug)?.abort();
  }

  /**
   * Why the video can't be exported while a passing brand check is required, or null: no check
   * yet, one from before the last edits, or open items.
   */
  async exportBlock(slug: string): Promise<string | null> {
    const r = await this.get(slug);
    if (!r)
      return 'This workspace exports only brand-checked videos: run the brand check in the editor first.';
    if (r.timelineHash !== brandTimelineHash(await this.deps.timeline(slug)))
      return 'This workspace exports only brand-checked videos: the brand check is from before your last edits. Check again in the editor.';
    const open = r.items.filter((i) => i.status === 'open' || i.status === 'sent').length;
    if (open)
      return `This workspace exports only brand-checked videos: ${open} brand problem${open === 1 ? ' is' : 's are'} still open. Fix or ignore ${open === 1 ? 'it' : 'them'} in the editor.`;
    return null;
  }

  /** Measures [from, to] of the video as it is now, leaving out what the user ignored. */
  async measureOpen(slug: string, range: BrandRange): Promise<BrandItem[]> {
    const ignored = new Set((await this.get(slug))?.ignored ?? []);
    const { items } = await this.measure(slug, await this.deps.timeline(slug), range);
    return items.filter((i) => !ignored.has(i.fingerprint));
  }

  /** Measures [from, to] of the video and returns its items (nothing saved). */
  async measure(
    slug: string,
    tl: Timeline,
    range: BrandRange,
    opts: { signal?: AbortSignal; progress?: (done: number, total: number) => void } = {},
  ): Promise<{ items: BrandItem[]; frames: number }> {
    const fps = tl.fps || 30;
    const frame = 1 / fps;
    const times: number[] = [];
    for (let f = Math.ceil(range.from * fps - 1e-6); f / fps < range.to - 1e-6; f++)
      times.push(Math.round((f / fps) * 1e6) / 1e6);
    const targets = brandTargets(tl);
    const audited = await this.deps.stage.audit(slug, times, {
      ...(opts.signal ? { signal: opts.signal } : {}),
      progress: (done) => opts.progress?.(done, times.length),
    });
    const moves = cameraMoves(tl);
    const tracker = new MotionTracker(frame);
    let positions = new Map<string, { x: number; y: number }>();
    const perFrame = audited.map((a) => {
      const looks = a.look as Record<string, FrameLook>;
      tracker.add(
        a.t,
        looks,
        moves.some((m) => a.t >= m.from && a.t <= m.to),
      );
      const settled = settledOnly(frameFindings(looks, targets, tl.ground), looks, positions);
      positions = settled.positions;
      const findings = settled.findings;
      for (const [id, msg] of Object.entries(a.errors))
        findings.push({
          rule: 'render',
          id,
          message: `${id} failed to draw: ${msg}`,
          box: null,
          key: `render|${id}`,
        });
      return { t: a.t, findings };
    });
    const tm = buildTimeMap(tl);
    const spans = [
      ...mergeFindings(perFrame, frame * 1.5),
      ...tracker.spans(),
      ...timelineSpans(tl, tm.duration).filter((s) => s.to >= range.from && s.from <= range.to),
    ];
    return { items: spans.map((s) => spanItem(s, targets)), frames: times.length };
  }

  private async run(
    slug: string,
    range: BrandRange | null,
    visual: boolean,
    signal: AbortSignal,
  ): Promise<BrandReport> {
    const started = Date.now();
    const tl = await this.deps.timeline(slug);
    const duration = buildTimeMap(tl).duration;
    const span = range
      ? { from: Math.max(0, Math.min(range.from, duration)), to: Math.min(range.to, duration) }
      : { from: 0, to: duration };
    const say = (state: BrandProgress['state'], done: number, total: number, message: string) =>
      this.deps.progress({ slug, state, done, total, message });
    say('measuring', 0, 1, 'Starting the renderer');
    const { items: found, frames } = await this.measure(slug, tl, span, {
      signal,
      progress: (done, total) => say('measuring', done, total, `Measuring frame ${done} of ${total}`),
    });

    // The agent's review by eye, when asked for.
    let note: string | undefined;
    if (visual) {
      if (!this.deps.eyes) note = 'The review by eye is not available here.';
      else {
        const eye = await this.deps.eyes.review(slug, tl, span, {
          whole: !range,
          signal,
          progress: (done, total, message) => say('reviewing', done, total, message),
        });
        found.push(...eye.items);
        note = eye.note;
      }
    }

    // Keep the earlier report outside the range; carry over what the user did with each problem.
    const prev = await this.get(slug);
    const ignored = new Set(prev?.ignored ?? []);
    const before = new Map((prev?.items ?? []).map((i) => [i.fingerprint, i]));
    const items = found.map((i) => {
      if (ignored.has(i.fingerprint)) return { ...i, status: 'ignored' as const };
      const old = before.get(i.fingerprint);
      if (old?.status === 'sent')
        return { ...i, status: 'sent' as const, ...(old.noteId ? { noteId: old.noteId } : {}) };
      return i;
    });
    const outside = (i: BrandItem) => i.to < span.from || i.from > span.to;
    // Items by eye stay from an earlier review unless this run looked again (it costs a run).
    const kept = (prev?.items ?? []).filter((i) =>
      i.source === 'visual' ? !visual || outside(i) : range !== null && outside(i),
    );

    // The first frame of each item, with its box drawn.
    const dir = path.join(this.deps.dir(slug), '.studio', 'brand');
    await mkdir(dir, { recursive: true });
    const drawn = items.filter((i) => i.status !== 'ignored').slice(0, MAX_IMAGES);
    for (const [n, item] of drawn.entries()) {
      if (signal.aborted) throw new Error('stopped');
      say('imaging', n, drawn.length, `Drawing problem ${n + 1} of ${drawn.length}`);
      const at = Math.min(item.from, Math.max(0, duration - 0.05));
      const [png] = await this.deps.stage.render(slug, [at]);
      if (!png) continue;
      await writeFile(path.join(dir, `${item.id}.jpg`), await markedFrame(png.png, item.box));
      item.image = `.studio/brand/${item.id}.jpg`;
    }

    const report: BrandReport = {
      slug,
      runAt: Date.now(),
      timelineHash: brandTimelineHash(tl),
      range,
      frames,
      durationMs: Date.now() - started,
      visual,
      ...(note ? { note } : {}),
      items: [...kept, ...items].sort((a, b) => a.from - b.from),
      ignored: [...ignored],
    };
    await this.save(report);
    const open = report.items.filter((i) => i.status === 'open').length;
    say(
      'done',
      frames,
      frames,
      `${frames} frames in ${(report.durationMs / 1000).toFixed(0)} s: ${open ? `${open} problem${open === 1 ? '' : 's'}` : 'nothing'} to fix`,
    );
    return report;
  }

  /** Ignores (or stops ignoring) items; ignoring carries over to later runs by fingerprint. */
  async ignore(slug: string, ids: string[], ignore: boolean): Promise<BrandReport> {
    const r = await this.get(slug);
    if (!r) throw new RpcError('there is no brand check yet', 'not_found');
    const prints = new Set(r.items.filter((i) => ids.includes(i.id)).map((i) => i.fingerprint));
    const ignored = new Set(r.ignored);
    for (const p of prints) {
      if (ignore) ignored.add(p);
      else ignored.delete(p);
    }
    const next: BrandReport = {
      ...r,
      ignored: [...ignored],
      items: r.items.map((i) =>
        prints.has(i.fingerprint)
          ? { ...i, status: ignore ? 'ignored' : i.status === 'ignored' ? 'open' : i.status }
          : i,
      ),
    };
    await this.save(next);
    return next;
  }

  /**
   * After the agent's fix is kept: measures each item sent as one of `noteIds` again, over its
   * own time range, and marks it fixed (gone) or open (still there).
   */
  async recheck(slug: string, noteIds: string[]): Promise<void> {
    const r = await this.get(slug);
    const sent = (r?.items ?? []).filter((i) => i.noteId && noteIds.includes(i.noteId));
    if (!r || !sent.length) return;
    // A check running now measures them anyway.
    if (this.running(slug)) return;
    const tl = await this.deps.timeline(slug);
    const duration = buildTimeMap(tl).duration;
    const fixed: string[] = [];
    const open: string[] = [];
    for (const item of sent) {
      // Seen by eye: nothing to measure, so the kept fix counts.
      if (item.source === 'visual') {
        fixed.push(item.id);
        continue;
      }
      const span = {
        from: Math.max(0, item.from - 0.1),
        to: Math.min(duration, Math.max(item.to, item.from + 1) + 0.1),
      };
      const { items } = await this.measure(slug, tl, span).catch(() => ({ items: null }));
      if (!items) continue;
      (items.some((f) => f.fingerprint === item.fingerprint) ? open : fixed).push(item.id);
    }
    if (fixed.length) await this.setStatus(slug, fixed, 'fixed');
    if (open.length) await this.setStatus(slug, open, 'open');
  }

  /** Items sent as `noteIds` go back to open (the fix was undone or the note reopened). */
  async reopen(slug: string, noteIds: string[]): Promise<void> {
    const r = await this.get(slug);
    const ids = (r?.items ?? []).filter((i) => i.noteId && noteIds.includes(i.noteId)).map((i) => i.id);
    if (ids.length) await this.setStatus(slug, ids, 'open');
  }

  /** Sets the status of items (sent with their notes, fixed, open again). */
  async setStatus(
    slug: string,
    ids: string[],
    status: BrandItem['status'],
    notes: Record<string, string> = {},
  ) {
    const r = await this.get(slug);
    if (!r) return null;
    const next: BrandReport = {
      ...r,
      items: r.items.map((i) =>
        ids.includes(i.id) ? { ...i, status, ...(notes[i.id] ? { noteId: notes[i.id] } : {}) } : i,
      ),
    };
    await this.save(next);
    return next;
  }
}
