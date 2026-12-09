import type { CSSProperties, ReactNode } from 'react';
import {
  fitTitle,
  layout,
  MotionText,
  useGround,
  useOverlayTime,
  useSceneTiming,
  videoTheme,
  type TextMode,
} from '@studio/overlay-sdk';
import { stepTime } from '../shared';

/**
 * Shared pieces of the built-in explainers (the kit's ten scene patterns): the headline, the
 * steps the voice drives, and the frame. Explainers draw on the video's ground (the stage paints
 * it), at the 7% margins, above the caption zone.
 */

export const STAGE = { width: 1920, height: 1080 } as const;
/** Where content may go: inside the margins and above the caption zone. */
export const AREA = {
  left: layout.margin,
  right: STAGE.width - layout.margin,
  top: 120,
  bottom: STAGE.height - layout.captionZone,
} as const;

/** The scene's clock, colours, and step k's time out of n (its beat, or spread over the scene). */
export function useExplainer(n: number) {
  const { t, duration } = useOverlayTime();
  const timing = useSceneTiming();
  const { colors } = useGround();
  const step = (k: number) => stepTime(timing, k, n, duration);
  return { t, duration, colors, step };
}

/** The shortest sentence that states the idea, at the top left (line push + blur). */
export function Headline({
  text,
  t,
  at = 0.2,
  outAt,
  mode = 'blur',
  size = 88,
  style,
}: {
  text: string;
  t: number;
  at?: number;
  outAt?: number;
  mode?: TextMode;
  size?: number;
  style?: CSSProperties;
}) {
  if (!text) return null;
  const fit = fitTitle(text, { ladder: [{ size, maxLines: 2 }] });
  return (
    <div style={{ position: 'absolute', left: AREA.left, top: AREA.top, width: layout.measure, ...style }}>
      <MotionText
        t={t}
        lines={fit.lines}
        mode={mode}
        at={at}
        {...(outAt !== undefined ? { outAt } : {})}
        style={{
          fontSize: fit.size,
          fontWeight: 600,
          letterSpacing: videoTheme.tracking.title,
          lineHeight: 1.1,
        }}
      />
    </div>
  );
}

/** The scene's root: full frame, the identity's type, ink on the ground. */
export function Frame({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  const { colors } = useGround();
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        fontFamily: videoTheme.font.sans,
        color: colors.ink,
        overflow: 'hidden',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Boxes of width w, n of them, spread evenly across [left, right]. */
export function spread(n: number, w: number, left: number = AREA.left, right: number = AREA.right): number[] {
  if (n <= 1) return [(left + right - w) / 2];
  const gap = (right - left - n * w) / (n - 1);
  return Array.from({ length: n }, (_, i) => left + i * (w + gap));
}

/** Rows of height h, n of them, centred on cy with `gap` between. */
export function stack(n: number, h: number, cy: number, gap: number): number[] {
  const total = n * h + (n - 1) * gap;
  return Array.from({ length: n }, (_, i) => cy - total / 2 + i * (h + gap));
}

/**
 * Characters typed by `t` at the kit's 2 frames per character, from `at`; faster when needed so
 * the line is whole by `end` (the full picture shows before the scene ends).
 */
export function typed(text: string, t: number, at: number, end = Infinity): string {
  const rate = Math.max(15, text.length / Math.max(0.3, end - at));
  return text.slice(0, Math.max(0, Math.min(text.length, Math.floor((t - at) * rate))));
}

/**
 * Words streamed by `t` (word by word, about 6 a second) from `at`; faster when needed so the
 * reply is whole by `end`.
 */
export function streamed(text: string, t: number, at: number, end = Infinity): string {
  const words = text.split(/(\s+)/);
  const count = words.filter((w) => /\S/.test(w)).length;
  const rate = Math.max(6, count / Math.max(0.3, end - at));
  const n = Math.max(0, Math.floor((t - at) * rate) + 1);
  let shown = 0;
  let out = '';
  for (const w of words) {
    if (/\S/.test(w)) {
      if (shown >= n) break;
      shown++;
    }
    out += w;
  }
  return t < at ? '' : out;
}
