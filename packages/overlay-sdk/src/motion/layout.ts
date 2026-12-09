/**
 * Constant spacing of the demo-video identity, in pixels at 1920 × 1080. The same values in
 * every frame: one padding, one margin, one gap per kind of gap.
 */
export const VIDEO_FRAME = { width: 1920, height: 1080 } as const;

export const layout = {
  /** 7% of the width on each side. Titles, cards and diagrams start on this line. */
  margin: 134,
  /** Text stays 5% clear of the top and bottom edges. */
  safeY: 54,
  /** The bottom 15% is the caption zone while captions run. */
  captionZone: 162,
  /** Padding on every side of every box. Text never touches a border; the box grows instead. */
  pad: 20,
  gap: {
    /** Between boxes. */
    box: 32,
    /** Between a heading and its content. */
    heading: 32,
    /** Between list rows. */
    row: 12,
    /** Between the lines of a text block, whatever its length. */
    line: 50,
    /** A title stops this far before a dot-matrix numeral. */
    numeral: 64,
  },
  /** Nothing on screen is smaller than this. */
  minText: 24,
  /** A title line is at most 62% of the frame width. */
  measure: Math.round(VIDEO_FRAME.width * 0.62),
} as const;

/** Title sizes: the largest that fits wins; never upscaled, never smaller than the last rung. */
export const TITLE_LADDER = [
  { size: 142, maxLines: 2 },
  { size: 120, maxLines: 2 },
  { size: 96, maxLines: 3 },
] as const;

/** Part title and end card titles beside the dot numeral. */
export const NUMERAL_TITLE = { size: 107, maxLines: 2 } as const;

/** Titles' line height, as in the kit. */
export const TITLE_LINE_HEIGHT = 1.06;

/** The recording card: same card, same place, in every recording step. */
export const RECORDING_CARD = {
  x: 115,
  y: 96,
  width: 1690,
  height: 883,
  radius: 23,
  border: 2,
  /** One soft shadow straight down: 0 x, 27 px y, 77 px blur, no spread. */
  shadow: { y: 27, blur: 77 },
} as const;

/** Captions: centred, on a solid chip, one line at a time. */
export const CAPTION = {
  size: 34,
  bottom: 33,
  padY: 13,
  padX: 27,
  radius: 13,
  maxChars: 42,
} as const;

/** The 2× badge's centre on the recording card. */
export const SPEED_BADGE = { x: 883, y: 845 } as const;
