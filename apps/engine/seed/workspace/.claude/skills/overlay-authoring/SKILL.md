---
name: overlay-authoring
description: How to write an overlay component (React, optional GSAP or React Three Fiber) for Tutorial Studio - reuse-first, the module contract, SDK hooks, determinism rules, and the Choreo Labs demo-video identity (ground colours, eases, text motion, sizes, margins). Read before creating or editing any file under overlays/ or projects/*/overlays/.
---

# Writing overlay components

Overlays are React components rendered on top of the recording (and through the same camera,
so they stay attached during zooms). The timeline holds instances: a component reference, a
time range, an optional anchor (a step's target) and props.

## Reuse first

1. `list_overlays` shows core, workspace and project components with their prop schemas. The
   identity skill's `reference/components.md` maps every animation in marketing's kit to the
   built-in that draws it (pointers, callouts, step pins, chat views, name card…).
2. Prefer a core overlay with different props, then a workspace one. Write a new component only
   when none fits. New components go in `projects/<slug>/overlays/<Name>.tsx`; the retrospective
   may promote good ones to the shared `overlays/` library.
3. Add instances with `apply_timeline_patch`, never by editing `tutorial.json`.

## Module contract

```tsx
import { z } from 'zod';
import {
  DomLayer,
  ease,
  MotionText,
  px,
  segment,
  useAnchor,
  useGround,
  useOverlayTime,
  videoTheme,
  type OverlayMeta,
  type OverlayProps,
} from '@studio/overlay-sdk';

const Props = z.object({
  /** Four words at most. */
  title: z.string().default('Port 9090'),
});
type Props = z.infer<typeof Props>;

export const meta: OverlayMeta = {
  name: 'StepBadge',
  description: 'A label that rises in beside the step target', // shown in the library
  props: Props, // validates instances and drives the inspector form
  defaultDuration: 3,
};

export default function StepBadge({ props }: OverlayProps<Props>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround(); // the video's ground: Mist (light) or Blackout (dark)
  const anchor = useAnchor(); // target box in stage px, or null when not anchored
  if (!anchor) return null;
  const pi = segment(t, 0, 0.5); // enter ease by default
  const po = segment(t, duration - 0.38, 0.38, ease.exit); // ends exactly at `duration`
  return (
    <DomLayer follow>
      <div
        style={{
          position: 'absolute',
          left: px(anchor.x + anchor.w + 16),
          top: px(anchor.y),
          padding: 20,
          borderRadius: 19,
          background: colors.card,
          boxShadow: `0 19px 50px ${colors.shadow}`,
          opacity: pi * (1 - po),
          transform: `translateY(${px((1 - pi) * 10)}px)`,
          fontFamily: videoTheme.font.sans,
        }}
      >
        <MotionText t={t} lines={[props.title]} mode="line" at={0.15} outAt={duration - 0.38}
          style={{ fontSize: 30, fontWeight: 600, color: colors.ink }} />
      </div>
    </DomLayer>
  );
}
```

- File name = component name, PascalCase: `StepBadge.tsx` → `project:StepBadge`.
- Allowed imports: `react`, `react-dom`, `zod`, `gsap`, `three`, `@react-three/fiber`,
  `@studio/overlay-sdk`, `@studio/overlays-core`, `@studio/stage`, `@studio/core`, and relative files.
  Anything else fails to load.
- Give every prop a default where a sensible one exists, so the inspector can add the overlay.

## SDK

| Import | Use |
| --- | --- |
| `useOverlayTime()` | `{ t, progress, duration, global }`: seconds into the instance, 0..1, its length, tutorial time |
| `useAnchor()` | The anchored step target as `{ x, y, w, h }` in stage px (null if unanchored) |
| `useGround()` | `{ ground, colors }`: `ground`, `card`, `ink`, `muted`, `line`, `accent` (Cobalt), `soft`, `shadow` for the video's ground. Never hard-code colours |
| `segment(t, at, dur, ease?)` | Eased progress 0 → 1 of a move from `at` lasting `dur` (enter ease unless given) |
| `ease.enter` / `.exit` / `.move` / `.settle` | The kit's four eases as functions (GSAP takes them too: `ease: ease.enter`) |
| `MotionText` | The kit's text motion: `mode` `line` (push), `blur`, `word` (word by word), `soft` (rise) |
| `fitTitle(text)` | Title size from the 142 / 120 / 96 ladder, balanced lines, no lone last word |
| `layout`, `POINTER`, `CAPTION`, `RECORDING_CARD` | Margins, gaps and padding; pointer timings; caption box; the recording card |
| `px(v)` | Whole pixels: every final position and size |
| `<DomLayer follow>` | Absolutely positioned DOM over the stage. `follow` moves with the camera (zooms) |
| `<ThreeLayer>` | R3F content in the shared scene. Use `useStageToScene()` to place it |
| `useStageSize()`, `useCamera()`, `useRecording()` | Stage size (1920×1080), camera state, recorded events |
| `videoTheme` | Sora, the weights (400 and 600), tracking, `onAccent` (text on Cobalt) |
| `useGsap((tl) => …, deps)` | Optional: a paused GSAP timeline the stage seeks to `t`; use the kit eases in it |

`theme` (midnight, orange, GSAP ease names) is the old look, kept so saved overlays still load.
Don't use it in new work.

## Determinism (required)

Export renders frames one at a time in a headless browser, so a component must look the same
every time it is drawn at the same `t`:

- Animate only with values computed from `useOverlayTime()` (`segment`, `MotionText`), or through `useGsap`.
- No CSS transitions or animations, no `setTimeout`/`setInterval`, no `requestAnimationFrame`.
- No `Math.random()` (derive variation from props or the instance id), no `Date.now()`.
- No network requests or external assets; Sora is bundled (`videoTheme.font.sans`).

## Tokens only (required)

Every video, by anyone, uses the same values, so components never type their own:

- Colours from the ground (`useGround().colors`) or `videoTheme`: no hex, `rgb()` or `hsl()`.
- Fonts from `videoTheme.font.sans` (Sora) or `.mono` (code only), or `MotionText` / `SceneFrame`.
- Eases from `ease.*` (or `cssEase(name)`): no GSAP ease names, no `cubic-bezier`.
- Spacing from `layout`: `pad` 20 in every box, `gap.box` 32, `gap.heading` 32, `gap.row` 12,
  `gap.line` 50, `margin` 134, `safeY` 54 (chips 13/27, the highlight box 10). Nothing else.

The check lints these with the determinism rules; `eslint-disable` comments don't switch them off.

## Check your work (required)

After writing or editing a component, run `check_overlay({"file": "overlays/<Name>.tsx"})` (paths
are relative to the project, or `overlays/…` at the workspace root for shared ones). It:

1. type-checks the file, lints it for the determinism and tokens-only rules above, and bundles it,
2. renders it in the tutorial (its first instance, or a test instance with default props on the
   first step) at its start, 25%, 50%, 75%, end and just after, with the recording and camera,
3. renders one moment twice to prove the frame depends only on time and props,
4. measures the rendered text against the identity's checklist (see below),

and returns the problems plus a contact sheet. Look at the sheet: is it beside its anchor and not
covering it, readable, inside the frame at every zoom, entering and leaving cleanly? Fix every
problem and run it again until it passes. `times` checks specific output times; `instanceId` picks
an instance. `capture_frame` shows the recording only; `check_overlay` shows the composited frame.

## Motion and look (the demo-video identity)

Read the `choreo-labs-demo-video-identity` skill before designing anything: its SKILL.md holds
the rules, `reference/tokens.json` the exact values, `reference/components.md` the built-ins.
The short version for overlays:

- **Colours** from `useGround().colors` only. Cobalt (`accent`) marks what matters; white text
  (`videoTheme.onAccent`) on a Cobalt fill, ink on cards. Signal orange is never text and never a
  fill: at most one small dot or rule in a frame.
- **Type:** Sora 400 for text, 600 for titles and stressed words, nothing bolder. Sentence case.
  **Nothing under 24 px** on the 1920×1080 stage; body 28–34 px.
- **Words:** a callout or label is four words at most. Explain in the voice-over, not on screen.
- **Space:** 134 px side margins (7%), 54 px top and bottom, 20 px padding in boxes, gaps of
  32 / 32 / 12. The bottom 15% (162 px) is the caption zone: keep everything else out of it.
- **Motion:** things arrive on `ease.enter`, leave on `ease.exit` (faster, ending exactly at
  `duration`), camera and layout moves use `ease.move`. `ease.settle` (the only overshoot) is for
  dot numerals and step pins. No pop, bounce, spin or drift; every move ends exactly on its
  final whole-pixel value.
- **Text motion:** use `MotionText` (line push 0.5 s, line + blur 0.55 s, word by word 0.6 s,
  soft rise 0.7 s) rather than fading text in by hand.
- **Surfaces:** a card is `colors.card` with radius 19 and one soft shadow
  (`0 19px 50px ${colors.shadow}`). No gradients, glows, glass or second shadows.
- **Pointing:** one pointer per target at a time. Inside a zoom the click ring is the only marker.
  Don't cover the element the step is about: place labels beside the anchor, on its empty side.

`check_overlay` measures the rendered text and reports these as `guideline` problems (size,
orange text, caption zone, frame edge, two pointers on a target, callouts over four words).
