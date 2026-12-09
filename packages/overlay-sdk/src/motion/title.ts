import { layout, TITLE_LADDER } from './layout';

/** Width in px of `text` set at `size` px. */
export type MeasureText = (text: string, size: number) => number;

export interface Rung {
  size: number;
  maxLines: number;
}

export interface FittedTitle {
  size: number;
  lines: string[];
  /** False when even the smallest rung doesn't fit: shorten the words. */
  fits: boolean;
}

export interface FitOptions {
  ladder?: readonly Rung[];
  /** The longest a line may be, in px (62% of the frame by default). */
  measure?: number;
  measureText?: MeasureText;
}

/** Short words a line shouldn't end on, so breaks fall at a natural phrase. */
const WEAK_END = new Set([
  'a',
  'an',
  'the',
  'to',
  'of',
  'and',
  'or',
  'in',
  'on',
  'for',
  'with',
  'your',
  'our',
  'its',
  'at',
  'by',
  'from',
  'into',
  'is',
]);

/**
 * Sizes and breaks a title by the identity's rules: the largest rung of the ladder (142, 120,
 * 96 px) whose lines all fit the measure, never upscaled; lines balanced, breaking at a natural
 * phrase, never one word alone on the last line.
 */
export function fitTitle(text: string, opts: FitOptions = {}): FittedTitle {
  const ladder = opts.ladder ?? TITLE_LADDER;
  const measure = opts.measure ?? layout.measure;
  const measureText = opts.measureText ?? canvasMeasure(600, -0.02);
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return { size: ladder[0]?.size ?? 96, lines: [], fits: true };
  for (const rung of ladder) {
    const lines = breakLines(words, rung, measure, measureText, true);
    if (lines) return { size: rung.size, lines, fits: true };
  }
  const last = ladder[ladder.length - 1] ?? { size: 96, maxLines: 3 };
  const lines = breakLines(words, last, measure, measureText, false) ??
    breakLines(words, { size: last.size, maxLines: words.length }, Infinity, measureText, false) ?? [text];
  return { size: last.size, lines, fits: false };
}

/** The most balanced break into the fewest lines that fit, or null. */
function breakLines(
  words: string[],
  rung: Rung,
  measure: number,
  measureText: MeasureText,
  strict: boolean,
): string[] | null {
  const width = (from: number, to: number) => measureText(words.slice(from, to).join(' '), rung.size);
  for (let n = 1; n <= Math.min(rung.maxLines, words.length); n++) {
    let best: { lines: string[]; cost: number } | null = null;
    for (const cuts of splits(words.length, n)) {
      const bounds = [0, ...cuts, words.length];
      const widths: number[] = [];
      let ok = true;
      for (let i = 0; i < n; i++) {
        const w = width(bounds[i]!, bounds[i + 1]!);
        if (w > measure) {
          ok = false;
          break;
        }
        widths.push(w);
      }
      if (!ok) continue;
      const lastCount = words.length - bounds[n - 1]!;
      if (strict && n > 1 && lastCount < 2) continue;
      const max = Math.max(...widths);
      let cost = widths.reduce((s, w) => s + (max - w) ** 2, 0);
      for (let i = 1; i < n; i++)
        if (WEAK_END.has(words[bounds[i]! - 1]!.toLowerCase())) cost += (max * 0.25) ** 2;
      if (!best || cost < best.cost)
        best = { lines: widths.map((_, i) => words.slice(bounds[i], bounds[i + 1]).join(' ')), cost };
    }
    if (best) return best.lines;
  }
  return null;
}

/** Every way to cut `count` words into `n` non-empty lines (the cut positions). */
function* splits(count: number, n: number, from = 1): Generator<number[]> {
  if (n === 1) {
    yield [];
    return;
  }
  for (let c = from; c <= count - (n - 1); c++)
    for (const rest of splits(count, n - 1, c + 1)) yield [c, ...rest];
}

const cache = new Map<string, number>();
let ctx: CanvasRenderingContext2D | null | undefined;
let watching = false;

/**
 * Measures Sora with a canvas (browser only). Widths are cached once the font has loaded; a
 * measurement taken with the fallback font isn't kept.
 */
export function canvasMeasure(weight = 600, tracking = -0.02): MeasureText {
  return (text, size) => {
    const key = `${weight}|${tracking}|${size}|${text}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    if (ctx === undefined)
      ctx = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
    if (!ctx) return text.length * size * 0.56;
    const font = `${weight} ${size}px Sora`;
    ctx.font = font;
    const w = ctx.measureText(text).width + tracking * size * text.length;
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (fonts && !watching) {
      watching = true;
      fonts.addEventListener('loadingdone', () => cache.clear());
    }
    if (!fonts || fonts.check(font)) cache.set(key, w);
    return w;
  };
}
