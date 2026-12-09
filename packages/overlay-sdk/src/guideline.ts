import { layout } from './motion/layout';

/**
 * The guideline checks a frame can prove (the "Checklist before handing over" in the
 * demo-video identity skill): nothing under 24 px, no orange text, text clear of the caption
 * zone, and in explainers the 7% side margins and 5% top; plus layout faults: text that spills
 * out of or touches its box, is cut off or shortened with "…", or sits on other text. The render page measures the text of
 * the components a check asks about (`collectText`); `guidelineIssues` turns that into problems.
 */

/** One run of visible text, measured on the 1920 × 1080 stage. */
export interface TextSample {
  text: string;
  /** Rendered size (px on the stage, after transforms). */
  size: number;
  /** Computed CSS colour, e.g. `rgb(255, 70, 0)`. */
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Magnified by a transform (a camera focus move): it may leave the margins on purpose. */
  zoomed?: boolean;
  /**
   * The box the text sits in (the nearest element with a fill or a border, not the frame), inner
   * edge (inside its border), on the stage.
   */
  box?: { x: number; y: number; w: number; h: number };
  /** Partly hidden by an element that clips it: it doesn't fit. */
  cut?: boolean;
  /** Shortened with an ellipsis (text-overflow). */
  truncated?: boolean;
  /** The first font family it is set in (e.g. `Sora`), and its weight. */
  font?: string;
  weight?: number;
  /**
   * Drawn on a fractional pixel by a transform that doesn't scale (a move that hasn't ended on a
   * whole pixel): its edges look soft, and it crawls when it moves slowly.
   */
  subpixel?: boolean;
}

export const GUIDELINE = {
  minText: 24,
  margin: layout.margin,
  top: 54,
  captionTop: 1080 * 0.85,
  /** Signal orange and its bright variant: allowed only as a small dot or rule, never on text. */
  orange: ['rgb(255, 70, 0)', 'rgb(255, 46, 0)'],
  /** Least room between text and its box's side edges (the kit pads boxes 20 px; chips 13 px). */
  sidePad: 10,
  /** Two texts overlap when they share more than this part of the smaller one's area. */
  overlap: 0.15,
} as const;

export interface GuidelineOptions {
  /** Explainer scenes also keep the 7% side margins and the 5% top. */
  scene?: boolean;
  /** Components allowed in the caption zone (the captions themselves). */
  captionZone?: boolean;
}

const clip = (s: string) => {
  const one = s.replace(/\s+/g, ' ').trim();
  return one.length > 32 ? `${one.slice(0, 31)}…` : one;
};

/** Which guideline rule a text problem breaks. */
export type TextRule =
  | 'text-size'
  | 'orange-text'
  | 'truncated'
  | 'cut-off'
  | 'box-spill'
  | 'box-padding'
  | 'caption-zone'
  | 'margins'
  | 'top-margin'
  | 'frame-edge'
  | 'overlap';

export interface TextFinding {
  rule: TextRule;
  message: string;
  sample: TextSample;
  /** The other text, for an overlap. */
  other?: TextSample;
}

/** Problems in one frame's text, with the rule each breaks. */
export function textFindings(samples: readonly TextSample[], opts: GuidelineOptions = {}): TextFinding[] {
  const out: TextFinding[] = [];
  for (const s of samples) {
    const label = `"${clip(s.text)}"`;
    const add = (rule: TextRule, message: string) => out.push({ rule, message, sample: s });
    if (s.size < GUIDELINE.minText - 0.5)
      add('text-size', `${label} is ${Math.round(s.size)} px: nothing under ${GUIDELINE.minText} px at 1080p`);
    if (GUIDELINE.orange.some((c) => s.color.replace(/\s+/g, ' ').startsWith(c.slice(0, -1))))
      add(
        'orange-text',
        `${label} is orange: signal orange is only a small dot or rule, never text (use the ink or Cobalt)`,
      );
    if (s.truncated) add('truncated', `${label} is shortened with "…": shorten the words or give it more room`);
    if (s.cut)
      add('cut-off', `${label} is cut off by its container: it doesn't fit (shorten the words or grow the box)`);
    if (s.box) {
      const b = s.box;
      if (s.x < b.x - 1 || s.y < b.y - 1 || s.x + s.w > b.x + b.w + 1 || s.y + s.h > b.y + b.h + 1)
        add('box-spill', `${label} spills out of its box: the box must grow with the text`);
      else if (s.x - b.x < GUIDELINE.sidePad - 0.5 || b.x + b.w - (s.x + s.w) < GUIDELINE.sidePad - 0.5)
        add('box-padding', `${label} touches its box's border: keep 20 px padding on every side`);
    }
    // Position rules hold for the resting layout; a camera move may carry text past them.
    if (s.zoomed) continue;
    if (!opts.captionZone && s.y + s.h > GUIDELINE.captionTop + 1)
      add('caption-zone', `${label} reaches into the caption zone (the bottom 15%, below y ${GUIDELINE.captionTop})`);
    if (opts.scene) {
      if (s.x < GUIDELINE.margin - 1 || s.x + s.w > 1920 - GUIDELINE.margin + 1)
        add('margins', `${label} is outside the 7% side margins (${GUIDELINE.margin} px)`);
      if (s.y < GUIDELINE.top - 1) add('top-margin', `${label} is closer than 5% to the top`);
    } else if (s.x < -1 || s.y < -1 || s.x + s.w > 1921 || s.y + s.h > 1081) {
      add('frame-edge', `${label} is cut off by the frame edge`);
    }
  }
  // Text over text: two runs drawn on top of each other.
  for (let i = 0; i < samples.length; i++)
    for (let j = i + 1; j < samples.length; j++) {
      const a = samples[i]!;
      const b = samples[j]!;
      const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (w <= 0 || h <= 0) continue;
      if (w * h > GUIDELINE.overlap * Math.min(a.w * a.h, b.w * b.h))
        out.push({
          rule: 'overlap',
          message: `"${clip(a.text)}" overlaps "${clip(b.text)}": move one of them or give them more room`,
          sample: a,
          other: b,
        });
    }
  return out;
}

/** Problems in one frame's text, one message per rule and text. */
export function guidelineIssues(samples: readonly TextSample[], opts: GuidelineOptions = {}): string[] {
  return [...new Set(textFindings(samples, opts).map((f) => f.message))];
}

/**
 * In the browser: the visible text under `root`, measured on the stage `surface`. Text still
 * fading or growing in (under 90% opacity) is skipped, so an entrance isn't read as small text.
 */
export function collectText(root: Element, surface: Element): TextSample[] {
  const stage = surface.getBoundingClientRect();
  const k = stage.width / 1920 || 1;
  const out: TextSample[] = [];
  /** Hidden by an ancestor that clips (a scrolled list, a masked reveal). */
  const clipped = (el: Element, r: DOMRect) => {
    for (let e = el.parentElement; e && e !== surface; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.overflow === 'visible' && cs.clipPath === 'none') continue;
      const c = e.getBoundingClientRect();
      if (r.bottom <= c.top + 1 || r.top >= c.bottom - 1 || r.right <= c.left + 1 || r.left >= c.right - 1)
        return true;
    }
    return r.bottom <= stage.top || r.top >= stage.bottom || r.right <= stage.left || r.left >= stage.right;
  };
  const opacity = (el: Element) => {
    let o = 1;
    for (let e: Element | null = el; e && e !== surface; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none') return 0;
      o *= Number(cs.opacity);
    }
    return o;
  };
  /** The tight box around an element's own text (not its padding or the rest of a block). */
  const textRect = (el: Element): DOMRect | null => {
    let l = Infinity,
      t = Infinity,
      r = -Infinity,
      b = -Infinity;
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !(n.textContent ?? '').trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const q of range.getClientRects()) {
        if (q.width <= 0 || q.height <= 0) continue;
        l = Math.min(l, q.left);
        t = Math.min(t, q.top);
        r = Math.max(r, q.right);
        b = Math.max(b, q.bottom);
      }
    }
    return l < r && t < b ? new DOMRect(l, t, r - l, b - t) : null;
  };
  /** Partly hidden by an ancestor that clips: sideways, or by a box (not a one-line reveal mask). */
  const partlyClipped = (el: Element, r: DOMRect) => {
    for (let e = el.parentElement; e && e !== surface; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.overflow === 'visible' && cs.clipPath === 'none') continue;
      const c = e.getBoundingClientRect();
      if (r.left < c.left - 2 * k || r.right > c.right + 2 * k) return true;
      if (c.height > r.height * 1.6 && (r.top < c.top - 2 * k || r.bottom > c.bottom + 2 * k)) return true;
    }
    return false;
  };
  const visible = (c: string) => {
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return c !== 'transparent' && c !== '';
    const parts = m[1]!.split(/[ ,/]+/).filter(Boolean);
    return parts.length < 4 || Number(parts[3]) > 0.05;
  };
  /** The nearest element (itself first) with a fill or a border, short of the whole frame. */
  const boxOf = (el: Element) => {
    for (let e: Element | null = el; e && e !== surface; e = e.parentElement) {
      if (e instanceof SVGElement) continue;
      const cs = getComputedStyle(e);
      const bw = (side: 'Top' | 'Right' | 'Bottom' | 'Left') =>
        cs[`border${side}Style`] !== 'none' && visible(cs[`border${side}Color`])
          ? parseFloat(cs[`border${side}Width`]) || 0
          : 0;
      const edge = [bw('Top'), bw('Right'), bw('Bottom'), bw('Left')] as const;
      if (!visible(cs.backgroundColor) && cs.backgroundImage === 'none' && !edge.some((w) => w > 0)) continue;
      const q = e.getBoundingClientRect();
      if (q.width >= stage.width * 0.8 && q.height >= stage.height * 0.8) return undefined;
      const sx = (e as HTMLElement).offsetWidth > 0 ? q.width / (e as HTMLElement).offsetWidth : 1;
      return {
        x: (q.left - stage.left + edge[3] * sx) / k,
        y: (q.top - stage.top + edge[0] * sx) / k,
        w: (q.width - (edge[1] + edge[3]) * sx) / k,
        h: (q.height - (edge[0] + edge[2]) * sx) / k,
      };
    }
    return undefined;
  };
  const walk = (el: Element) => {
    const own = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent ?? '')
      .join('')
      .trim();
    if (own && opacity(el) >= 0.9) {
      const r = textRect(el) ?? el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const html = el as HTMLElement;
      const outer = el.getBoundingClientRect();
      const scale = html.offsetWidth > 0 ? outer.width / html.offsetWidth : 1;
      if (r.width > 0 && r.height > 0 && !clipped(el, r)) {
        const box = boxOf(el);
        out.push({
          text: own,
          size: (parseFloat(cs.fontSize) * scale) / k,
          color: cs.color,
          x: (r.left - stage.left) / k,
          y: (r.top - stage.top) / k,
          w: r.width / k,
          h: r.height / k,
          ...(scale > 1.02 ? { zoomed: true } : {}),
          ...(box ? { box } : {}),
          ...(partlyClipped(el, r) ? { cut: true } : {}),
          ...(cs.textOverflow === 'ellipsis' && html.scrollWidth > html.clientWidth + 1
            ? { truncated: true }
            : {}),
          font: cs.fontFamily.split(',')[0]!.replace(/["']/g, '').trim(),
          weight: Number(cs.fontWeight) || 400,
          ...(onSubpixel(el, surface) ? { subpixel: true } : {}),
        });
      }
    }
    for (const c of el.children) walk(c);
  };
  walk(root);
  return out;
}

/** Whether a transform without scaling puts `el` on a fractional pixel (in the browser). */
function onSubpixel(el: Element, surface: Element): boolean {
  const frac = (v: number) => Math.abs(v - Math.round(v)) > 0.02;
  for (let e: Element | null = el; e && e !== surface; e = e.parentElement) {
    const tr = getComputedStyle(e).transform;
    if (!tr || tr === 'none') continue;
    const m = new DOMMatrixReadOnly(tr);
    const scales = Math.abs(m.a - 1) > 0.001 || Math.abs(m.d - 1) > 0.001 || m.b !== 0 || m.c !== 0;
    if (!scales && (frac(m.e) || frac(m.f))) return true;
  }
  return false;
}

/** A filled or stroked element, measured on the 1920 × 1080 stage. */
export interface ShapeSample {
  kind: 'fill' | 'stroke';
  /** Computed CSS colour. */
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Fills with a gradient or an image, rather than one flat colour. */
  gradient?: boolean;
}

/**
 * In the browser: the visible fills and strokes under `root` (HTML backgrounds and borders, SVG
 * fills and strokes), for the colour rules. Elements under 90% opacity are skipped, like text.
 */
export function collectShapes(root: Element, surface: Element): ShapeSample[] {
  const stage = surface.getBoundingClientRect();
  const k = stage.width / 1920 || 1;
  const out: ShapeSample[] = [];
  const shown = (c: string) => {
    if (!c || c === 'none' || c === 'transparent') return false;
    const m = /rgba?\(([^)]+)\)/.exec(c);
    if (!m) return !c.startsWith('url(');
    const parts = m[1]!.split(/[ ,/]+/).filter(Boolean);
    return parts.length < 4 || Number(parts[3]) > 0.05;
  };
  const opacity = (el: Element) => {
    let o = 1;
    for (let e: Element | null = el; e && e !== surface; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none') return 0;
      o *= Number(cs.opacity);
    }
    return o;
  };
  const walk = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && opacity(el) >= 0.9) {
      const cs = getComputedStyle(el);
      const at = { x: (r.left - stage.left) / k, y: (r.top - stage.top) / k, w: r.width / k, h: r.height / k };
      if (el instanceof SVGElement) {
        if (!(el instanceof SVGSVGElement) && !(el instanceof SVGGElement)) {
          if (shown(cs.fill) && !cs.fill.startsWith('url(')) out.push({ kind: 'fill', color: cs.fill, ...at });
          if (shown(cs.stroke) && parseFloat(cs.strokeWidth) > 0)
            out.push({ kind: 'stroke', color: cs.stroke, ...at });
        }
      } else {
        if (shown(cs.backgroundColor)) out.push({ kind: 'fill', color: cs.backgroundColor, ...at });
        if (cs.backgroundImage.includes('gradient'))
          out.push({ kind: 'fill', color: cs.backgroundImage.slice(0, 120), gradient: true, ...at });
        for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const)
          if (
            cs[`border${side}Style`] !== 'none' &&
            parseFloat(cs[`border${side}Width`]) > 0 &&
            shown(cs[`border${side}Color`])
          ) {
            out.push({ kind: 'stroke', color: cs[`border${side}Color`], ...at });
            break;
          }
      }
    }
    for (const c of el.children) walk(c);
  };
  walk(root);
  return out;
}

/**
 * In the browser: the background of a full-frame scene under `root` (the first element that
 * covers at least 90% of the stage), or null when nothing covers the frame.
 */
export function frameBackground(root: Element, surface: Element): { color: string; image: string } | null {
  const stage = surface.getBoundingClientRect();
  const find = (el: Element): { color: string; image: string } | null => {
    const r = el.getBoundingClientRect();
    if (r.width >= stage.width * 0.9 && r.height >= stage.height * 0.9) {
      const cs = getComputedStyle(el);
      if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backgroundImage !== 'none')
        return { color: cs.backgroundColor, image: cs.backgroundImage === 'none' ? '' : cs.backgroundImage.slice(0, 160) };
    }
    for (const c of el.children) {
      const f = find(c);
      if (f) return f;
    }
    return null;
  };
  return find(root);
}
