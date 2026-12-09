import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { clamp, ease, progress, segment } from './ease';

/**
 * Text motion of the demo-video identity, picked by its job (ported from the kit's `anim`):
 * - `word`: word by word. Only the big moments (part title, section card, end card).
 * - `blur`: line with blur. Headlines and answers inside scenes; a line lands as one unit.
 * - `line`: plain line push. Small text such as tags and chips (never blur small text).
 * - `soft`: soft rise. The end card or long voice-over pauses at most; never over the product UI.
 *
 * Text enters by pushing up out of a hidden line and leaves the same way. Lines arrive 0.06 s
 * apart, words 0.05 s apart; nothing arrives all at once. No cursor, underline or decoration.
 */
export type TextMode = 'line' | 'blur' | 'word' | 'soft';

/** Seconds each mode takes to bring one line (or one word) in. */
export const TEXT_MOTION: Record<TextMode, number> = { line: 0.5, blur: 0.55, word: 0.6, soft: 0.7 };
/** Seconds to leave. */
export const TEXT_OUT = 0.38;
export const LINE_STAGGER = 0.06;
export const WORD_STAGGER = 0.05;
/** Lines leave this far apart. */
export const OUT_STAGGER = 0.04;

const settledStyle: CSSProperties = { transform: 'none', opacity: 1, filter: 'none' };

/**
 * The style of a whole line in `line` or `blur` mode. `pi` and `po` are raw progress (0..1) of
 * the move in and the move out. A settled line gets no transform or filter at all, so it renders
 * on whole pixels.
 */
export function lineStyle(mode: 'line' | 'blur', pi: number, po: number): CSSProperties {
  const k = ease.enter(progress(pi));
  const ko = ease.exit(progress(po));
  if (k === 1 && ko === 0) return settledStyle;
  const style: CSSProperties = {
    transform: `translateY(${(1 - k) * 105 - ko * 105}%)`,
    opacity: clamp(k * 1.5) * (1 - ease.move(ko)),
  };
  if (mode === 'blur') style.filter = `blur(${((1 - k) * 0.22 + ko * 0.22).toFixed(3)}em)`;
  return style;
}

/** The style of word `j` of a line in `word` or `soft` mode. */
export function wordStyle(mode: 'word' | 'soft', j: number, pi: number, po: number): CSSProperties {
  const d = TEXT_MOTION[mode];
  const k = ease.enter(progress(pi - (j * WORD_STAGGER) / d));
  const ko = ease.exit(progress(po - (j * 0.025) / TEXT_OUT));
  if (k === 1 && ko === 0) return settledStyle;
  if (mode === 'word')
    return {
      transform: `translateY(${(1 - k) * 70 - ko * 70}%)`,
      opacity: clamp(k * 1.6) * (1 - ko),
      filter: `blur(${((1 - k) * 0.14 + ko * 0.14).toFixed(3)}em)`,
    };
  return {
    transform: `translateY(${((1 - k) * 0.32 - ko * 0.22).toFixed(3)}em)`,
    opacity: k * (1 - ko),
    filter: `blur(${((1 - k) * 0.32 + ko * 0.3).toFixed(3)}em)`,
  };
}

/**
 * The mask a line pushes through. A hard clip cut blurred glyphs into rectangles as they left
 * (and its sides clipped the blur), so the mask is feathered: the line fades through the last
 * `MASK_FEATHER` em above and below the line box, and the sides leave room for the blur. The
 * padding is taken back with negative margins, so layout is unchanged and a settled line is
 * fully opaque (descenders included).
 */
const MASK_FEATHER = 0.3;
const MASK_SIDE = 0.7;
const MASK_DESCENT = 0.14;
const LINE_MASK: CSSProperties = (() => {
  const top = MASK_FEATHER;
  const bottom = MASK_DESCENT + MASK_FEATHER;
  const image = `linear-gradient(to bottom, transparent 0, black ${top}em, black calc(100% - ${MASK_FEATHER}em), transparent 100%)`;
  return {
    display: 'block',
    overflow: 'hidden',
    padding: `${top}em ${MASK_SIDE}em ${bottom}em`,
    margin: `-${top}em -${MASK_SIDE}em -${bottom}em`,
    maskImage: image,
    WebkitMaskImage: image,
  };
})();

const words = (line: string) => line.split(/\s+/).filter(Boolean);

/**
 * When each line starts and leaves (the kit's `lines`): line modes stagger lines by 0.06 s;
 * word modes start the next line after the previous line's words.
 */
export function lineTimes(lines: readonly string[], mode: TextMode, at: number, outAt: number) {
  let offset = 0;
  return lines.map((line, i) => {
    const times = { at: at + offset, outAt: outAt + i * OUT_STAGGER };
    offset +=
      mode === 'word' || mode === 'soft' ? Math.max(1, words(line).length) * WORD_STAGGER : LINE_STAGGER;
    return times;
  });
}

/** When the last part of the text has landed (for timing what comes next). */
export function textSettledAt(lines: readonly string[], mode: TextMode, at: number): number {
  const times = lineTimes(lines, mode, at, Infinity);
  const last = times[times.length - 1];
  if (!last) return at;
  const lastWords = mode === 'word' || mode === 'soft' ? words(lines[lines.length - 1] ?? '').length : 1;
  return last.at + TEXT_MOTION[mode] + (lastWords - 1) * WORD_STAGGER;
}

/** A soft rise for a non-text element (the kit's `rise`): 14 px up, 0.55 s in, 0.35 s out. */
export function riseStyle(t: number, at: number, outAt = Infinity): CSSProperties {
  const k = segment(t, at, 0.55, ease.standard);
  const o = segment(t, outAt, 0.35, ease.exit);
  if (k === 1 && o === 0) return settledStyle;
  return { opacity: k * (1 - o), transform: `translateY(${(1 - k) * 14}px)` };
}

export interface MotionTextProps {
  /** Seconds, from the overlay or scene clock. */
  t: number;
  /** The lines, already broken (see `fitTitle`). */
  lines: readonly string[];
  mode: TextMode;
  /** When the first line starts to arrive. */
  at: number;
  /** When the text starts to leave; omit to stay. */
  outAt?: number;
  /** Space between lines in px; the default is the line height alone. */
  gap?: number;
  style?: CSSProperties;
  /** Words to set in 600 (stressed words), matched case-insensitively. */
  strong?: readonly string[];
}

/**
 * Lines of text that push up out of hidden lines and leave the same way. Each line sits in a
 * feathered mask (`LINE_MASK`) except in `soft` mode, which rises in the open.
 */
export function MotionText({ t, lines, mode, at, outAt = Infinity, gap, style, strong }: MotionTextProps) {
  const times = lineTimes(lines, mode, at, outAt);
  const isStrong = (w: string) =>
    strong?.some((s) => s.toLowerCase() === w.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase());
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap, ...style }}>
      {lines.map((line, i) => {
        const { at: a, outAt: o } = times[i] ?? { at, outAt };
        const pi = (t - a) / TEXT_MOTION[mode];
        const po = (t - o) / TEXT_OUT;
        const mask: CSSProperties = mode === 'soft' ? { display: 'block' } : LINE_MASK;
        let inner: ReactNode;
        if (mode === 'line' || mode === 'blur') {
          inner = (
            <span style={{ display: 'inline-block', ...lineStyle(mode, pi, po) }}>
              {strong
                ? words(line).map((w, j) => (
                    <Fragment key={j}>
                      {j > 0 && ' '}
                      {emph(w, isStrong(w))}
                    </Fragment>
                  ))
                : line}
            </span>
          );
        } else {
          inner = words(line).map((w, j) => (
            <span key={j}>
              {j > 0 && ' '}
              <span style={{ display: 'inline-block', ...wordStyle(mode, j, pi, po) }}>
                {emph(w, isStrong(w))}
              </span>
            </span>
          ));
        }
        return (
          <span key={i} style={mask}>
            {inner}
          </span>
        );
      })}
    </div>
  );
}

function emph(word: string, strong: boolean | undefined): ReactNode {
  return strong ? <b style={{ fontWeight: 600 }}>{word}</b> : word;
}
