import type React from 'react';
import { POINTER, videoTheme, type GroundColors } from '@studio/overlay-sdk';

/**
 * The small tags on a recording (2×, skipped, Hidden), all one size and one look: a light
 * chip in the kit's card colours (card fill, line border, ink text, one soft shadow), so a
 * tag reads without a dark block sitting over the product.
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
    border: `2px solid ${colors.line}`,
    background: colors.card,
    color: colors.ink,
    boxShadow: `0 6px 18px ${colors.shadow}`,
    fontFamily: videoTheme.font.sans,
    fontSize: b.font,
    fontWeight: 600,
    lineHeight: 1.2,
    whiteSpace: 'nowrap',
  };
}
