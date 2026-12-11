---
name: explainer-authoring
description: How to write and place animated explainer scenes (full-frame motion graphics with their own narration, inserted between recorded steps) - relevant, relatable motion graphics, reuse first, the ten built-in patterns, beats tied to the narration, the diagram kit, the demo-video identity's look, recorded frames, and checking the result. Read before creating or editing anything under scenes/ or projects/*/scenes/, or adding an explainer scene to the timeline.
---

# Explainer scenes

An explainer is a full-frame scene in the timeline between recorded parts (`kind: "explainer"`
scenes). It has a component, props, narration lines and beats. Its length follows its narration
(`duration: "auto"`): estimated from the text until it is voiced, then from the voice-over.

## Motion graphics: relevant and relatable (always)

Every explainer is a good motion graphic, designed or built-in. The idea is **shown happening**:
things travel, connect, fill, split, switch on, as the voice says them. It is never a slide:
no headline with bullets, no wall of boxes that just fade in, no text standing in for a picture.

- **Relevant.** Draw this tutorial's own things: its agent, services, tools and records by
  their real names, the real question, request and response, values from the recording. Each
  beat's motion shows exactly what its narration line says, at that moment. Nothing decorative,
  nothing the voice doesn't mention.
- **Relatable.** Give the idea a picture the viewer already knows: a request as a message that
  travels and comes back, memory as notes the agent keeps, a queue as a line that moves, a
  tool call as a hand-off, an approval as a gate that opens. Where it helps, use the familiar
  shape of the product (`RecordingFrame`, or a simplified piece of its UI) so the explainer
  connects to what the viewer sees next in the recording.
- **The motion is the explanation.** Pick the move that carries the meaning (travel for a call,
  fill for a count, split for parsing, merge for combining, light up for "this one", switch for
  a state change) and let one thing change per beat. Build part by part; the whole picture
  arrives last.
- **Within the identity.** Calm and purposeful: the kit's eases, Cobalt for what matters,
  flat ground, nothing idle moving, no bounce or spin, nothing under 24 px.
- **Test it muted.** With the sound off, the motion alone should still tell the idea. If a
  beat would work as a still slide, redesign that beat. If it only works with a long label,
  find a better picture.

## Designed or built-in

The brief's Constraints say which (Explainers): **designed** (the default) or **built-in looks**.
With built-in looks, reuse first (below). With designed, see "Designed scenes": every explainer
is a new scene file, and the built-ins below are only parts you may use inside it.

## Reuse first (built-in looks)

1. `list_scenes` shows built-in (`core:`), workspace and project scenes with their prop schemas.
2. Built-ins cover most needs with props alone. They are the demo-video identity's ten scene
   patterns; each builds part by part with the voice (one beat per narration line):
   - `core:ShortExplainer`: one idea before a step: a `headline`, then two to four `parts`
     linked in a row (`arrow` only when direction means something).
   - `core:HowItFits`: the `question`, the `agent`, then each of its `parts` on its own line.
   - `core:PartSwitchesOn`: one of the `parts` changes state (`from` → `to`); the rest dim.
   - `core:ChatMemory`: a typed `question`, the agent's `memory` chips, a streamed `answer`; a
     `tool` chip only when the voice names the tool.
   - `core:ApiToTools`: an API spec becomes a connector and each action a tool (`rows`), one
     column per beat, then the `match` row lights up across all three.
   - `core:BeforeAfter`: the same `question` with the `before` and `after` answers; the camera
     takes the eye to one thing at a time. No before/after labels.
   - `core:TableRows`: a `title` and a table whose rows build in order, then the `highlight` row.
   - `core:PickExplain`: a menu of `options` (label and a short answer); the pointer moves to
     each of `picks`, one per beat, and the answer changes.
   - `core:CodeCloseUp`: `code` large; one `focus` line bright per beat, then one `call` typed.
   - `core:AgentAtWork`: the `question` reaches the `agent`, it fans out to its `tools` (each
     ticks off), then the `answer` travels back.
   Retired built-ins (BlueprintFlow, CardDeck, CodeTrace, BlueprintDive and their looks) still
   open, as their nearest pattern; don't use them in new scenes.
3. Write `projects/<slug>/scenes/<Name>.tsx` only when none fits. A thin wrapper around a
   built-in with tutorial-specific props is often enough (e.g. `HrAgentReach` = `HowItFits` with
   the tutorial's parts).

## Beats: animate on the narration, not on seconds

- Declare the beat names in `meta.beats` (in order). By default beat i fires when narration
  line i starts, so write one narration line per beat.
- A scene in the timeline may override cues in `beats`: `{"id": "match", "at": "word:matches"}`
  (a narration word), `"vo:2"` (line 2) or a number of seconds.
- In the component: `useBeat()` gives `{ current, index, progress, since, at(id), reached(id) }`;
  `useGsap((tl, { beatAt, wordAt }) => tl.from('.x', {...}, beatAt('listener')))` places tweens at beats.
- Never hard-code times for things the narration talks about: when the narration is edited or
  re-voiced, beats move and the animation follows.

## Module contract

```tsx
import { z } from 'zod';
import {
  DiagramBox,
  DiagramLine,
  DiagramLines,
  route,
  useBeat,
  type OverlayMeta,
  type OverlayProps,
} from '@studio/overlay-sdk';
import { AREA, Frame, Headline, spread, useExplainer } from '@studio/scenes-core';

const Props = z.object({
  headline: z.string().default('A request finds its resource'),
  stops: z.array(z.string()).default(['Listener', 'Service', 'Resource']),
});
type Props = z.infer<typeof Props>;

export const meta: OverlayMeta = {
  name: 'RequestPath',
  kind: 'scene',
  description: 'A request travels listener → service → resource, one stop per beat',
  props: Props,
  beats: ['idea', 'listener', 'service', 'resource'],
};

export default function RequestPath({ props }: OverlayProps<Props>) {
  const n = props.stops.length;
  const { t, step } = useExplainer(n + 1); // step(k): beat k's time (or k/n of the scene)
  const beat = useBeat();
  const w = 360;
  const h = 120;
  const xs = spread(n, w);
  const y = (AREA.top + AREA.bottom) / 2;
  const boxes = xs.map((x) => ({ x, y, w, h }));
  return (
    <Frame>
      <Headline text={props.headline} t={t} at={step(0)} />
      <DiagramLines>
        {boxes.slice(1).map((b, i) => (
          <DiagramLine key={i} points={route(boxes[i]!, b)} t={t} at={step(i + 1) + 0.3} arrow />
        ))}
      </DiagramLines>
      {boxes.map((b, i) => (
        <DiagramBox key={i} rect={b} label={props.stops[i]} t={t} at={step(i + 1)}
          lit={beat.index === i + 1 ? 1 : 0} />
      ))}
    </Frame>
  );
}
```

- `Frame` is the scene's root: full frame, Sora, ink on the video's ground (the stage paints the
  ground: Mist or Blackout, one for the whole video). `<SceneFrame>` without a `theme` does the
  same and lays its children out inside the 7% margins.
- `AREA` is where content goes: inside the 134 px margins, below the headline, above the
  caption zone. `spread(n, w)` and `stack(n, h, cy, gap)` place boxes evenly in it.
- `Headline` states the idea in the shortest sentence (top left, line + blur, `fitTitle`).
- `useExplainer(n)` gives `{ t, duration, colors, step }`; `useBeat()` gives
  `{ current, index, progress, since, at(id), reached(id) }`.
- `typed(text, t, at, end)` and `streamed(text, t, at, end)` type a line or stream a reply,
  finishing by `end`.
- `<RecordingFrame time={takeSeconds} style={...} />` (or `useRecordingFrame(time)` for a three.js
  texture) brings a recorded frame into the scene, e.g. the product screen shrinking into a box.
- Same determinism rules as overlays: no clocks, randomness, timers, network or CSS animation.
- Imports: as for overlays, plus `@studio/scenes-core` (the built-ins and the pieces above).

### The diagram kit (`@studio/overlay-sdk`)

| Piece | What it draws |
| --- | --- |
| `DiagramBox({rect, label, t, at, lit, dim})` | A box with a name only (20 px padding), rising in when its line arrives; `lit` 0..1 lights it (solid Cobalt, white text, the chat-bubble blue), `dim` steps it back; `boxColors(colors, lit)` gives the same colours to your own boxes |
| `route(a, b, {turnX, turnY, offset})` | Points for a straight line between two boxes: horizontal and vertical runs with rounded corners, touching both edges |
| `DiagramLine({points, t, at, arrow, live, pulse})` | The line drawing in (12 frames); the arrowhead is drawn with it; `live: [from, to]` runs dashes only while active; `pulse` sends a dot along it |
| `DiagramLines` | The SVG layer the lines go in (put it before the boxes) |
| `cameraAt(t, keys)` | A camera focus move over the diagram: `[{at, x, y, zoom}]` on the move ease |

Rules from the kit: lines are straight (horizontal or vertical) with rounded corners; two-way
is two parallel lines (`offset`), never a double-headed arrow; lines that share a source share
a trunk; nothing floats: a box appears when its line reaches it.

## Designed scenes

Design the explainer for what it explains in this tutorial, like a motion designer would:
start from the idea, not from a template.

1. **The idea in one sentence**, then what changes on screen on each beat. Every beat shows one
   thing appearing, moving or lighting up, tied to its narration line.
2. **Draw this tutorial's own things**: its service, resource, connection and record names, the
   real request and response, the shape of the flow. Labels on a generic template aren't a
   design.
3. **Pick a visual form that fits the idea**: a request travelling through stops, a diagram that
   grows, a record splitting into fields, a before/after, a stack of layers, code next to what it
   does. Use built-ins (`@studio/scenes-core`) and `RecordingFrame` as parts where they help.
4. **Write it** as `<Name>.tsx` (PascalCase, named after the idea, e.g. `ContactMapping`) with the
   module contract above: `Frame`, `Headline`, the diagram kit, `MotionText`, and the Look
   below. Plan each beat against the identity skill (which of its ten patterns it is closest to,
   which text motion, which ease). Keep it a pure function of time, and use tokens only
   (colours, fonts, eases and spacing from the SDK; see "Tokens only" in overlay-authoring):
   `check_scene` lints them.
5. **Check it** with `check_scene` after every change and fix every problem, including the
   `guideline` ones: the brand check measures every frame of the scene (text under 24 px,
   orange text or fills, fonts and weights, colours off the palette, the ground, outside the
   margins, in the caption zone, text spilling or cut off, text that drifts or rests on half
   pixels; the user's Brand check panel shows the same list),
   and what the frames show: overlapping text, a beat where nothing changes, more than ~12 words
   on screen.
6. **Review it before you finish** (every explainer, designed or built-in):
   `check_scene({sceneId, frames: "all"})` sends every frame at full size. Look at each one
   against the identity checklist and fix what you find, and only that (don't redesign what
   works):
   - text that overflows or is cut off, shortened with "…", touching a border, or sitting on
     other text (the check also measures these: `spills out of its box`, `touches its box's
     border`, `cut off`, `overlaps`);
   - things that should line up and don't: box edges and centres, equal gaps and padding, a
     row or column that drifts, lines that miss a box edge or end short of it;
   - the 7% margins, the 54 px top, the caption zone; nothing under 24 px; no orange text;
   - each beat's frame showing what the storyboard says, one change at a time, as a motion
     graphic with this tutorial's names and a relatable picture, not a slide of text.
   Then review again. `explainer_done` refuses until the scene as it is now has passed a full
   review; if something truly can't be fixed, finish with `unresolved` saying what and why.

Where to put it:

- A single tutorial: `projects/<slug>/scenes/<Name>.tsx`.
- A series part: a scene the whole series can use (e.g. a "what we've built so far" diagram that
  gains a box in each part) goes in `series/<series>/scenes/<Name>.tsx`, with props for what
  changes between parts. Later parts reuse it (`series:<Name>` in `list_scenes`) with their own
  props instead of drawing a new one. A scene for this part only goes in the project.
- A scene good enough for other tutorials is promoted to the library from the Studio; don't copy
  it into `scenes/` yourself.

## Look (the demo-video identity)

Read the `choreo-labs-demo-video-identity` skill first: SKILL.md for the rules,
`reference/tokens.json` for exact values, `reference/components.md` for the built-ins. For
explainers that means:

- **Flat ground:** the video's Mist or Blackout, nothing else behind the content: no dot grid,
  glow, gradient, texture or frame. No eyebrow, footer or logo in an explainer.
- **Colours** from `useGround().colors`: boxes `card` with a `line` edge, text `ink` and
  `muted`. What the narration is on is the kit's chat-bubble blue: a solid `accent` (Cobalt)
  fill with `videoTheme.onAccent` (white) text, as `DiagramBox` `lit` and `boxColors(colors,
  true)` draw it; lines and small marks in `accent`. Signal orange is never text or a fill: at
  most one small dot or rule in a frame.
- **Type:** Sora 400 and 600, sentence case, no full stop on a headline. Headline 88 px or the
  `fitTitle` ladder; box names 30–40 px; **nothing under 24 px**.
- **Space:** 134 px side margins, 54 px top, 20 px padding in boxes, gaps of 32 / 32 / 12. Keep
  the bottom 15% (from y 918) free for the captions.
- **Motion:** arrive on `ease.enter`, leave on `ease.exit`, camera moves on `ease.move`; text with
  `MotionText` (line + blur for headlines, word by word for a short title, line push for
  labels). No pop, bounce, spin or drift; every move ends on whole pixels.
- **One idea per beat**, one thing changing at a time, no more than ~12 words on screen per beat.
- Use `ChoreoLogo` / `ChoreoMark` from the SDK for the logo; never type the company name as a logo.

The old look's helpers (`SceneRule`, `sceneEyebrowStyle`, `scenePalette().signal`, orange
`nowBorder`) are kept so older scenes still load. Don't use them in new scenes.
