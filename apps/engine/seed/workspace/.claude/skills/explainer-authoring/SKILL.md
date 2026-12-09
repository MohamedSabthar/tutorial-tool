---
name: explainer-authoring
description: How to write and place animated explainer scenes (full-frame motion graphics with their own narration, inserted between recorded steps) - reuse first, SceneFrame, beats tied to the narration, the built-in scenes, recorded frames, and checking the result. Read before creating or editing anything under scenes/ or projects/*/scenes/, or adding an explainer scene to the timeline.
---

# Explainer scenes

An explainer is a full-frame scene in the timeline between recorded parts (`kind: "explainer"`
scenes). It has a component, props, narration lines and beats. Its length follows its narration
(`duration: "auto"`): estimated from the text until it is voiced, then from the voice-over.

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
  SceneFrame,
  sceneType,
  tween,
  useBeat,
  useOverlayTime,
  type OverlayMeta,
  type OverlayProps,
} from '@studio/overlay-sdk';

const Props = z.object({ path: z.string().default('/greeting') });
type Props = z.infer<typeof Props>;

export const meta: OverlayMeta = {
  name: 'PathAnatomy',
  kind: 'scene',
  description: 'Splits a URL into listener, base path and resource, one part per beat',
  props: Props,
  beats: ['host', 'base', 'resource'],
};

export default function PathAnatomy({ props }: OverlayProps<Props>) {
  const { t } = useOverlayTime();
  const beat = useBeat();
  return (
    <SceneFrame theme="choreo-dark" eyebrow="HTTP services">
      <div style={{ fontSize: sceneType.title, opacity: tween(t, 0, 0.5) }}>{props.path}</div>
      {beat.reached('base') && (
        <div style={{ opacity: tween(t, beat.at('base'), beat.at('base') + 0.4) }}>…</div>
      )}
    </SceneFrame>
  );
}
```

- `<SceneFrame theme="choreo-dark" | "choreo-light">` draws the backdrop, the orange edge accent,
  the Choreo Labs logo in the footer and an 84 px safe area (the old `wso2-dark` / `wso2-light`
  names still load); lay content out inside it. `sceneType` is the type scale
  (display 76, title 56, heading 40, body 30, caption 22); `scenePalette(theme)` its colours.
- `tween(t, a, b)` is an eased 0..1 between two times, for styles computed from time.
- `<RecordingFrame time={takeSeconds} style={...} />` (or `useRecordingFrame(time)` for a three.js
  texture) brings a recorded frame into the scene, e.g. the product screen shrinking into a box.
- Same determinism rules as overlays: no clocks, randomness, timers, network or CSS animation.
- Imports: as for overlays, plus `@studio/scenes-core` (the built-ins).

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
   module contract above, inside `SceneFrame`, using `sceneType`, `scenePalette` and the Look
   below. Keep it a pure function of time.
5. **Check it** with `check_scene` after every change and fix what the frames show: overlapping
   text, anything outside the safe area, a beat where nothing changes, more than ~12 words on
   screen.

Where to put it:

- A single tutorial: `projects/<slug>/scenes/<Name>.tsx`.
- A series part: a scene the whole series can use (e.g. a "what we've built so far" diagram that
  gains a box in each part) goes in `series/<series>/scenes/<Name>.tsx`, with props for what
  changes between parts. Later parts reuse it (`series:<Name>` in `list_scenes`) with their own
  props instead of drawing a new one. A scene for this part only goes in the project.
- A scene good enough for other tutorials is promoted to the library from the Studio; don't copy
  it into `scenes/` yourself.

## Look

Follow choreolabs.com (about 80%): `SceneFrame` already paints flat midnight with a faint dot grid
and a soft blue glow; don't add your own backdrop or line grids.

- **Headings:** `<SceneRule />` (short orange bar) then the title in `sceneTitleStyle` (Sora 600,
  −0.04em, tight leading). No trailing full stop. Small labels use `sceneEyebrowStyle` (uppercase).
- **Cards and diagram nodes:** `p.node` fill, 1–1.5 px `p.line` / `p.nodeLine` hairline, radius 18,
  a small blue status dot. A lit card or row: `background: \`${p.litFill}, ${p.node}\``, border
  `p.litLine`. Numbers (`01`, `02`) in Sora 600, `p.number`, no pill.
- **Colour roles:** blue (`p.accent`, `p.number`) for structure and what's been covered; orange
  (`p.signal`, `p.signalGlow`) only for what's happening right now: the current node, the moving
  request, the active path. Body text `p.muted`, labels `p.dim`. Wires `p.wire`, 1.5 px.
- **Use orange here and there, as choreolabs.com does** (not only for the moving dot): the card
  the narration is on gets the blue lit fill plus `border: 1.5px solid ${p.nowBorder}` and
  `boxShadow: p.nowShadow` (orange edge and under-glow); the path already travelled is orange; a
  progress axis or connector is orange up to the current step; column grids get small orange
  corner ticks; the closing result is an orange pill (`p.resultFill`, text `p.resultInk`).
- Sentence case, one idea per beat, no more than ~12 words on screen per beat.
- Use `ChoreoLogo` / `ChoreoMark` from the SDK for the logo; never type the company name as a logo.
