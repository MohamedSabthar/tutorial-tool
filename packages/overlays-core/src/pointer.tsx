import { z } from 'zod';
import type { RecorderEvent } from '@studio/core';
import {
  DomLayer,
  POINTER,
  ringAt,
  theme,
  useGround,
  useOverlayTime,
  useRecording,
  type OverlayMeta,
  type OverlayProps,
} from '@studio/overlay-sdk';
import { sourceToStage } from '@studio/stage';

type Mouse = Extract<RecorderEvent, { kind: 'mouse' }>;
type Click = Extract<RecorderEvent, { kind: 'click' }>;

/** Pointer position (source px) at source time `st`, from the recorded mouse paths. */
export function pointerAt(events: RecorderEvent[], st: number): { x: number; y: number } | null {
  let last: { x: number; y: number } | null = null;
  for (const e of events) {
    if (e.kind !== 'mouse') continue;
    const pts = (e as Mouse).points;
    for (let i = 0; i < pts.length; i++) {
      const [pt, x, y] = pts[i]!;
      if (pt > st) {
        if (!last) return { x, y };
        const prev = pts[i - 1];
        if (prev && prev[0] < st) {
          const u = (st - prev[0]) / (pt - prev[0]);
          return { x: prev[1] + (x - prev[1]) * u, y: prev[2] + (y - prev[2]) * u };
        }
        return last;
      }
      last = { x, y };
    }
  }
  return last;
}

// ---------------------------------------------------------------------------
// Cursor
// ---------------------------------------------------------------------------

const CursorProps = z.object({
  style: z.enum(['arrow', 'dot']).default('arrow'),
  /** Size in stage px. */
  size: z.number().min(12).max(96).default(34),
});
type CursorProps = z.infer<typeof CursorProps>;

export const cursorMeta: OverlayMeta = {
  name: 'Cursor',
  description:
    'The recorded mouse pointer, drawn from the take’s mouse paths (the product never shows a cursor itself).',
  props: CursorProps,
};

export function Cursor({ props }: OverlayProps<CursorProps>) {
  const rec = useRecording();
  const { global: t } = useOverlayTime();
  if (!rec) return null;
  const p = pointerAt(rec.events, rec.sourceTime(t));
  if (!p) return null;
  const s = sourceToStage({ x: p.x, y: p.y, w: 0, h: 0 }, rec.fit);
  const size = props.size ?? 34;
  return (
    <DomLayer follow>
      {props.style === 'dot' ? (
        <span
          style={{
            position: 'absolute',
            left: s.x - size / 4,
            top: s.y - size / 4,
            width: size / 2,
            height: size / 2,
            borderRadius: '50%',
            background: 'rgba(255,70,0,0.85)',
            boxShadow: '0 0 0 4px rgba(255,255,255,0.8)',
          }}
        />
      ) : (
        <svg
          width={size}
          height={size * 1.15}
          viewBox="0 0 24 28"
          style={{
            position: 'absolute',
            left: s.x - size * 0.08,
            top: s.y - size * 0.07,
            filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))',
          }}
        >
          <path
            d="M2 2l18 11-8 2-3 9z"
            fill={theme.color.white}
            stroke="#111111"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        </svg>
      )}
    </DomLayer>
  );
}

// ---------------------------------------------------------------------------
// Click ring (id core:ClickRipple)
// ---------------------------------------------------------------------------

const RippleProps = z.object({
  /** Kept so older tutorials still load; the ring always uses the ground's accent. */
  color: z.string().optional(),
  /** Seconds each ring lasts (the kit's 10 frames). */
  length: z.number().min(0.2).max(2).default(POINTER.ring.length),
});
type RippleProps = z.infer<typeof RippleProps>;

export const clickRippleMeta: OverlayMeta = {
  name: 'Click ring',
  description:
    'Click ring: a small accent ring at the pointer tip on every recorded click (10 frames), automatically. It marks where the action happened; it is never used on its own to point at something.',
  props: RippleProps,
};

export function ClickRipple({ props }: OverlayProps<RippleProps>) {
  const rec = useRecording();
  const { global: t } = useOverlayTime();
  const { colors } = useGround();
  if (!rec) return null;
  const st = rec.sourceTime(t);
  const length = props.length ?? POINTER.ring.length;
  return (
    <DomLayer follow>
      {rec.events.map((e, i) => {
        if (e.kind !== 'click') return null;
        const c = e as Click;
        const r = ringAt(st - c.t, length);
        if (!r) return null;
        const p = sourceToStage({ x: c.x, y: c.y, w: 0, h: 0 }, rec.fit);
        const R = POINTER.ring;
        const glow = `color-mix(in srgb, ${colors.accent} 50%, transparent)`;
        return (
          <span key={i}>
            {r.core && (
              <span
                style={{
                  position: 'absolute',
                  left: p.x - R.coreSize / 2,
                  top: p.y - R.coreSize / 2,
                  width: R.coreSize,
                  height: R.coreSize,
                  borderRadius: '50%',
                  background: `radial-gradient(circle, ${colors.accent} 0, transparent 70%)`,
                  opacity: r.core.opacity,
                  transform: `scale(${r.core.scale})`,
                }}
              />
            )}
            {r.rings.map((g, j) => (
              <span
                key={j}
                style={{
                  position: 'absolute',
                  left: p.x - R.size / 2,
                  top: p.y - R.size / 2,
                  width: R.size,
                  height: R.size,
                  boxSizing: 'border-box',
                  borderRadius: '50%',
                  // The line and glow keep their on-screen width while the ring grows.
                  border: `${R.stroke / g.scale}px solid ${colors.accent}`,
                  boxShadow: `0 0 ${6 / g.scale}px ${glow}, inset 0 0 ${6 / g.scale}px ${glow}`,
                  opacity: g.opacity,
                  transform: `scale(${g.scale})`,
                }}
              />
            ))}
          </span>
        );
      })}
    </DomLayer>
  );
}
