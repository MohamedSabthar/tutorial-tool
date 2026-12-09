import { z } from 'zod';
import {
  ARROW_ANGLE,
  arrowAt,
  arrowTip,
  boxAt,
  calloutAt,
  DomLayer,
  focusAt,
  pinAt,
  POINTER,
  px,
  RECORDING_CARD,
  segment,
  useAnchor,
  useGround,
  useOverlayTime,
  useRecording,
  videoTheme,
  type ArrowFrom,
  type OverlayMeta,
  type OverlayProps,
} from '@studio/overlay-sdk';
import type { CameraMove } from '@studio/stage';
import type { Rect } from '@studio/core';

/**
 * Pointing out on the recording, in the demo-video identity ("Point out" tiles of the kit).
 * Each reads the element's box with useAnchor() and draws in a camera-following DomLayer, so it
 * stays attached during zooms. All use the ground's accent (Cobalt); none uses orange. One
 * pointer per target: the click ring inside a zoom is the only allowed pair.
 *
 * Every frame comes from the overlay's time alone (no GSAP timelines, no transitions).
 */

/** `#RRGGBB` with an alpha, for tints of the ground's colours. */
export function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.round(a * 1000) / 1000})`;
}

/** A rounded rectangle as an SVG path (for masks and drawn outlines). */
export function roundedRectPath(x: number, y: number, w: number, h: number, r: number): string {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  return (
    `M${x + q} ${y}H${x + w - q}A${q} ${q} 0 0 1 ${x + w} ${y + q}V${y + h - q}` +
    `A${q} ${q} 0 0 1 ${x + w - q} ${y + h}H${x + q}A${q} ${q} 0 0 1 ${x} ${y + h - q}` +
    `V${y + q}A${q} ${q} 0 0 1 ${x + q} ${y}Z`
  );
}

/** An outline that draws itself (0..1) as one closed stroke, ending with no gap. */
function DrawnBox({
  r,
  draw,
  stroke,
  color,
  fill,
}: {
  r: Rect;
  draw: number;
  stroke: number;
  color: string;
  fill?: { color: string; opacity: number };
}) {
  const pad = stroke;
  return (
    <svg
      width={r.w + pad * 2}
      height={r.h + pad * 2}
      style={{ position: 'absolute', left: r.x - pad, top: r.y - pad, overflow: 'visible' }}
      aria-hidden="true"
    >
      {fill && fill.opacity > 0 && (
        <path
          d={roundedRectPath(pad, pad, r.w, r.h, POINTER.box.radius)}
          fill={fill.color}
          opacity={fill.opacity}
        />
      )}
      {draw > 0.003 && (
        <path
          d={roundedRectPath(pad, pad, r.w, r.h, POINTER.box.radius)}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          pathLength={1}
          strokeDasharray={draw > 0.995 ? undefined : `${draw} 1`}
        />
      )}
    </svg>
  );
}

/** The anchor grown by the same padding on every side. */
const padded = (a: Rect, pad: number): Rect => ({
  x: a.x - pad,
  y: a.y - pad,
  w: a.w + pad * 2,
  h: a.h + pad * 2,
});

// ---------------------------------------------------------------------------
// Zoom (drives the camera; renders nothing)
// ---------------------------------------------------------------------------

const ZoomProps = z.object({
  /** The kit's zoom is 190%. */
  zoom: z.number().min(1).max(4).default(1.9),
  /** Seconds to push in and to pull back out (30 f, move ease). */
  ease: z.number().min(0.1).max(2).default(1),
});
type ZoomProps = z.infer<typeof ZoomProps>;

export const zoomMeta: OverlayMeta = {
  name: 'Zoom',
  description:
    'Zoom in here: the camera pushes in on the anchored area (190%, 30 frames), holds, and pulls back out. Use it when the target is too small to read at full frame; one target per zoom, and the click ring is the only marker allowed inside it.',
  props: ZoomProps,
  defaultDuration: 3,
};

/** The camera move a Zoom instance contributes (the host collects these). */
export function zoomMove(
  instance: { start: number; end: number; props: Partial<ZoomProps> },
  anchor: Rect,
): CameraMove {
  return {
    start: instance.start,
    end: instance.end,
    ease: instance.props.ease ?? 1,
    to: {
      zoom: instance.props.zoom ?? 1.9,
      focusX: anchor.x + anchor.w / 2,
      focusY: anchor.y + anchor.h / 2,
    },
  };
}

export function Zoom(_: OverlayProps<ZoomProps>) {
  return null;
}

// ---------------------------------------------------------------------------
// Focus (was the spotlight "Highlight"; the id stays core:Highlight)
// ---------------------------------------------------------------------------

const HighlightProps = z.object({
  /** How far everything else steps back (0–0.9); the kit's is 0.62. */
  dim: z.number().min(0).max(0.9).default(POINTER.focus.dim),
  padding: z.number().min(0).max(60).default(POINTER.box.padding),
});
type HighlightProps = z.infer<typeof HighlightProps>;

export const highlightMeta: OverlayMeta = {
  name: 'Focus',
  description:
    'Focus: everything except the anchored area steps back (dims in 12 frames) and an accent box draws round the area. Use it when a whole area matters, like a dialog that opens or a form to fill.',
  props: HighlightProps,
  defaultDuration: 3,
};

export function Highlight({ props }: OverlayProps<HighlightProps>) {
  const a = useAnchor();
  const rec = useRecording();
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  if (!a) return null;
  const f = focusAt(t, duration);
  const hole = padded(a, props.padding ?? POINTER.box.padding);
  // The rest of the recording card steps back under a veil of the ground's colour; the ground
  // around the card is left alone. No backdrop blur (the kit's is 2 px): over the video plane a
  // masked backdrop-filter repeats the picture in Chromium.
  const card = rec?.fit.card ?? {
    x: RECORDING_CARD.x,
    y: RECORDING_CARD.y,
    w: RECORDING_CARD.width,
    h: RECORDING_CARD.height,
  };
  const mask = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${card.w}' height='${card.h}'><path fill-rule='evenodd' d='M0 0H${card.w}V${card.h}H0Z ${roundedRectPath(hole.x - card.x, hole.y - card.y, hole.w, hole.h, POINTER.box.radius)}'/></svg>`,
  )}")`;
  const dim = (props.dim ?? POINTER.focus.dim) * f.dim;
  return (
    <DomLayer follow>
      {f.dim > 0 && (
        <div
          style={{
            position: 'absolute',
            left: card.x,
            top: card.y,
            width: card.w,
            height: card.h,
            borderRadius: RECORDING_CARD.radius,
            background: withAlpha(colors.ground, dim),
            maskImage: mask,
            WebkitMaskImage: mask,
          }}
        />
      )}
      <DrawnBox r={hole} draw={f.draw} stroke={POINTER.focus.stroke} color={colors.accent} />
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// Highlight box (id core:Box)
// ---------------------------------------------------------------------------

const BoxProps = z.object({
  /** Kept so older tutorials still load; the box always uses the ground's accent. */
  color: z.string().optional(),
  /** Kept so older tutorials still load; the outline is the kit's 5 px. */
  width: z.number().min(1).max(12).optional(),
  padding: z.number().min(0).max(40).default(POINTER.box.padding),
});
type BoxProps = z.infer<typeof BoxProps>;

export const boxMeta: OverlayMeta = {
  name: 'Highlight box',
  description:
    'Highlight box: a rounded accent outline draws round the anchored control (6 frames, same padding on every side, closed with no gap), then a faint fill. Use it when the voice names one control or field without clicking it. One box at a time.',
  props: BoxProps,
  defaultDuration: 2.5,
};

export function Box({ props }: OverlayProps<BoxProps>) {
  const a = useAnchor();
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  if (!a) return null;
  const b = boxAt(t, duration);
  return (
    <DomLayer follow>
      <DrawnBox
        r={padded(a, props.padding ?? POINTER.box.padding)}
        draw={b.draw}
        stroke={POINTER.box.stroke}
        color={colors.accent}
        fill={{ color: colors.accent, opacity: b.fill }}
      />
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// Arrow
// ---------------------------------------------------------------------------

const ARROW_FROM = Object.keys(ARROW_ANGLE) as [ArrowFrom, ...ArrowFrom[]];

const ArrowProps = z.object({
  /** The empty side the arrow comes from; the kit's is the top-left diagonal. */
  from: z.enum(ARROW_FROM).default('top-left'),
  /** Usually empty: the voice names the thing. */
  label: z.string().default(''),
  /** Kept so older tutorials still load; the arrow always uses the ground's accent. */
  color: z.string().optional(),
});
type ArrowProps = z.infer<typeof ArrowProps>;

export const arrowMeta: OverlayMeta = {
  name: 'Arrow',
  description:
    'Arrow: a solid accent arrow with a white keyline glides in from the empty side, lands on the anchored target with a small overshoot, nudges twice, and glides out the way it came. Use it when the eye has to travel. It never covers the target; a label is rarely needed.',
  props: ArrowProps,
  defaultDuration: 3,
};

/** The kit's arrow shape (tip at 0,0, pointing along +x), in its 100-wide units. */
const ARROW_PATH =
  'M0 0L-2.6 -2.1Q-2.9 -2.3 -2.9 -1.95V-0.75H-5.6Q-6 -0.75 -6 -0.35V0.35Q-6 0.75 -5.6 0.75H-2.9V1.95Q-2.9 2.3 -2.6 2.1Z';

export function Arrow({ props }: OverlayProps<ArrowProps>) {
  const a = useAnchor();
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  if (!a) return null;
  const s = POINTER.arrow;
  const tip = arrowTip(a, props.from ?? 'top-left');
  const m = arrowAt(t, duration);
  const rad = (tip.angle * Math.PI) / 180;
  const x = tip.x - Math.cos(rad) * m.back;
  const y = tip.y - Math.sin(rad) * m.back;
  const len = 6 * s.scale;
  return (
    <DomLayer follow>
      <div style={{ position: 'absolute', left: x, top: y, opacity: m.opacity }}>
        <svg
          width={1}
          height={1}
          style={{
            position: 'absolute',
            overflow: 'visible',
            filter: 'drop-shadow(0 5px 10px rgba(11, 22, 51, 0.28))',
          }}
          aria-hidden="true"
        >
          <g transform={`rotate(${tip.angle}) scale(${s.scale})`}>
            <path
              d={ARROW_PATH}
              fill={colors.accent}
              stroke={videoTheme.onAccent}
              strokeWidth={s.keyline / s.scale}
              strokeLinejoin="round"
              paintOrder="stroke"
            />
          </g>
        </svg>
        {props.label && (
          <span
            style={{
              position: 'absolute',
              left: px(-Math.cos(rad) * (len + 16)),
              top: px(-Math.sin(rad) * (len + 16)),
              transform: `translate(${Math.cos(rad) > 0.2 ? '-100%' : Math.cos(rad) < -0.2 ? '0' : '-50%'}, -50%)`,
              whiteSpace: 'nowrap',
              fontFamily: videoTheme.font.sans,
              fontWeight: 600,
              fontSize: 27,
              color: colors.ground,
              background: colors.ink,
              padding: '10px 21px',
              borderRadius: 999,
            }}
          >
            {props.label}
          </span>
        )}
      </div>
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// Callout
// ---------------------------------------------------------------------------

const CalloutProps = z.object({
  /** The words that matter, set in 600 (four words at most in all). */
  title: z.string().default('Use Connection'),
  /** The rest of the note, if any. */
  text: z.string().default(''),
  /** The step number shown in the note; 0 shows none. */
  step: z.number().int().min(0).max(99).default(0),
  side: z.enum(['right', 'left', 'top', 'bottom']).default('right'),
  width: z.number().min(200).max(800).default(POINTER.callout.width),
});
type CalloutProps = z.infer<typeof CalloutProps>;

export const calloutMeta: OverlayMeta = {
  name: 'Callout',
  description:
    'Callout: an ink tooltip slides out from the anchored element, with a small notch pointing at it and the step number inside. Use it only when a step must be remembered and the voice cannot carry it, like a value to type. Four words at most.',
  props: CalloutProps,
  defaultDuration: 3.5,
};

export function Callout({ props }: OverlayProps<CalloutProps>) {
  const a = useAnchor();
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  if (!a) return null;
  const c = POINTER.callout;
  const m = calloutAt(t, duration);
  const side = props.side ?? 'right';
  const w = props.width ?? c.width;
  const gap = c.gap + c.notch;
  const cx = a.x + a.w / 2;
  const cy = a.y + a.h / 2;
  // The card's anchor point (the notch) and which way it slides out.
  const at =
    side === 'right'
      ? { left: a.x + a.w + gap, top: cy, tx: '0', ty: '-50%', dx: -1, dy: 0, origin: '0% 50%' }
      : side === 'left'
        ? { left: a.x - gap, top: cy, tx: '-100%', ty: '-50%', dx: 1, dy: 0, origin: '100% 50%' }
        : side === 'top'
          ? { left: cx, top: a.y - gap, tx: '-50%', ty: '-100%', dx: 0, dy: 1, origin: '50% 100%' }
          : { left: cx, top: a.y + a.h + gap, tx: '-50%', ty: '0', dx: 0, dy: -1, origin: '50% 0%' };
  const slide = (1 - m.k) * c.slide;
  const notch: React.CSSProperties =
    side === 'right'
      ? {
          right: '100%',
          top: '50%',
          marginTop: -c.notch,
          borderRight: `${c.notch}px solid ${colors.ink}`,
          borderTop: `${c.notch}px solid transparent`,
          borderBottom: `${c.notch}px solid transparent`,
        }
      : side === 'left'
        ? {
            left: '100%',
            top: '50%',
            marginTop: -c.notch,
            borderLeft: `${c.notch}px solid ${colors.ink}`,
            borderTop: `${c.notch}px solid transparent`,
            borderBottom: `${c.notch}px solid transparent`,
          }
        : side === 'top'
          ? {
              top: '100%',
              left: '50%',
              marginLeft: -c.notch,
              borderTop: `${c.notch}px solid ${colors.ink}`,
              borderLeft: `${c.notch}px solid transparent`,
              borderRight: `${c.notch}px solid transparent`,
            }
          : {
              bottom: '100%',
              left: '50%',
              marginLeft: -c.notch,
              borderBottom: `${c.notch}px solid ${colors.ink}`,
              borderLeft: `${c.notch}px solid transparent`,
              borderRight: `${c.notch}px solid transparent`,
            };
  return (
    <DomLayer follow>
      <div
        style={{
          position: 'absolute',
          left: at.left,
          top: at.top,
          transform: `translate(${at.tx}, ${at.ty}) translate(${px(at.dx * slide)}px, ${px(at.dy * slide)}px) scale(${0.92 + 0.08 * m.k})`,
          transformOrigin: at.origin,
          opacity: m.opacity,
          maxWidth: w,
          width: 'max-content',
          display: 'flex',
          alignItems: 'center',
          gap: 19,
          boxSizing: 'border-box',
          padding: `${c.padY}px ${c.padX}px`,
          borderRadius: c.radius,
          background: colors.ink,
          color: colors.ground,
          boxShadow: `0 19px 50px ${colors.shadow}`,
          fontFamily: videoTheme.font.sans,
        }}
      >
        <span style={{ position: 'absolute', width: 0, height: 0, ...notch }} />
        {(props.step ?? 0) > 0 && (
          <span
            style={{
              flex: 'none',
              display: 'grid',
              placeItems: 'center',
              width: c.badge,
              height: c.badge,
              borderRadius: '50%',
              background: colors.accent,
              color: videoTheme.onAccent,
              fontSize: c.font,
              fontWeight: 600,
            }}
          >
            {props.step}
          </span>
        )}
        <p style={{ margin: 0, fontSize: c.font, lineHeight: 1.35, opacity: m.text }}>
          <b style={{ fontWeight: 600 }}>{props.title}</b>
          {props.text ? ` ${props.text}` : ''}
        </p>
      </div>
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// Hide (id core:Blur)
// ---------------------------------------------------------------------------

const BlurProps = z.object({
  amount: z.number().min(2).max(40).default(POINTER.hide.blur),
  padding: z.number().min(0).max(30).default(4),
  /** The small "Hidden" tag at the end of the field, so the viewer knows it is on purpose. */
  tag: z.boolean().default(true),
});
type BlurProps = z.infer<typeof BlurProps>;

export const blurMeta: OverlayMeta = {
  name: 'Hide',
  description:
    'Hide something: keys, emails and names blur in place for the whole overlay, with a small "Hidden" tag at the end of the field. Hide anything private before it appears, every time it appears.',
  props: BlurProps,
};

export function Blur({ props }: OverlayProps<BlurProps>) {
  const a = useAnchor();
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  if (!a) return null;
  const r = padded(a, props.padding ?? 4);
  const filter = `blur(${props.amount ?? POINTER.hide.blur}px)`;
  // The blur itself is on for the whole overlay (a secret must never show, not even while
  // fading); only the tag eases in (10 f) and out.
  const tag =
    segment(t, 0, POINTER.hide.tagIn) * (1 - segment(t, duration - POINTER.hide.out, POINTER.hide.out));
  return (
    <DomLayer follow>
      <div
        style={{
          position: 'absolute',
          left: r.x,
          top: r.y,
          width: r.w,
          height: r.h,
          borderRadius: 8,
          backdropFilter: filter,
          WebkitBackdropFilter: filter,
          background: withAlpha(colors.card, 0.12),
        }}
      />
      {(props.tag ?? true) && (
        <span
          style={{
            position: 'absolute',
            left: r.x + r.w + 10,
            top: r.y + r.h / 2,
            transform: `translate(${px((1 - tag) * 12)}px, -50%)`,
            opacity: tag,
            display: 'flex',
            alignItems: 'center',
            gap: POINTER.badge.gap,
            padding: `${POINTER.badge.padY}px ${POINTER.badge.padX}px`,
            borderRadius: 999,
            background: colors.ink,
            color: colors.ground,
            fontFamily: videoTheme.font.sans,
            fontSize: POINTER.badge.font,
            fontWeight: 600,
            lineHeight: 1.2,
            whiteSpace: 'nowrap',
          }}
        >
          <svg
            width={POINTER.badge.icon}
            height={POINTER.badge.icon}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" />
            <circle cx="12" cy="12" r="2.5" />
            <path d="M4 4l16 16" />
          </svg>
          Hidden
        </span>
      )}
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// Step pin (new)
// ---------------------------------------------------------------------------

const StepPinProps = z.object({
  /** The number on the pin. */
  n: z.number().int().min(1).max(99).default(1),
});
type StepPinProps = z.infer<typeof StepPinProps>;

export const stepPinMeta: OverlayMeta = {
  name: 'Step pin',
  description:
    'Step pin: a numbered map pin pops up (0.42 s, settle ease) centred on the anchored part, its point resting on the top edge so it never covers what it marks. Before a task with several steps, add one per part, 0.6 s apart, numbered in order.',
  props: StepPinProps,
  defaultDuration: 4,
};

const PIN_PATH = 'M12 0C5.4 0 0 5.4 0 12c0 8.6 12 20 12 20s12-11.4 12-20C24 5.4 18.6 0 12 0z';

export function StepPin({ props }: OverlayProps<StepPinProps>) {
  const a = useAnchor();
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  if (!a) return null;
  const p = POINTER.pin;
  const m = pinAt(t, duration);
  return (
    <DomLayer follow>
      <div
        style={{
          position: 'absolute',
          left: a.x + a.w / 2,
          top: a.y,
          width: p.width,
          height: p.height,
          transform: `translate(-50%, -100%) translateY(${px(-m.rise)}px) scale(${m.scale})`,
          transformOrigin: '50% 100%',
          opacity: m.opacity,
        }}
      >
        <svg
          viewBox="-2 -2 28 36"
          width={p.width}
          height={p.height}
          style={{
            display: 'block',
            overflow: 'visible',
            filter: `drop-shadow(0 6px 12px ${colors.shadow})`,
          }}
          aria-hidden="true"
        >
          <path
            d={PIN_PATH}
            fill={colors.accent}
            stroke={videoTheme.onAccent}
            strokeWidth={2}
            strokeLinejoin="round"
            paintOrder="stroke"
          />
        </svg>
        <span
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            height: p.width,
            display: 'grid',
            placeItems: 'center',
            color: videoTheme.onAccent,
            fontFamily: videoTheme.font.sans,
            fontSize: p.font,
            fontWeight: 600,
          }}
        >
          {props.n}
        </span>
      </div>
    </DomLayer>
  );
}
