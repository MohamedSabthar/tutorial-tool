import { createContext, useContext } from 'react';
import type { Rect } from '@studio/core';
import { RECORDING_CARD } from '@studio/stage';
import { ease, segment } from './ease';

/**
 * Chat views of the demo-video identity ("Chat views: which one when"). The chat starts in
 * picture in picture and moves to a larger view only while the chat is the subject:
 * - A · split: one answer must be read (chat and product 50 / 50);
 * - B · swap: the chat is the subject for several messages (it takes the main view, the product
 *   waits in the corner, still live);
 * - C · front: one message needs full attention (the product steps back to 22%);
 * - D · side: we test while we build (a fixed 60 / 40 split);
 * - E · copy: a value comes from another system (a source card takes the free space, the value
 *   travels into the field and blurs if secret);
 * - F · systems: two systems talk (only the conversation, no product UI).
 * Geometry and timings are the kit's (`pvE`…`pvL`, in cqw: 1 cqw = 19.2 stage px).
 */
export type ChatView = 'split' | 'swap' | 'front' | 'side' | 'copy' | 'systems';
export const CHAT_VIEWS: readonly ChatView[] = ['split', 'swap', 'front', 'side', 'copy', 'systems'];

const CQW = 19.2;
const cq = (x: number, y: number, w: number, h: number): Rect => ({
  x: x * CQW,
  y: y * CQW,
  w: w * CQW,
  h: h * CQW,
});

/**
 * The product (the recording card) at rest, for a 16:9 recording. The host passes the real card;
 * a view keeps the card's shape and places it by its top-left and width.
 */
export const DEFAULT_CARD: Rect = {
  x: RECORDING_CARD.x,
  y: RECORDING_CARD.y,
  w: RECORDING_CARD.width,
  h: RECORDING_CARD.height,
};
/** The product's place in a view: the card's top-left and width (cqw), like the kit's `pvCam`. */
type Place = { x: number; y: number; w: number };
const product = (x: number, y: number, w: number): Place => ({ x: x * CQW, y: y * CQW, w: w * CQW });
/** A place as a rect with the card's shape; `scale` places it relative to the card instead. */
const placeRect = (p: Place | { scale: number }, card: Rect): Rect => {
  if ('scale' in p) {
    const w = card.w * p.scale;
    const h = card.h * p.scale;
    return { x: card.x + (card.w - w) / 2, y: card.y + (card.h - h) / 2, w, h };
  }
  return { ...p, h: (p.w * card.h) / card.w };
};

/**
 * Picture in picture: the kit's card is 19 × 15 cqw with 0.95 cqw text (18 px), under the 24 px
 * minimum, so it is scaled up to 24 px text (the written rules win over the tile).
 */
export const PIP = { w: 480, h: 380, font: 24, inset: 40 } as const;

export interface ViewLook {
  /** Where the product's card goes: top-left and width (stage px), or a scale about its middle. */
  product: Place | { scale: number };
  /** How visible the product is (C fades it to 22%, F hides it). */
  productOpacity: number;
  /** The chat card (stage px), or null when the view has no chat card (E). */
  chat: Rect | null;
  /** Chat text size (px). */
  font: number;
  /** Seconds to move in and out (move ease). */
  inDur: number;
  outDur: number;
}

export const VIEW_LOOKS: Record<ChatView, ViewLook> = {
  // A: chat grows to half the frame (reply 1.75 cqw), product to the other half; 0.9 s / 0.8 s.
  split: {
    product: product(3, 15.77, 47),
    productOpacity: 1,
    chat: cq(52, 6, 45, 44),
    font: 33.6,
    inDur: 0.9,
    outDur: 0.8,
  },
  // B: chat takes the main view (2.05 cqw), product in the corner; 0.9 s each way.
  swap: {
    product: product(4, 36.5, 28),
    productOpacity: 1,
    chat: cq(35, 5, 60, 46),
    font: 39.4,
    inDur: 0.9,
    outDur: 0.9,
  },
  // C: product scales to 94% about the middle and fades to 22%; chat in front (2.2 cqw); 0.8 s.
  front: {
    product: { scale: 0.94 },
    productOpacity: 0.22,
    chat: cq(20, 9, 60, 38),
    font: 42.2,
    inDur: 0.8,
    outDur: 0.8,
  },
  // D: fixed 60 / 40 split, the chat slides in from the right (1.55 cqw); 0.9 s in, 0.6 s out.
  side: {
    product: product(2, 13, 58),
    productOpacity: 1,
    chat: cq(62, 6, 35, 44),
    font: 29.8,
    inDur: 0.9,
    outDur: 0.6,
  },
  // E: product slides right to 62 cqw (70%), the source card takes the left; 0.8 s in, 0.6 s out.
  copy: { product: product(34, 12, 62), productOpacity: 1, chat: null, font: 24, inDur: 0.8, outDur: 0.6 },
  // F: no product UI; the chat on the left (1.6 cqw), the other system on the right.
  systems: {
    product: { scale: 1 },
    productOpacity: 0,
    chat: cq(5, 6, 42, 44),
    font: 30.7,
    inDur: 0.5,
    outDur: 0.5,
  },
};

/** Where D's chat starts (off the right edge) and the source card of E (kit `.src`). */
export const SIDE_FROM: Rect = cq(100, 6, 35, 44);
export const COPY_SOURCE: Rect = cq(3, 15, 28, 22);
/** F's other system (kit `.api2`) and the line between them (kit `.cn`, 47 → 53 cqw at 28 cqw). */
export const SYSTEMS_OTHER: Rect = cq(53, 6, 42, 44);
export const SYSTEMS_LINK = { x0: 47 * CQW, x1: 53 * CQW, y: 28.07 * CQW } as const;

export interface ViewCue {
  view: ChatView;
  start: number;
  end: number;
}

export interface ChatLayout {
  /** The view in play (or moving in or out), null in picture in picture. */
  view: ChatView | null;
  /** 0 in picture in picture, 1 fully in the view. */
  k: number;
  /** Seconds since the view's cue started (for its own beats), 0 with no view. */
  since: number;
  product: Rect;
  productOpacity: number;
  /** The chat card's rect and text size, or null when no chat card shows. */
  chat: Rect | null;
  font: number;
  /** How visible the chat card is (it fades out in E and in at its PiP place). */
  chatOpacity: number;
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpRect = (a: Rect, b: Rect, k: number): Rect => ({
  x: lerp(a.x, b.x, k),
  y: lerp(a.y, b.y, k),
  w: lerp(a.w, b.w, k),
  h: lerp(a.h, b.h, k),
});

/** How far into a cue's view at t: moves in from its start, back out by its end. */
export function viewAmount(t: number, cue: ViewCue): number {
  const look = VIEW_LOOKS[cue.view];
  const span = Math.max(0.2, cue.end - cue.start);
  const inDur = Math.min(look.inDur, span / 2);
  const outDur = Math.min(look.outDur, span / 2);
  return segment(t, cue.start, inDur, ease.move) * (1 - segment(t, cue.end - outDur, outDur, ease.move));
}

/**
 * The layout at t: picture in picture (`pip`, the panel's current place) blended with the cue in
 * play. One view at a time; a later cue wins where two overlap.
 */
export function chatLayoutAt(
  t: number,
  cues: readonly ViewCue[],
  pip: Rect,
  card: Rect = DEFAULT_CARD,
): ChatLayout {
  const rest: ChatLayout = {
    view: null,
    k: 0,
    since: 0,
    product: card,
    productOpacity: 1,
    chat: pip,
    font: PIP.font,
    chatOpacity: 1,
  };
  const cue = [...cues].reverse().find((c) => t >= c.start && t <= c.end);
  if (!cue) return rest;
  const look = VIEW_LOOKS[cue.view];
  const k = viewAmount(t, cue);
  const from = cue.view === 'side' ? SIDE_FROM : pip;
  return {
    view: cue.view,
    k,
    since: t - cue.start,
    product: lerpRect(card, placeRect(look.product, card), k),
    productOpacity: lerp(1, look.productOpacity, k),
    chat: look.chat ? lerpRect(from, look.chat, k) : pip,
    font: look.chat ? lerp(PIP.font, look.font, k) : PIP.font,
    chatOpacity: look.chat ? 1 : 1 - k,
  };
}

/**
 * The layout as a transform after the camera: the card moves from where it is to `product`.
 * Returns the scale and offset that take a screen point at rest to its place in the view.
 */
export function productTransform(p: Rect, card: Rect = DEFAULT_CARD): { s: number; dx: number; dy: number } {
  const s = p.w / card.w;
  return { s, dx: p.x - card.x * s, dy: p.y - card.y * s };
}

// ---------------------------------------------------------------------------
// Picture in picture placement
// ---------------------------------------------------------------------------

/** The PiP slots in order of preference, inside the recording card's corners. */
export function pipSlots(card: Rect = DEFAULT_CARD): Rect[] {
  const { w, h, inset } = PIP;
  const l = card.x + inset;
  const r = card.x + card.w - inset - w;
  const top = card.y + inset;
  // Clear of the caption zone at the bottom of the frame (bottom 15%).
  const bottom = Math.min(card.y + card.h - inset - h, 1080 * 0.85 - 24 - h);
  return [
    { x: l, y: bottom, w, h },
    { x: r, y: bottom, w, h },
    { x: r, y: top, w, h },
    { x: l, y: top, w, h },
  ];
}

/** Something we need to show (a pointer's target, stage px) and when. */
export interface Attention {
  rect: Rect;
  start: number;
  end: number;
}

const overlaps = (a: Rect, b: Rect, pad = 24) =>
  a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

/** PiP glides 18 frames (move ease) and arrives just before the thing it would cover lands. */
export const PIP_MOVE = { dur: 0.6, lead: 0.2 } as const;

/**
 * Where the PiP sits over time: it starts in the first slot and stays still; when a target is
 * about to land under it, it moves to the first slot that covers nothing in play then.
 */
export function pipPlan(
  attention: readonly Attention[],
  card: Rect = DEFAULT_CARD,
): { at: number; slot: number }[] {
  const slots = pipSlots(card);
  const plan = [{ at: -Infinity, slot: 0 }];
  const sorted = [...attention].sort((a, b) => a.start - b.start);
  for (const a of sorted) {
    const cur = plan[plan.length - 1]!.slot;
    if (!overlaps(slots[cur]!, a.rect)) continue;
    // Everything in play while this target shows.
    const busy = sorted.filter((b) => b.start < a.end && b.end > a.start).map((b) => b.rect);
    const next = slots.findIndex((s) => !busy.some((r) => overlaps(s, r)));
    if (next < 0 || next === cur) continue;
    plan.push({ at: a.start - PIP_MOVE.lead - PIP_MOVE.dur, slot: next });
  }
  return plan;
}

/** The PiP rect at t from a plan. */
export function pipAt(
  t: number,
  plan: readonly { at: number; slot: number }[],
  card: Rect = DEFAULT_CARD,
): Rect {
  const slots = pipSlots(card);
  let r = slots[plan[0]?.slot ?? 0]!;
  for (let i = 1; i < plan.length; i++) {
    const k = segment(t, plan[i]!.at, PIP_MOVE.dur, ease.move);
    if (k <= 0) break;
    r = lerpRect(r, slots[plan[i]!.slot]!, k);
  }
  return r;
}

/** The chat layout for overlays (the stage host provides it; PiP at rest without one). */
export const ChatLayoutContext = createContext<ChatLayout | null>(null);
export function useChatLayout(): ChatLayout {
  return useContext(ChatLayoutContext) ?? chatLayoutAt(0, [], pipSlots()[0]!);
}
