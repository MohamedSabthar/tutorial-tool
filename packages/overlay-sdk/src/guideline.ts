import { layout } from './motion/layout';

/**
 * The guideline checks a frame can prove (the "Checklist before handing over" in the
 * demo-video identity skill): nothing under 24 px, no orange text, text clear of the caption
 * zone, and in explainers the 7% side margins and 5% top. The render page measures the text of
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
}

export const GUIDELINE = {
  minText: 24,
  margin: layout.margin,
  top: 54,
  captionTop: 1080 * 0.85,
  /** Signal orange and its bright variant: allowed only as a small dot or rule, never on text. */
  orange: ['rgb(255, 70, 0)', 'rgb(255, 46, 0)'],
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

/** Problems in one frame's text, one message per rule and text. */
export function guidelineIssues(samples: readonly TextSample[], opts: GuidelineOptions = {}): string[] {
  const out: string[] = [];
  for (const s of samples) {
    const label = `"${clip(s.text)}"`;
    if (s.size < GUIDELINE.minText - 0.5)
      out.push(`${label} is ${Math.round(s.size)} px: nothing under ${GUIDELINE.minText} px at 1080p`);
    if (GUIDELINE.orange.some((c) => s.color.replace(/\s+/g, ' ').startsWith(c.slice(0, -1))))
      out.push(
        `${label} is orange: signal orange is only a small dot or rule, never text (use the ink or Cobalt)`,
      );
    // Position rules hold for the resting layout; a camera move may carry text past them.
    if (s.zoomed) continue;
    if (!opts.captionZone && s.y + s.h > GUIDELINE.captionTop + 1)
      out.push(`${label} reaches into the caption zone (the bottom 15%, below y ${GUIDELINE.captionTop})`);
    if (opts.scene) {
      if (s.x < GUIDELINE.margin - 1 || s.x + s.w > 1920 - GUIDELINE.margin + 1)
        out.push(`${label} is outside the 7% side margins (${GUIDELINE.margin} px)`);
      if (s.y < GUIDELINE.top - 1) out.push(`${label} is closer than 5% to the top`);
    } else if (s.x < -1 || s.y < -1 || s.x + s.w > 1921 || s.y + s.h > 1081) {
      out.push(`${label} is cut off by the frame edge`);
    }
  }
  return [...new Set(out)];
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
  const walk = (el: Element) => {
    const own = [...el.childNodes]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent ?? '')
      .join('')
      .trim();
    if (own && opacity(el) >= 0.9) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const html = el as HTMLElement;
      const scale = html.offsetWidth > 0 ? r.width / html.offsetWidth : 1;
      if (r.width > 0 && r.height > 0 && !clipped(el, r))
        out.push({
          text: own,
          size: (parseFloat(cs.fontSize) * scale) / k,
          color: cs.color,
          x: (r.left - stage.left) / k,
          y: (r.top - stage.top) / k,
          w: r.width / k,
          h: r.height / k,
          ...(scale > 1.02 ? { zoomed: true } : {}),
        });
    }
    for (const c of el.children) walk(c);
  };
  walk(root);
  return out;
}
