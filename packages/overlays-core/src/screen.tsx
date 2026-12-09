import { z } from 'zod';
import { captionAt, captionEmphasis, captionLineAt } from '@studio/core';
import {
  badgeAt,
  CAPTION,
  ease,
  fitTitle,
  layout,
  LINE_STAGGER,
  MotionText,
  segment,
  dipAt,
  DomLayer,
  POINTER,
  px,
  RECORDING_CARD,
  skipAt,
  SPEED_BADGE,
  useCaptions,
  useGround,
  useOverlayTime,
  videoTheme,
  type OverlayMeta,
  type OverlayProps,
} from '@studio/overlay-sdk';

/** Screen-space overlays: they ignore the camera (titles, keys, captions, free labels). */

// ---------------------------------------------------------------------------
// TitleCard
// ---------------------------------------------------------------------------

const TitleCardProps = z.object({
  title: z.string().default('Title'),
  subtitle: z.string().default(''),
  /** A small accent line above the title (e.g. "Part 2 of 5"). */
  eyebrow: z.string().default(''),
  placement: z.enum(['lower-third', 'center']).default('lower-third'),
});
type TitleCardProps = z.infer<typeof TitleCardProps>;

export const titleCardMeta: OverlayMeta = {
  name: 'TitleCard',
  description:
    'A title over the video as a plain beat (the section card look): the ground covers the frame and a few words rise word by word, centred. Only the title shows; eyebrow and subtitle are kept for older tutorials but not drawn. For openers use the Part title scene.',
  props: TitleCardProps,
  defaultDuration: 3,
};

export function TitleCard({ props }: OverlayProps<TitleCardProps>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  const veil = segment(t, 0, 0.3, ease.move) * (1 - segment(t, duration - 0.35, 0.35, ease.move));
  const fit = fitTitle(props.title ?? '', { ladder: [{ size: 123, maxLines: 2 }] });
  return (
    <DomLayer>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          background: colors.ground,
          opacity: veil,
          fontFamily: videoTheme.font.sans,
          color: colors.ink,
        }}
      >
        <MotionText
          t={t}
          lines={fit.lines}
          mode="word"
          at={0.2}
          outAt={Math.max(0.3, duration - 0.6)}
          style={{
            fontSize: fit.size,
            fontWeight: 600,
            letterSpacing: videoTheme.tracking.section,
            lineHeight: 1.1,
            alignItems: 'center',
          }}
        />
      </div>
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// Name card (new)
// ---------------------------------------------------------------------------

const NameCardProps = z.object({
  name: z.string().default('Alex Silva'),
  /** One line. */
  designation: z.string().default(''),
  company: z.string().default(''),
});
type NameCardProps = z.infer<typeof NameCardProps>;

export const nameCardMeta: OverlayMeta = {
  name: 'Name card',
  description:
    'A lower third naming a person: name, designation and company each on their own line, in that order, arriving one after another. The designation stays on one line. Take it off before anything crosses it.',
  props: NameCardProps,
  defaultDuration: 4,
};

export function NameCard({ props }: OverlayProps<NameCardProps>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  const out = Math.max(0.4, duration - 0.5);
  const box = segment(t, 0, 0.4) * (1 - segment(t, out + 0.15, 0.35, ease.exit));
  const rows = [
    { text: props.name ?? '', size: 40, weight: 600, color: colors.ink },
    { text: props.designation ?? '', size: 28, weight: 400, color: colors.muted },
    { text: props.company ?? '', size: 28, weight: 400, color: colors.muted },
  ].filter((r) => r.text);
  return (
    <DomLayer>
      <div
        style={{
          position: 'absolute',
          left: layout.margin,
          // Sits on top of the caption zone, never in it.
          top: 1080 - layout.captionZone - layout.gap.box,
          transform: 'translateY(-100%)',
          padding: layout.pad,
          borderRadius: 19,
          background: colors.card,
          boxShadow: `0 19px 50px ${colors.shadow}`,
          opacity: box,
          fontFamily: videoTheme.font.sans,
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        {rows.map((r, i) => (
          <MotionText
            key={i}
            t={t}
            lines={[r.text]}
            mode="line"
            at={0.15 + i * LINE_STAGGER}
            outAt={out + i * 0.04}
            style={{
              fontSize: r.size,
              fontWeight: r.weight,
              color: r.color,
              whiteSpace: 'nowrap',
              lineHeight: 1.2,
            }}
          />
        ))}
      </div>
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// TextLabel
// ---------------------------------------------------------------------------

/** Old tones: dark → ink, light → card, orange → accent (orange is never a fill). */
const TONES = { dark: 'ink', light: 'card', orange: 'accent' } as const;
const TextLabelProps = z.object({
  text: z.string().default('Label'),
  x: z.number().default(layout.margin),
  y: z.number().default(layout.safeY),
  tone: z.preprocess(
    (v) => (typeof v === 'string' && v in TONES ? TONES[v as keyof typeof TONES] : v),
    z.enum(['card', 'ink', 'accent']).default('card'),
  ),
});
type TextLabelProps = z.infer<typeof TextLabelProps>;

export const textLabelMeta: OverlayMeta = {
  name: 'TextLabel',
  description:
    'A short label (four words at most) at a fixed stage position: a card chip with ink text, an ink chip, or a Cobalt chip. Keep it inside the margins and out of the caption zone.',
  props: TextLabelProps,
  defaultDuration: 2,
};

/** Fades and rises in on the enter ease, fades out on the exit ease (both whole pixels). */
const chipIn = (t: number, duration: number) => {
  const pi = segment(t, 0, 0.4);
  const po = segment(t, Math.max(0.4, duration - 0.3), 0.3, ease.exit);
  return { opacity: pi * (1 - po), transform: `translateY(${px((1 - pi) * 10)}px)` };
};

export function TextLabel({ props }: OverlayProps<TextLabelProps>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  const tones = {
    card: { bg: colors.card, fg: colors.ink },
    ink: { bg: colors.ink, fg: colors.card },
    accent: { bg: colors.accent, fg: videoTheme.onAccent },
  };
  const tone = tones[props.tone ?? 'card'];
  return (
    <DomLayer>
      <span
        style={{
          position: 'absolute',
          left: props.x ?? layout.margin,
          top: props.y ?? layout.safeY,
          fontFamily: videoTheme.font.sans,
          fontSize: 28,
          fontWeight: 600,
          padding: `12px ${layout.pad}px`,
          borderRadius: 13,
          background: tone.bg,
          color: tone.fg,
          boxShadow: `0 19px 50px ${colors.shadow}`,
          whiteSpace: 'nowrap',
          ...chipIn(t, duration),
        }}
      >
        {props.text}
      </span>
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// Keystroke
// ---------------------------------------------------------------------------

const KeystrokeProps = z.object({
  keys: z.array(z.string()).default(['⌘', 'S']),
});
type KeystrokeProps = z.infer<typeof KeystrokeProps>;

export const keystrokeMeta: OverlayMeta = {
  name: 'Keystroke',
  description: 'Keyboard shortcut keys, centred just above the caption zone.',
  props: KeystrokeProps,
  defaultDuration: 1.5,
};

export function Keystroke({ props }: OverlayProps<KeystrokeProps>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  return (
    <DomLayer>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: layout.captionZone + layout.gap.box,
          display: 'flex',
          justifyContent: 'center',
          gap: layout.gap.row,
          ...chipIn(t, duration),
        }}
      >
        {(props.keys ?? []).map((k, i) => (
          <span
            key={i}
            style={{
              minWidth: 64,
              textAlign: 'center',
              fontFamily: videoTheme.font.sans,
              fontSize: 34,
              fontWeight: 600,
              color: colors.ink,
              background: colors.card,
              border: `2px solid ${colors.line}`,
              borderBottomWidth: 6,
              borderRadius: 13,
              padding: `10px ${layout.pad}px`,
              boxShadow: `0 19px 50px ${colors.shadow}`,
            }}
          >
            {k}
          </span>
        ))}
      </div>
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// Captions
// ---------------------------------------------------------------------------

const CaptionsProps = z.object({
  text: z.string().default(''),
});
type CaptionsProps = z.infer<typeof CaptionsProps>;

export const captionsMeta: OverlayMeta = {
  name: 'Captions',
  description:
    'Captions centred at the bottom of the frame, one line at a time on a solid chip (Sora 34 px, stressed words in 600): the captions track’s cue at each moment, or a fixed text when set.',
  props: CaptionsProps,
  defaultDuration: 3,
};

export function Captions({ props }: OverlayProps<CaptionsProps>) {
  const cues = useCaptions();
  const { global: t } = useOverlayTime();
  const { colors } = useGround();
  const cue = props.text ? null : captionAt(cues, t);
  // One line at a time: a cue made before captions were one line plays its lines in turn.
  const line = props.text ? props.text.split('\n')[0]! : cue ? captionLineAt(cue, t) : '';
  if (!line) return null;
  return (
    <DomLayer>
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: CAPTION.bottom,
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <span
          style={{
            whiteSpace: 'nowrap',
            fontFamily: videoTheme.font.sans,
            fontSize: CAPTION.size,
            fontWeight: videoTheme.weight.regular,
            lineHeight: 1.2,
            color: colors.ground,
            background: colors.ink,
            padding: `${CAPTION.padY}px ${CAPTION.padX}px`,
            borderRadius: CAPTION.radius,
          }}
        >
          {captionEmphasis(line).map(({ word, strong }, i) => (
            <span key={i}>
              {i > 0 && ' '}
              {strong ? <b style={{ fontWeight: videoTheme.weight.semibold }}>{word}</b> : word}
            </span>
          ))}
        </span>
      </div>
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// 2× badge (id core:FastForward)
// ---------------------------------------------------------------------------

const FastForwardProps = z.object({
  /** The playback speed shown; 0 shows the badge without a number (a product wait skipped). */
  rate: z.number().min(0).default(2),
  /**
   * Where it sits: the card's top-right corner (the default, out of the way of the product),
   * or "canvas", centred near the bottom of the card (the kit tile's place).
   */
  place: z.enum(['canvas', 'corner']).default('corner'),
  /** False hides it while keeping the speed-up (the editor's "Show in the video"). */
  show: z.boolean().default(true),
});
type FastForwardProps = z.infer<typeof FastForwardProps>;

export const fastForwardMeta: OverlayMeta = {
  name: '2× badge',
  description:
    'A small ink "2×" pill for stretches played faster than recorded (loading, installs, long forms), so nobody thinks it is real speed. It sits in the card\'s top-right corner; place "canvas" centres it near the bottom of the card instead. show false hides it without changing the speed. The timing fit adds one wherever it speeds up action after a line.',
  props: FastForwardProps,
  defaultDuration: 3,
};

/** Where the speed and skip pills sit: the card's top-right corner, or the kit tile's spot. */
function pillPlace(place: 'canvas' | 'corner'): React.CSSProperties {
  return place === 'corner'
    ? {
        left: RECORDING_CARD.x + RECORDING_CARD.width - 27,
        top: RECORDING_CARD.y + 27,
        transform: 'translateX(-100%)',
      }
    : { left: SPEED_BADGE.x, top: SPEED_BADGE.y, transform: 'translateX(-50%)' };
}

function pillStyle(colors: { ink: string; ground: string }): React.CSSProperties {
  const b = POINTER.badge;
  return {
    position: 'absolute',
    display: 'flex',
    alignItems: 'center',
    gap: b.gap,
    padding: `${b.padY}px ${b.padX}px`,
    borderRadius: 999,
    fontFamily: videoTheme.font.sans,
    fontSize: b.font,
    fontWeight: 600,
    lineHeight: 1.2,
    color: colors.ground,
    background: colors.ink,
    whiteSpace: 'nowrap',
  };
}

export function FastForward({ props }: OverlayProps<FastForwardProps>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  const rate = props.rate ?? 2;
  const at = pillPlace(props.place ?? 'corner');
  if (props.show === false) return null;
  return (
    <DomLayer>
      <span
        aria-label={rate ? `Playing at ${rate} times speed` : 'Fast-forward'}
        style={{ ...pillStyle(colors), ...at, opacity: badgeAt(t, duration) }}
      >
        <svg
          width={POINTER.badge.icon}
          height={POINTER.badge.icon * 0.6}
          viewBox="0 0 20 12"
          aria-hidden="true"
        >
          <path d="M0 0l9 6-9 6zM10 0l9 6-9 6z" fill="currentColor" />
        </svg>
        {rate ? `${Number.isInteger(rate) ? rate : rate.toFixed(1)}×` : 'Fast-forward'}
      </span>
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// Skipped label (id core:Skip)
// ---------------------------------------------------------------------------

const SkipProps = z.object({
  /** Seconds of recording cut out at this point; 0 shows the label without a number. */
  seconds: z.number().min(0).default(0),
  place: z.enum(['canvas', 'corner']).default('corner'),
  /** False hides it while keeping the cut. */
  show: z.boolean().default(true),
});
type SkipProps = z.infer<typeof SkipProps>;

export const skipMeta: OverlayMeta = {
  name: 'Skipped label',
  description:
    'Skipped label: a chip, "12 s skipped", just after a cut that removes time the viewer would notice (a wait, a retake), so nobody thinks something was hidden. Shows 1.7 s in the top-right corner of the card; added automatically at every cut of a second or more (show false hides it and keeps the cut). Small trims get the plain dip (Cut) instead.',
  props: SkipProps,
  defaultDuration: POINTER.skip.show,
};

export function Skip({ props }: OverlayProps<SkipProps>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  const m = skipAt(t, duration);
  const s = props.seconds ?? 0;
  const label = s >= 1 ? `${Math.round(s)} s skipped` : 'Skipped ahead';
  const at = pillPlace(props.place ?? 'corner');
  if (props.show === false) return null;
  return (
    <DomLayer>
      <span
        aria-label={label}
        style={{
          ...pillStyle(colors),
          ...at,
          transform: `${at.transform} translateY(${px(-m.rise)}px)`,
          opacity: m.opacity,
        }}
      >
        {label}
      </span>
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// Cut (new): the plain dip at a small trim
// ---------------------------------------------------------------------------

const CutProps = z.object({});
type CutProps = z.infer<typeof CutProps>;

export const cutMeta: OverlayMeta = {
  name: 'Cut',
  description:
    'Cut a part out: a short dip towards Blackout centred on the overlay (4 frames each side), so a small trim reads as an edit. Added automatically at every cut.',
  props: CutProps,
  defaultDuration: POINTER.dip.length,
};

export function Cut(_: OverlayProps<CutProps>) {
  const { t, duration } = useOverlayTime();
  const o = dipAt(t, duration);
  if (o <= 0) return null;
  return (
    <DomLayer>
      <div style={{ position: 'absolute', inset: 0, background: POINTER.dip.color, opacity: o }} />
    </DomLayer>
  );
}
