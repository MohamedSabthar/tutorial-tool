import type { TimeMap } from '@studio/core';
import { ease, frames, segment } from './ease';

/** The recording settles into its card this long after it first appears, over SETTLE_MOVE. */
export const SETTLE_AT = frames(18);
export const SETTLE_MOVE = frames(18);
/** Hold this frame: holds at least this long get the camera's ease-in from the middle. */
export const HOLD_MIN = 1;
/** How far the camera eases in over a hold (4%). */
export const HOLD_ZOOM = 0.04;
/** How long the camera takes to ease back out after a hold. */
export const HOLD_OUT = 0.6;

export interface RecordingMotion {
  /**
   * How far the recording has settled into its card at output time t: 0 full screen (before the
   * first recording step settles), 1 in the card. Already eased.
   */
  settleAt: (t: number) => number;
  /** The camera's extra zoom at t while a frame is held: 1 (none) up to 1.04; always 1 when off. */
  holdZoomAt: (t: number) => number;
}

/**
 * The recording card's two motions, from the time map:
 * - Settle once: the recording starts full screen and settles into the card when it first
 *   appears (18 frames in, over 18 frames, move ease). It never moves again on its own.
 * - Hold this frame: while the voice catches up on a still frame (a hold of 1 s or more), the
 *   camera eases in 4% from the middle, never toward the pointer, linearly over the hold; then
 *   it eases back out (0.6 s) and stops. Only with `holdZoom` (the timeline's setting, off by
 *   default); otherwise a hold is a plain still frame.
 */
export function recordingMotion(
  tm: Pick<TimeMap, 'scenes' | 'segments'>,
  opts: { holdZoom?: boolean } = {},
): RecordingMotion {
  const first = tm.scenes.find((x) => x.kind === 'recording');
  const settleAt = (t: number) => (first ? segment(t, first.start + SETTLE_AT, SETTLE_MOVE, ease.move) : 1);
  const holds = (opts.holdZoom ? tm.segments : [])
    .filter((g) => g.segment.kind === 'hold' && g.end - g.start >= HOLD_MIN)
    .map((g) => ({ start: g.start, end: g.end }));
  const holdZoomAt = (t: number) => {
    const h = holds.find((x) => t >= x.start && t < x.end + HOLD_OUT);
    if (!h) return 1;
    const k =
      segment(t, h.start, h.end - h.start, ease.linear) * (1 - segment(t, h.end, HOLD_OUT, ease.move));
    return 1 + HOLD_ZOOM * k;
  };
  return { settleAt, holdZoomAt };
}
