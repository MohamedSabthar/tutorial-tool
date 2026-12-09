import type { CSSProperties, ReactNode } from 'react';

/**
 * An explainer scene on the stage: full frame, in screen space (the recording camera doesn't
 * apply), above the recording and below overlays. `weight` < 1 while a transition blends it
 * with its neighbour.
 */
export function ExplainerLayer({
  weight,
  background,
  style,
  children,
}: {
  weight: number;
  /** The video's ground, behind scenes that don't paint their own. */
  background: string;
  /** A transition's styles (transform, opacity) while one is playing. */
  style?: CSSProperties;
  children: ReactNode;
}) {
  if (weight <= 0) return null;
  return (
    <div
      data-explainer=""
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        background,
        opacity: Math.min(1, weight),
        ...style,
      }}
    >
      {children}
    </div>
  );
}
