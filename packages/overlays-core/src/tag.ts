import type React from 'react';
import { POINTER, videoTheme, type GroundColors } from '@studio/overlay-sdk';

/**
 * The small tags on a recording (2×, skipped, Hidden), all one size and one look: the kit's
 * chat-bubble blue (a solid Cobalt fill, white text) with one soft shadow.
 */
export function tagStyle(colors: GroundColors): React.CSSProperties {
  const b = POINTER.badge;
  return {
    position: 'absolute',
    display: 'flex',
    alignItems: 'center',
    gap: b.gap,
    padding: `${b.padY}px ${b.padX}px`,
    borderRadius: 999,
    background: colors.accent,
    color: videoTheme.onAccent,
    boxShadow: `0 6px 18px ${colors.shadow}`,
    fontFamily: videoTheme.font.sans,
    fontSize: b.font,
    fontWeight: 600,
    lineHeight: 1.2,
    whiteSpace: 'nowrap',
  };
}
