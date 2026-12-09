import { z } from 'zod';
import {
  CHOREO_MARK_VIEWBOX,
  logoTicks,
  markPlates,
  ChoreoLogo,
  ChoreoWordmark,
  DotNumeral,
  ease,
  canvasMeasure,
  fitTitle,
  layout,
  MotionText,
  NUMERAL_TITLE,
  numeralWidth,
  px,
  segment,
  useGround,
  useOverlayTime,
  videoTheme,
  type OverlayMeta,
  type OverlayProps,
} from '@studio/overlay-sdk';

/**
 * Openers and closers of the demo-video identity (the kit's Intro, Part title, So far, Section
 * card, End card and Outro tiles), as built-in scenes with fixed lengths. Every frame is a pure
 * function of the scene's time; positions are the kit's, in px at 1920 × 1080 (1 cqw = 19.2 px).
 */

const FONT = videoTheme.font.sans;
const W = 1920;
const H = 1080;
/** Seconds before the end that a card's text starts to leave (the kit's `O`). */
const outAt = (duration: number, before: number) => Math.max(0, duration - before);

/** The small uppercase accent line above a title (series line, NEXT · PART, SO FAR). */
function Tag({
  text,
  t,
  at,
  outAt: o,
  size,
  color,
  measure,
}: {
  text: string;
  t: number;
  at: number;
  outAt: number;
  size: number;
  color: string;
  /** Wrap to this width (two balanced lines at most) instead of one line. */
  measure?: number;
}) {
  const upper = text.toUpperCase();
  const lines = measure
    ? fitTitle(upper, {
        ladder: [{ size, maxLines: 2 }],
        measure,
        measureText: canvasMeasure(600, 0.18),
      }).lines
    : [upper];
  return (
    <MotionText
      t={t}
      lines={lines}
      mode="line"
      at={at}
      outAt={o}
      style={{
        fontSize: size,
        fontWeight: 600,
        letterSpacing: videoTheme.tracking.tag,
        color,
        whiteSpace: 'nowrap',
      }}
    />
  );
}

// ---------------------------------------------------------------------------
// Part title
// ---------------------------------------------------------------------------

export const PartTitleProps = z.object({
  /** The series line above the title (one line; shorten it rather than wrap). */
  series: z.string().max(60).default(''),
  title: z.string().default('Part title'),
  /** The part number, drawn as the dot numeral; 0 shows none (a tutorial outside a series). */
  part: z.number().int().min(0).max(99).default(1),
});
type PartTitleProps = z.infer<typeof PartTitleProps>;

export const partTitleMeta: OverlayMeta = {
  name: 'Part title',
  kind: 'scene',
  description:
    'Opens every part: the series line pushes up, the title rises word by word, and the part number builds as a big dot-matrix numeral. Nothing else on screen; no "Part 4 of 10" line.',
  props: PartTitleProps,
  defaultDuration: 6.5,
};

/** Where the part title's numeral sits (the kit's `.bd.big`). */
const NUMERAL_BIG = { right: 134, top: 338, height: 403 };

export function PartTitle({ props }: OverlayProps<PartTitleProps>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  const O = outAt(duration, 0.8);
  const part = props.part ?? 0;
  const numW = part > 0 ? numeralWidth(part, NUMERAL_BIG.height) : 0;
  const measure = Math.min(layout.measure, W - 2 * layout.margin - (numW ? numW + layout.gap.numeral : 0));
  const title = fitTitle(props.title ?? '', { ladder: [NUMERAL_TITLE], measure });
  return (
    <div style={{ position: 'absolute', inset: 0, fontFamily: FONT, color: colors.ink }}>
      <div style={{ position: 'absolute', left: layout.margin, top: 330, width: measure }}>
        {props.series && (
          <div style={{ marginBottom: 31 }}>
            <Tag
              text={props.series}
              t={t}
              at={0.2}
              outAt={O}
              size={29}
              color={colors.accent}
              measure={measure}
            />
          </div>
        )}
        <MotionText
          t={t}
          lines={title.lines}
          mode="word"
          at={0.3}
          outAt={O}
          style={{
            fontSize: title.size,
            fontWeight: 600,
            letterSpacing: videoTheme.tracking.title,
            lineHeight: 1.1,
          }}
        />
      </div>
      {part > 0 && (
        <DotNumeral
          n={part}
          t={t}
          at={0.5}
          outAt={O - 0.35}
          height={NUMERAL_BIG.height}
          color={colors.accent}
          style={{ position: 'absolute', right: NUMERAL_BIG.right, top: NUMERAL_BIG.top }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section card
// ---------------------------------------------------------------------------

export const SectionCardProps = z.object({
  /** A few words, centred. */
  text: z.string().default('Where tools live'),
});
type SectionCardProps = z.infer<typeof SectionCardProps>;

export const sectionCardMeta: OverlayMeta = {
  name: 'Section card',
  kind: 'scene',
  description:
    'A plain beat between steps: a few words, centred, word by word, nothing else moving. No step number, no logo, no tagline.',
  props: SectionCardProps,
  defaultDuration: 4.5,
};

export function SectionCard({ props }: OverlayProps<SectionCardProps>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  const fit = fitTitle(props.text ?? '', { ladder: [{ size: 123, maxLines: 2 }] });
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        fontFamily: FONT,
        color: colors.ink,
      }}
    >
      <MotionText
        t={t}
        lines={fit.lines}
        mode="word"
        at={0.2}
        outAt={outAt(duration, 0.6)}
        style={{
          fontSize: fit.size,
          fontWeight: 600,
          letterSpacing: videoTheme.tracking.section,
          lineHeight: 1.1,
          alignItems: 'center',
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// End card
// ---------------------------------------------------------------------------

export const EndCardProps = z.object({
  /** The next part's title. */
  title: z.string().default('Next part'),
  /** The next part's number, drawn as the dot numeral. */
  part: z.number().int().min(1).max(99).default(2),
  /** The link, in a pill so it reads as something to type; empty shows none. */
  link: z.string().max(120).default(''),
});
type EndCardProps = z.infer<typeof EndCardProps>;

export const endCardMeta: OverlayMeta = {
  name: 'End card',
  kind: 'scene',
  description:
    "Last frame of every part except the last in the series: NEXT · PART above the next part's title, its number as the big dot-matrix numeral, the link in a pill, the logo bottom left.",
  props: EndCardProps,
  defaultDuration: 6,
};

/** Where the end card's numeral sits (the kit's `.bd.mid`). */
const NUMERAL_MID = { right: 134, top: 300, height: 422 };

export function EndCard({ props }: OverlayProps<EndCardProps>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  const O = outAt(duration, 0.7);
  const part = props.part ?? 2;
  const numW = numeralWidth(part, NUMERAL_MID.height);
  const measure = Math.min(layout.measure, W - 2 * layout.margin - numW - layout.gap.numeral);
  const title = fitTitle(props.title ?? '', { ladder: [{ size: 96, maxLines: 2 }], measure });
  const logoIn = segment(t, 1.2, 0.5) * (1 - segment(t, O, 0.3, ease.exit));
  const pill = segment(t, 0.9, 0.45) * (1 - segment(t, O, 0.3, ease.exit));
  return (
    <div style={{ position: 'absolute', inset: 0, fontFamily: FONT, color: colors.ink }}>
      <div style={{ position: 'absolute', left: layout.margin, top: 288, width: measure }}>
        <div style={{ marginBottom: 31 }}>
          <Tag text="Next · Part" t={t} at={0.25} outAt={O} size={29} color={colors.accent} />
        </div>
        <MotionText
          t={t}
          lines={title.lines}
          mode="word"
          at={0.32}
          outAt={O + 0.04}
          style={{
            fontSize: title.size,
            fontWeight: 600,
            letterSpacing: videoTheme.tracking.title,
            lineHeight: 1.1,
          }}
        />
        {props.link && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 15,
              marginTop: 77,
              padding: '19px 35px',
              borderRadius: 999,
              background: colors.card,
              border: `2px solid ${colors.line}`,
              fontWeight: 500,
              fontSize: 33,
              whiteSpace: 'nowrap',
              opacity: pill,
              transform: `translateY(${px((1 - segment(t, 0.9, 0.45)) * 23)}px)`,
            }}
          >
            <svg
              width={33}
              height={33}
              viewBox="0 0 24 24"
              fill="none"
              stroke={colors.accent}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 3h6v6" />
              <path d="M10 14 21 3" />
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            </svg>
            {props.link}
          </div>
        )}
      </div>
      <DotNumeral
        n={part}
        t={t}
        at={0.5}
        outAt={O - 0.3}
        height={NUMERAL_MID.height}
        color={colors.accent}
        style={{ position: 'absolute', right: NUMERAL_MID.right, top: NUMERAL_MID.top }}
      />
      <ChoreoLogo
        height={50}
        color={colors.ink}
        style={{ position: 'absolute', left: layout.margin, bottom: 96, opacity: logoIn }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// So far
// ---------------------------------------------------------------------------

export const SoFarProps = z.object({
  /** Finished parts' names, in order. */
  done: z.array(z.string()).default([]),
  /** The current part's name. */
  current: z.string().default('This part'),
  /** One short line under the current part's name (optional). */
  line: z.string().default(''),
  /** The current part's number (shown as "PART n"); defaults to the finished parts + 1. */
  part: z.number().int().min(0).max(99).default(0),
});
type SoFarProps = z.infer<typeof SoFarProps>;

export const soFarMeta: OverlayMeta = {
  name: 'So far',
  kind: 'scene',
  description:
    'Recap at the start of a part: a rail with one node per part, names only. Finished parts tick and step back, the current one moves forward and turns accent, with its PART number and one short line. Up to four rows; longer series scroll up from part 1 and fade the rows above.',
  props: SoFarProps,
  defaultDuration: 8,
};

/** So far's measures (the kit's `.sf2`): rows, nodes, the rail. */
const SF = {
  left: 173,
  top: 142,
  tag: 38,
  railTop: 50,
  indent: 108,
  name: 65,
  rowGap: 42,
  node: 54,
  nodeTop: 11,
  nodeBorder: 3.5,
  check: 31,
  /** Row pitch (name line + gap). */
  pitch: 118,
  /** The current row's PART label and short line. */
  label: 24,
  sub: 29,
  /** Space the current row opens above and below itself as it lights up. */
  openTop: 58,
  openBottom: 50,
};

/** So far's timing: rows arrive 4 frames apart; the current part lights up after them. */
export function soFarTimes(rows: number) {
  const long = rows > 4;
  const lights = long ? 3.6 : 2.7;
  return {
    long,
    /** When row i arrives. */
    rowAt: (i: number) => (long ? 0.25 + Math.min(i, 4) * 0.09 : 0.4 + i * 0.13),
    /** When finished row i ticks (short lists). */
    tickAt: (i: number) => 2.2 + i * 0.08,
    /** The scroll from part 1 to the last rows (long lists). */
    scroll: { at: 1.1, dur: 2.2 },
    lights,
    labelAt: lights + 0.15,
  };
}

export function SoFar({ props }: OverlayProps<SoFarProps>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  const done = props.done ?? [];
  const names = [...done, props.current ?? ''];
  const n = names.length;
  const tm = soFarTimes(n);
  const O = outAt(duration, 0.8);
  const a = 1 - segment(t, O, 0.35, ease.exit);
  const c = segment(t, tm.lights, 0.6, ease.move);
  const c2 = segment(t, tm.labelAt, 0.5);
  const part = (props.part ?? 0) || n;
  // Long lists: a 4-row window that scrolls from part 1 so the last row is in view.
  const M = Math.max(0, n - 4);
  const s = tm.long ? segment(t, tm.scroll.at, tm.scroll.dur, ease.move) : 0;
  const f = Math.min(1, s * M);
  const A = (x: number) => (1 - f + f * x).toFixed(3);
  const mask = tm.long
    ? `linear-gradient(rgba(0,0,0,${A(0.14)}) 0%, rgba(0,0,0,${A(0.3)}) 14%, rgba(0,0,0,${A(0.6)}) 38%, #000 58%)`
    : undefined;
  const rail = tm.long
    ? (() => {
        const rv = (segment(t, 0.25, 0.7, ease.standard) * 4) / n;
        return rv + (1 - rv) * segment(t, 1, 0.4, ease.move);
      })()
    : segment(t, 0.35, 1.1, ease.move);
  return (
    <div
      style={{
        position: 'absolute',
        left: SF.left,
        right: SF.left,
        top: SF.top,
        fontFamily: FONT,
        color: colors.ink,
        opacity: a,
      }}
    >
      <Tag text="So far" t={t} at={0.1} outAt={O} size={SF.tag} color={colors.accent} />
      <div
        style={{
          position: 'relative',
          marginTop: SF.railTop,
          overflow: tm.long ? 'hidden' : 'visible',
          height: tm.long ? 4 * SF.pitch + 108 * c : undefined,
          maskImage: mask,
          WebkitMaskImage: mask,
        }}
      >
        <div
          style={{
            position: 'relative',
            transform: tm.long ? `translateY(${px(-M * SF.pitch * s)}px)` : undefined,
          }}
        >
          <i
            style={{
              position: 'absolute',
              left: 25,
              top: 37,
              bottom: 80 + SF.openBottom * c,
              width: 3,
              background: colors.line,
              transformOrigin: '50% 0',
              transform: `scaleY(${rail})`,
            }}
          />
          {names.map((name, i) => {
            const now = i === n - 1;
            const k = segment(t, tm.rowAt(i), tm.long ? 0.4 : 0.55, ease.standard);
            const ticked = now ? 0 : tm.long ? 1 : segment(t, tm.tickAt(i), 0.4, ease.move);
            const check = now ? 0 : tm.long ? 1 : segment(t, tm.tickAt(i) + 0.15, 0.35, ease.move);
            const dim = !now && (tm.long || ticked > 0.5);
            return (
              <div
                key={i}
                style={{
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  padding: `0 0 ${SF.rowGap + (now ? SF.openBottom * c : 0)}px ${SF.indent}px`,
                  marginTop: now ? SF.openTop * c : 0,
                  opacity: k,
                  transform: `translateY(${px((1 - k) * 23)}px)`,
                }}
              >
                <i
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: SF.nodeTop,
                    width: SF.node,
                    height: SF.node,
                    boxSizing: 'border-box',
                    borderRadius: '50%',
                    display: 'grid',
                    placeItems: 'center',
                    background: now ? colors.ground : ticked > 0.5 ? colors.ink : colors.ground,
                    border: `${SF.nodeBorder}px solid ${now ? (c > 0.3 ? colors.accent : colors.line) : ticked > 0.5 ? colors.ink : colors.line}`,
                    boxShadow: now
                      ? `inset 0 0 0 ${10 * c}px ${colors.accent}, 0 0 0 ${10 * c * (1 - segment(t, tm.lights + 0.5, 0.8))}px ${colors.soft}`
                      : undefined,
                  }}
                >
                  {!now && (
                    <svg
                      width={SF.check}
                      height={SF.check}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke={colors.ground}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path
                        d="M20 6 9 17l-5-5"
                        pathLength={1}
                        strokeDasharray={check > 0.995 ? undefined : `${check} 1`}
                      />
                    </svg>
                  )}
                </i>
                {now && (
                  <small
                    style={{
                      display: 'block',
                      fontSize: SF.label,
                      lineHeight: 1.2,
                      fontWeight: 600,
                      letterSpacing: '0.16em',
                      color: colors.accent,
                      // Clear of the name below, as in the kit (inline, the margin was ignored).
                      marginBottom: 14,
                      opacity: c2,
                      transform: `translateY(${px((1 - c2) * 15)}px)`,
                    }}
                  >
                    PART {part}
                  </small>
                )}
                <b
                  style={{
                    fontSize: SF.name,
                    lineHeight: 1.15,
                    fontWeight: 600,
                    letterSpacing: '-0.015em',
                    whiteSpace: 'nowrap',
                    transformOrigin: '0 70%',
                    transform: now && c > 0 ? `scale(${1 + 0.25 * c})` : undefined,
                    color: now ? (c > 0.5 ? colors.accent : colors.ink) : dim ? colors.muted : colors.ink,
                  }}
                >
                  {name}
                </b>
                {now && props.line && (
                  <em
                    style={{
                      fontStyle: 'normal',
                      fontSize: SF.sub,
                      color: colors.muted,
                      whiteSpace: 'nowrap',
                      marginTop: 6,
                      opacity: c2,
                      transform: `translateY(${px((1 - c2) * 15)}px)`,
                    }}
                  >
                    {props.line}
                  </em>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Intro and outro: the logo sequence
// ---------------------------------------------------------------------------

/**
 * The logo sequence, drawn: the mark fades in and ticks round three times as marketing's logo
 * animation does (each plate slides one place clockwise round its ring, through the gap on the
 * right), then the wordmark wipes in beside it. Marketing's rendered sequence isn't in the repo;
 * this keeps its motion, length and ending so it can be swapped in later.
 */
function LogoSequence({ t, duration, outro }: { t: number; duration: number; outro: boolean }) {
  const { colors } = useGround();
  const markH = 190;
  const markW = (markH * 172) / 182;
  // The outro fades up over the last shot first; both end on the logo fading into the ground.
  const start = outro ? 0.5 : 0;
  const fadeIn = outro ? segment(t, 0, 0.5, ease.move) : 1;
  const fadeOut = 1 - segment(t, duration - 0.8, 0.8, ease.move);
  const appear = segment(t, start, 0.35);
  const steps = logoTicks(t, start + 0.3, 3);
  const word = segment(t, start + 1.6, 0.6);
  // Before the wordmark lands, the mark sits centred; it slides left to make room.
  // The whole lockup: mark, gap and wordmark (the deck's proportions).
  const lockW = markW + (markH * 91) / 182 + ((markH * 137) / 182) * (590 / 80);
  const slide = segment(t, start + 1.5, 0.7, ease.move);
  const markX = W / 2 - markW / 2 - (lockW / 2 - markW / 2) * slide;
  return (
    <div style={{ position: 'absolute', inset: 0, background: colors.ground, opacity: fadeIn * fadeOut }}>
      <svg
        viewBox={CHOREO_MARK_VIEWBOX}
        width={markW}
        height={markH}
        style={{
          position: 'absolute',
          left: markX,
          top: H / 2 - markH / 2,
          overflow: 'visible',
          opacity: appear,
        }}
        aria-hidden="true"
      >
        {markPlates(steps).map((p, i) => (
          <ellipse key={i} cx={p.cx} cy={p.cy} rx={p.rx} ry={p.ry} fill={colors.ink} opacity={p.opacity} />
        ))}
      </svg>
      <ChoreoWordmark
        height={(markH * 137) / 182}
        color={colors.ink}
        style={{
          position: 'absolute',
          left: markX + markW + (markH * 91) / 182,
          top: H / 2 - markH / 2 + (markH * 22) / 182,
          clipPath: `inset(0 ${(1 - word) * 100}% 0 0)`,
          opacity: word,
        }}
      />
    </div>
  );
}

const LogoProps = z.object({});
type LogoProps = z.infer<typeof LogoProps>;

export const introMeta: OverlayMeta = {
  name: 'Intro',
  kind: 'scene',
  description:
    'The Choreo Labs logo sequence, once at the very start of each video: the mark ticks round, the wordmark lands, and the logo fades out. Never add text to it.',
  props: LogoProps,
  defaultDuration: 4.2,
};

export function Intro(_: OverlayProps<LogoProps>) {
  const { t, duration } = useOverlayTime();
  return <LogoSequence t={t} duration={duration} outro={false} />;
}

export const outroMeta: OverlayMeta = {
  name: 'Outro',
  kind: 'scene',
  description:
    'The same logo sequence as the intro, only at the end of the last part of a series (every other part ends on the end card). Nothing comes after it; never add text to it.',
  props: LogoProps,
  defaultDuration: 4.4,
};

export function Outro(_: OverlayProps<LogoProps>) {
  const { t, duration } = useOverlayTime();
  return <LogoSequence t={t} duration={duration} outro />;
}
