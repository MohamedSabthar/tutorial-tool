import { z } from 'zod';
import { captionAt, captionEmphasis, captionLineAt } from '@studio/core';
import {
  badgeAt,
  CAPTION,
  dipAt,
  DomLayer,
  POINTER,
  px,
  RECORDING_CARD,
  skipAt,
  SPEED_BADGE,
  theme,
  useCaptions,
  useGsap,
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
    'A Choreo Labs-styled title (eyebrow, orange rule, headline) on a midnight card, as a lower third or centred.',
  props: TitleCardProps,
  defaultDuration: 3,
};

export function TitleCard({ props, duration }: OverlayProps<TitleCardProps>) {
  const scope = useGsap((tl) => {
    tl.from('.panel', { autoAlpha: 0, x: -40, duration: 0.45, ease: theme.ease.out })
      .from('.eyebrow', { autoAlpha: 0, y: 6, duration: 0.3 }, 0.15)
      .from('.rule', { width: 0, duration: 0.4, ease: theme.ease.out }, 0.2)
      .from('.sub', { autoAlpha: 0, y: 8, duration: 0.3 }, 0.35)
      .to(
        '.panel',
        { autoAlpha: 0, x: -20, duration: theme.duration.exit, ease: theme.ease.in },
        duration - theme.duration.exit,
      );
  }, []);
  const center = props.placement === 'center';
  return (
    <DomLayer>
      <div ref={scope}>
        <div
          className="panel"
          style={{
            position: 'absolute',
            ...(center
              ? { left: 0, right: 0, top: 380, textAlign: 'center' as const }
              : { left: 96, bottom: 120 }),
            fontFamily: theme.font.sans,
          }}
        >
          <div
            style={{
              display: 'inline-block',
              background: 'rgba(5,10,28,0.92)',
              border: '1px solid rgba(255,255,255,0.1)',
              padding: '28px 40px 30px',
              borderRadius: 18,
              boxShadow: `0 34px 60px -34px rgba(31,79,255,0.8), ${theme.shadow}`,
              textAlign: 'left',
            }}
          >
            {props.eyebrow && (
              <div
                className="eyebrow"
                style={{
                  fontSize: 20,
                  fontWeight: 600,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                  color: theme.color.steelLight,
                  marginBottom: 14,
                }}
              >
                {props.eyebrow}
              </div>
            )}
            <div
              className="rule"
              style={{ width: 54, height: 4, background: theme.color.orange, margin: '0 0 22px' }}
            />
            <div
              style={{
                fontSize: 56,
                fontWeight: 600,
                lineHeight: 1.05,
                color: theme.color.white,
                letterSpacing: '-0.04em',
              }}
            >
              {props.title}
            </div>
            {props.subtitle && (
              <div className="sub" style={{ marginTop: 14, fontSize: 26, color: theme.color.steelLight }}>
                {props.subtitle}
              </div>
            )}
          </div>
        </div>
      </div>
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// TextLabel
// ---------------------------------------------------------------------------

const TextLabelProps = z.object({
  text: z.string().default('Label'),
  x: z.number().default(96),
  y: z.number().default(96),
  tone: z.enum(['dark', 'light', 'orange']).default('dark'),
});
type TextLabelProps = z.infer<typeof TextLabelProps>;

export const textLabelMeta: OverlayMeta = {
  name: 'TextLabel',
  description: 'A short label at a fixed stage position.',
  props: TextLabelProps,
  defaultDuration: 2,
};

export function TextLabel({ props, duration }: OverlayProps<TextLabelProps>) {
  const scope = useGsap((tl) => {
    tl.from('.label', { autoAlpha: 0, y: 8, duration: theme.duration.enter, ease: theme.ease.out }).to(
      '.label',
      { autoAlpha: 0, duration: theme.duration.exit },
      duration - theme.duration.exit,
    );
  }, []);
  const tones = {
    dark: { bg: 'rgba(5,10,28,0.9)', fg: theme.color.white },
    light: { bg: theme.color.white, fg: theme.color.navy },
    orange: { bg: theme.color.orange, fg: theme.color.white },
  };
  const tone = tones[props.tone ?? 'dark'];
  return (
    <DomLayer>
      <div ref={scope}>
        <span
          className="label"
          style={{
            position: 'absolute',
            left: props.x ?? 96,
            top: props.y ?? 96,
            fontFamily: theme.font.sans,
            fontSize: 28,
            fontWeight: 600,
            padding: '8px 16px',
            borderRadius: 10,
            background: tone.bg,
            color: tone.fg,
            boxShadow: theme.shadow,
          }}
        >
          {props.text}
        </span>
      </div>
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
  description: 'Keyboard shortcut badges at the bottom of the frame.',
  props: KeystrokeProps,
  defaultDuration: 1.5,
};

export function Keystroke({ props, duration }: OverlayProps<KeystrokeProps>) {
  const scope = useGsap((tl) => {
    tl.from('.keys', { autoAlpha: 0, y: 20, duration: theme.duration.enter, ease: theme.ease.pop }).to(
      '.keys',
      { autoAlpha: 0, duration: theme.duration.exit },
      duration - theme.duration.exit,
    );
  }, []);
  return (
    <DomLayer>
      <div ref={scope}>
        <div
          className="keys"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 150,
            display: 'flex',
            justifyContent: 'center',
            gap: 12,
          }}
        >
          {(props.keys ?? []).map((k, i) => (
            <span
              key={i}
              style={{
                minWidth: 64,
                textAlign: 'center',
                fontFamily: theme.font.sans,
                fontSize: 34,
                fontWeight: 600,
                color: theme.color.navy,
                background: theme.color.white,
                border: `2px solid ${theme.color.gray300}`,
                borderBottomWidth: 6,
                borderRadius: 14,
                padding: '10px 18px',
                boxShadow: theme.shadow,
              }}
            >
              {k}
            </span>
          ))}
        </div>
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
   * Where it sits: centred near the bottom of the card (the kit's place), or the card's
   * top-right corner when that would cover something important.
   */
  place: z.enum(['canvas', 'corner']).default('canvas'),
});
type FastForwardProps = z.infer<typeof FastForwardProps>;

export const fastForwardMeta: OverlayMeta = {
  name: '2× badge',
  description:
    'A small ink "2×" pill for stretches played faster than recorded (loading, installs, long forms), so nobody thinks it is real speed. It sits centred near the bottom of the card; use place "corner" for the card\'s top-right corner if that would cover something. The timing fit adds one wherever it speeds up action after a line.',
  props: FastForwardProps,
  defaultDuration: 3,
};

/** Where the speed and skip pills sit: the kit's spot, or the card's top-right corner. */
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
    gap: 12,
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
  const at = pillPlace(props.place ?? 'canvas');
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
  place: z.enum(['canvas', 'corner']).default('canvas'),
});
type SkipProps = z.infer<typeof SkipProps>;

export const skipMeta: OverlayMeta = {
  name: 'Skipped label',
  description:
    'Skipped label: a chip, "12 s skipped", just after a cut that removes time the viewer would notice (a wait, a retake), so nobody thinks something was hidden. Shows 1.7 s; added automatically at every cut of a second or more. Small trims get the plain dip (Cut) instead.',
  props: SkipProps,
  defaultDuration: POINTER.skip.show,
};

export function Skip({ props }: OverlayProps<SkipProps>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  const m = skipAt(t, duration);
  const s = props.seconds ?? 0;
  const label = s >= 1 ? `${Math.round(s)} s skipped` : 'Skipped ahead';
  const at = pillPlace(props.place ?? 'canvas');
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
