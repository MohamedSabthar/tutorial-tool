import { createContext, useContext } from 'react';
import { DEFAULT_GROUND, groundColors, type Ground, type GroundColors } from './identity';

/** The video's ground (the timeline's `ground`), provided by the stage host. */
export const GroundContext = createContext<Ground>(DEFAULT_GROUND);

/**
 * The ground the video is drawn on and its colours. Overlays and scenes draw with these, so
 * they follow the video when it switches between Mist and Blackout.
 */
export function useGround(): { ground: Ground; colors: GroundColors } {
  const ground = useContext(GroundContext);
  return { ground, colors: groundColors(ground) };
}
