import {
  BRAND_RULES,
  hashString,
  type BrandBox,
  type BrandItem,
  type BrandRule,
  type VideoGround,
} from '@studio/core';
import { textFindings, type ShapeSample, type TextSample } from './guideline';
import { groundColors, videoTheme } from './identity';

/**
 * The brand check's rules (pure): what one rendered frame breaks, what text does across frames
 * (drift, half pixels), and merging per-frame findings into report items. The render page
 * measures each overlay and scene (`collectText`, `collectShapes`, `frameBackground`); the engine
 * runs these over every frame of the video.
 */

/** What the render page measured of one overlay or scene in one frame. */
export interface FrameLook {
  texts: TextSample[];
  shapes: ShapeSample[];
  /** The scene's full-frame background, when it draws one. */
  bg: { color: string; image: string } | null;
}

/** What an overlay or scene is, for the rules. */
export interface BrandTarget {
  component: string;
  /** An explainer scene (margins, ground). */
  scene: boolean;
}

export interface BrandFinding {
  rule: BrandRule;
  /** The overlay or scene id. */
  id: string;
  message: string;
  box: BrandBox | null;
  /** Same problem in the next frame: rule, id and what it is about. */
  key: string;
  /** The text it is about (layout rules skip text that is moving). */
  text?: { text: string; x: number; y: number };
}

/** Components that may sit in the caption zone: the captions, and the kit's own cards. */
const CAPTION_ZONE_OK = new Set(['core:Captions', 'core:EndCard', 'core:Intro', 'core:Outro']);
/** The logo sequences: their ambient motion and lockup are drawn by the kit itself. */
const LOGO_SEQUENCES = new Set(['core:Intro', 'core:Outro']);
/** The pointer keeps its own look (the guideline leaves the cursor as it is): no colour rules. */
const POINTER_LOOK = new Set(['core:Cursor', 'core:ClickRipple']);

/**
 * Layout rules judge the resting layout: a problem that lasts only a few frames while things move
 * (an entrance, a transition) isn't reported.
 */
export const LAYOUT_RULES = new Set<BrandRule>([
  'cut-off',
  'overlap',
  'box-spill',
  'box-padding',
  'margins',
  'top-margin',
  'frame-edge',
  'caption-zone',
]);
export const LAYOUT_MIN_S = 0.2;

type Rgb = [number, number, number];

/** `rgb(…)`, `rgba(…)` or `#RRGGBB` → [r, g, b]; null for anything else. */
export function parseColor(c: string): Rgb | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(c.trim());
  if (hex) {
    const n = parseInt(hex[1]!, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = /rgba?\(([^)]+)\)/.exec(c);
  if (!m) return null;
  const p = m[1]!
    .split(/[ ,/]+/)
    .filter(Boolean)
    .map(Number);
  return p.length >= 3 ? [p[0]!, p[1]!, p[2]!] : null;
}

const near = (a: Rgb, b: Rgb, tol = 6) => a.every((v, i) => Math.abs(v - b[i]!) <= tol);
const inSet = (c: string, set: Rgb[]) => {
  const rgb = parseColor(c);
  return !rgb || set.some((s) => near(rgb, s));
};

const SIGNAL: Rgb[] = [parseColor(videoTheme.signal)!, [255, 46, 0]];
const WHITE: Rgb = [255, 255, 255];
const BLACK: Rgb = [0, 0, 0];

/** The colours text may be on this ground: ink, muted, Cobalt, and white (on Cobalt). */
export function textPalette(ground: VideoGround): Rgb[] {
  const g = groundColors(ground);
  return [g.ink, g.muted, g.accent, g.card, g.ground, videoTheme.onAccent]
    .map((c) => parseColor(c)!)
    .concat([WHITE]);
}

/** Every colour of this ground's palette (fills and lines), plus black for dimming. */
export function fillPalette(ground: VideoGround): Rgb[] {
  const g = groundColors(ground);
  return [g.ground, g.card, g.ink, g.muted, g.line, g.accent, g.soft, videoTheme.onAccent]
    .map((c) => parseColor(c)!)
    .concat([WHITE, BLACK]);
}

const clip = (s: string) => {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > 32 ? `${one.slice(0, 31)}…` : one;
};
const boxOf = (s: { x: number; y: number; w: number; h: number }): BrandBox => ({
  x: Math.round(s.x),
  y: Math.round(s.y),
  w: Math.round(s.w),
  h: Math.round(s.h),
});
const MONO = /mono|courier|menlo|consolas|monaco|sfmono/i;
/** A small orange mark the guideline allows: a dot, or a thin rule. */
const allowedOrange = (s: ShapeSample) =>
  (s.w <= 28 && s.h <= 28) || (Math.min(s.w, s.h) <= 6 && Math.max(s.w, s.h) <= 320);

/** What one frame breaks, per overlay or scene. */
export function frameFindings(
  looks: Record<string, FrameLook>,
  targets: Record<string, BrandTarget>,
  ground: VideoGround,
): BrandFinding[] {
  const out: BrandFinding[] = [];
  const texts = textPalette(ground);
  const fills = fillPalette(ground);
  const groundRgb = parseColor(groundColors(ground).ground)!;
  let orangeMarks: { id: string; s: ShapeSample }[] = [];
  for (const [id, look] of Object.entries(looks)) {
    const target = targets[id];
    if (!target) continue;
    const logo = LOGO_SEQUENCES.has(target.component);
    const pointer = POINTER_LOOK.has(target.component);
    const add = (rule: BrandRule, message: string, box: BrandBox | null, about: string) =>
      out.push({ rule, id, message, box, key: `${rule}|${id}|${about}` });

    for (const f of textFindings(look.texts, {
      scene: target.scene,
      captionZone: CAPTION_ZONE_OK.has(target.component),
    })) {
      add(f.rule, f.message, boxOf(f.sample), f.sample.text + (f.other ? `|${f.other.text}` : ''));
      out[out.length - 1]!.text = { text: f.sample.text, x: f.sample.x, y: f.sample.y };
    }

    for (const s of look.texts) {
      const label = `"${clip(s.text)}"`;
      if (s.font && !/^sora$/i.test(s.font) && !MONO.test(s.font))
        add('font', `${label} is set in ${s.font}: every word on screen is Sora`, boxOf(s), s.text);
      if (s.weight && s.weight !== 400 && s.weight !== 600 && !MONO.test(s.font ?? ''))
        add('weight', `${label} is weight ${s.weight}: Sora 400 for text, 600 for titles`, boxOf(s), s.text);
      if (!pointer && !inSet(s.color, texts) && !inSet(s.color, SIGNAL))
        add(
          'text-colour',
          `${label} is ${s.color}: text is ink, muted, Cobalt, or white on Cobalt`,
          boxOf(s),
          s.text,
        );
      if (/^choreo(\s+labs)?$/i.test(s.text.trim()))
        add(
          'logo-text',
          `${label} is the company name typed as text: draw the logo with ChoreoLogo`,
          boxOf(s),
          s.text,
        );
    }

    for (const s of pointer ? [] : look.shapes) {
      // One problem per kind of shape and colour, wherever it moves.
      const at = `${s.kind}|${s.gradient ? 'gradient' : s.color}`;
      if (s.gradient) {
        if (!logo && s.w * s.h >= 1920 * 1080 * 0.02)
          add(
            'gradient',
            `a gradient fill (${Math.round(s.w)} × ${Math.round(s.h)} px): the ground is flat`,
            boxOf(s),
            at,
          );
        continue;
      }
      if (inSet(s.color, SIGNAL) && parseColor(s.color)) {
        if (allowedOrange(s)) orangeMarks.push({ id, s });
        else
          add(
            'orange-shape',
            `an orange ${s.kind === 'fill' ? 'fill' : 'line'} of ${Math.round(s.w)} × ${Math.round(s.h)} px: orange is only one small dot or rule`,
            boxOf(s),
            at,
          );
        continue;
      }
      if (!logo && s.w * s.h >= 576 && !inSet(s.color, fills))
        add(
          'off-palette',
          `a ${s.kind === 'fill' ? 'fill' : 'line'} in ${s.color} (${Math.round(s.w)} × ${Math.round(s.h)} px) isn't in the ${ground} palette`,
          boxOf(s),
          at,
        );
    }

    if (target.scene && !logo && look.bg) {
      const rgb = parseColor(look.bg.color);
      if (look.bg.image && /gradient|url\(/.test(look.bg.image))
        add(
          'gradient',
          `the scene's background is an image or gradient: the ground is plain and flat`,
          null,
          'bg',
        );
      else if (rgb && !near(rgb, groundRgb))
        add('ground', `the scene's background is ${look.bg.color}, not the ${ground} ground`, null, 'bg');
    }
  }
  // One small orange mark per frame, at most (a dot drawn as fill and stroke counts once).
  orangeMarks = orangeMarks.filter(
    (m, i) =>
      !orangeMarks.slice(0, i).some((o) => Math.abs(o.s.x - m.s.x) < 4 && Math.abs(o.s.y - m.s.y) < 4),
  );
  if (orangeMarks.length > 1) {
    const first = orangeMarks[0]!;
    out.push({
      rule: 'orange-count',
      id: first.id,
      message: `${orangeMarks.length} orange marks in one frame: one small dot or rule at most`,
      box: boxOf(first.s),
      key: `orange-count|${orangeMarks
        .map((m) => m.id)
        .sort()
        .join(',')}`,
    });
  }
  return out;
}

/** Seconds a settled text may keep moving by under a pixel a frame before it counts as drift. */
export const DRIFT_S = 1;
/** Seconds a still text must sit on a half pixel before it counts. */
export const SUBPIXEL_S = 0.5;

/**
 * Text motion across frames: drift (moving by under a pixel a frame, for a second or more) and
 * text resting on a half pixel. Feed frames in order; `findings()` returns them per frame time.
 */
export class MotionTracker {
  private last = new Map<string, { x: number; y: number; size: number; t: number }>();
  private runs = new Map<
    string,
    { kind: 'drift' | 'subpixel'; from: number; to: number; box: BrandBox; text: string; id: string }
  >();
  private done: {
    kind: 'drift' | 'subpixel';
    from: number;
    to: number;
    box: BrandBox;
    text: string;
    id: string;
  }[] = [];

  constructor(private readonly frame: number) {}

  /** One frame's text, per overlay or scene id; `skip` (a camera move) ends any run. */
  add(t: number, looks: Record<string, FrameLook>, skip = false) {
    const seen = new Set<string>();
    for (const [id, look] of Object.entries(looks))
      for (const s of look.texts) {
        if (s.zoomed) continue;
        const key = `${id}|${s.text}`;
        seen.add(key);
        const prev = this.last.get(key);
        this.last.set(key, { x: s.x, y: s.y, size: s.size, t });
        const adjacent = prev && t - prev.t <= this.frame * 1.5;
        const dx = prev ? Math.abs(s.x - prev.x) : 0;
        const dy = prev ? Math.abs(s.y - prev.y) : 0;
        const d = Math.max(dx, dy);
        const crawling = !skip && adjacent && Math.abs(s.size - prev.size) < 0.01 && d > 0.02 && d < 1;
        const still = adjacent && d <= 0.02;
        this.step(`drift|${key}`, 'drift', !!crawling, t, s, id);
        this.step(`subpixel|${key}`, 'subpixel', !skip && !!still && !!s.subpixel, t, s, id);
      }
    for (const k of [...this.runs.keys()]) {
      const text = k.slice(k.indexOf('|') + 1);
      if (!seen.has(text)) this.end(k);
    }
  }

  private step(k: string, kind: 'drift' | 'subpixel', on: boolean, t: number, s: TextSample, id: string) {
    const run = this.runs.get(k);
    if (on) {
      if (run && t - run.to <= this.frame * 1.5) run.to = t;
      else {
        if (run) this.end(k);
        this.runs.set(k, { kind, from: t, to: t, box: boxOf(s), text: s.text, id });
      }
    } else if (run) this.end(k);
  }

  private end(k: string) {
    const run = this.runs.get(k);
    this.runs.delete(k);
    if (!run) return;
    if (run.to - run.from + this.frame >= (run.kind === 'drift' ? DRIFT_S : SUBPIXEL_S)) this.done.push(run);
  }

  /** The drift and half-pixel spans found, as report items' raw material. */
  spans(): {
    rule: 'drift' | 'subpixel';
    id: string;
    from: number;
    to: number;
    box: BrandBox;
    message: string;
    key: string;
  }[] {
    for (const k of [...this.runs.keys()]) this.end(k);
    return this.done.map((r) => ({
      rule: r.kind,
      id: r.id,
      from: r.from,
      to: r.to,
      box: r.box,
      key: `${r.kind}|${r.id}|${r.text}`,
      message:
        r.kind === 'drift'
          ? `"${clip(r.text)}" keeps moving by under a pixel a frame for ${(r.to - r.from).toFixed(1)} s: text never drifts; moves end and stop`
          : `"${clip(r.text)}" rests on a half pixel for ${(r.to - r.from).toFixed(1)} s: end the move on whole pixels (no transform once settled)`,
    }));
  }
}

/** Raw material for one report item: where, when and what. */
export interface BrandSpan {
  rule: BrandRule;
  id: string | null;
  from: number;
  to: number;
  box: BrandBox | null;
  message: string;
  key: string;
}

/**
 * Per-frame findings → spans: the same problem (key) in frames no more than `gap` seconds apart
 * is one span, with the first frame's message and box.
 */
export function mergeFindings(frames: { t: number; findings: BrandFinding[] }[], gap: number): BrandSpan[] {
  const open = new Map<string, BrandSpan>();
  const out: BrandSpan[] = [];
  for (const f of frames) {
    for (const x of f.findings) {
      const cur = open.get(x.key);
      if (cur && f.t - cur.to <= gap) cur.to = f.t;
      else {
        if (cur) out.push(cur);
        open.set(x.key, {
          rule: x.rule,
          id: x.id,
          from: f.t,
          to: f.t,
          box: x.box,
          message: x.message,
          key: x.key,
        });
      }
    }
  }
  out.push(...open.values());
  return out
    .filter((s) => !LAYOUT_RULES.has(s.rule) || s.to - s.from + gap / 1.5 >= LAYOUT_MIN_S)
    .sort((a, b) => a.from - b.from || a.rule.localeCompare(b.rule));
}

/** A span as a report item (open, no image yet). */
export function spanItem(
  span: BrandSpan,
  targets: Record<string, BrandTarget>,
  source: 'measured' | 'visual' = 'measured',
): BrandItem {
  const target = span.id && targets[span.id] ? { id: span.id, component: targets[span.id]!.component } : null;
  const fingerprint = hashString(`${span.rule}|${target?.component ?? ''}|${span.key}`);
  return {
    id: `${fingerprint}-${Math.round(span.from * 1000)}`,
    fingerprint,
    rule: span.rule,
    severity: BRAND_RULES[span.rule].severity,
    source,
    from: Math.round(span.from * 1000) / 1000,
    to: Math.round(span.to * 1000) / 1000,
    target,
    box: span.box,
    message: span.message,
    image: null,
    status: 'open',
  };
}

/**
 * Drops layout findings about text that moved since the previous frame (an entrance, a scroll,
 * a transition): layout rules judge the resting layout. `prev` maps `id|text` to the position in
 * the previous frame; returns the next frame's map.
 */
export function settledOnly(
  findings: BrandFinding[],
  looks: Record<string, FrameLook>,
  prev: Map<string, { x: number; y: number }>,
): { findings: BrandFinding[]; positions: Map<string, { x: number; y: number }> } {
  const positions = new Map<string, { x: number; y: number }>();
  for (const [id, look] of Object.entries(looks))
    for (const s of look.texts) positions.set(`${id}|${s.text}`, { x: s.x, y: s.y });
  const moving = (f: BrandFinding) => {
    if (!f.text || !LAYOUT_RULES.has(f.rule)) return false;
    const p = prev.get(`${f.id}|${f.text.text}`);
    return !p || Math.abs(p.x - f.text.x) > 0.5 || Math.abs(p.y - f.text.y) > 0.5;
  };
  return { findings: findings.filter((f) => !moving(f)), positions };
}
