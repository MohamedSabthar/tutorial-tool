# The kit's animations in the Studio

Every tile in marketing's demo-video kit, with the built-in component that draws it and the
props you set. Built-ins already follow the identity (ground, eases, timings, sizes): use them
before writing your own, and copy their values from `tokens.json` when you do write your own.

SKILL.md is marketing's file as issued. In the Studio, `reference/delivery.md` and `assets/`
aren't here: the export covers delivery, Sora is bundled, and the logo, intro and outro are
drawn by `ChoreoLogo` / `ChoreoMark`, `core:Intro` and `core:Outro` (never type the company
name as a logo).

Ids are timeline component ids. Overlays go in `overlays` with `apply_timeline_patch`;
explainer scenes with `insert_explainer` / `set_explainer`; transitions in `transitions`.

## Foundations

| Kit tile                                   | In the Studio                                                                      | Notes                                                                                                                                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ground: Mist or Blackout                   | timeline `look.ground` (`"mist"` default, `"blackout"`)                            | One ground for the whole video. Every built-in reads it; read it in your own components with `useGround()`.                                                             |
| Text motion: line, line + blur, word, soft | `MotionText` (`@studio/overlay-sdk`) with `mode` `line` / `blur` / `word` / `soft` | Line push for UI-ish labels, line + blur for headlines, word by word for short titles, soft rise for a single quiet line. `textSettledAt` tells you when it has landed. |
| Title sizes                                | `fitTitle(text)`                                                                   | 142 / 120 / 96 px ladder, 62% measure, balanced breaks, no lone last word.                                                                                              |
| Captions                                   | `core:Captions` (added automatically)                                              | One line, ≤ 42 characters, Sora 34 px on a chip, 33 px from the bottom. The bottom 15% is theirs: keep everything else out.                                             |
| Name card                                  | `core:NameCard` `{name, designation, company}`                                     | Lower third above the caption zone; each line arrives in turn.                                                                                                          |

## Open and close

The Studio adds the intro (the brand reveal) and the closing (end card or outro). Every video
opens with the part title right after the intro, and series parts after the first may add So far:
put them in with the `series_card` tool, which fills in their props from the series. Never build
your own title, recap or closing card, and never use a section card (`core:TitleCard`) as the
video's title or a part label: the brand check fails both.

| Kit tile                      | Component          | Props                                                                             |
| ----------------------------- | ------------------ | --------------------------------------------------------------------------------- |
| Logo intro                    | `core:Intro`       | none (4.2 s, no text)                                                             |
| Part title                    | `core:PartTitle`   | `series`, `title`, `part` (dot-matrix numeral)                                    |
| So far / So far · long series | `core:SoFar`       | `done[]`, `current`, `line`, `part` (from part 5 it scrolls and fades 100/55/25%) |
| Section card                  | `core:SectionCard` | `text`: a few words, word by word, centred                                        |
| End card                      | `core:EndCard`     | `title`, `part`, `link` (NEXT · PART)                                             |
| Logo outro                    | `core:Outro`       | none (4.4 s; the last part ends on it)                                            |

## Explain (explainer scenes)

Ten patterns, each a built-in scene that times its beats to the narration. Use one as it is
when it fits; when the idea needs its own picture, write a scene with the same parts
(`SceneFrame`, `DiagramBox`, `DiagramLine`, `MotionText`; see the explainer-authoring skill).

| Kit tile             | Component             | Props                                       | Use it for                                         |
| -------------------- | --------------------- | ------------------------------------------- | -------------------------------------------------- |
| Short explainer      | `core:ShortExplainer` | `headline`, `parts[]` (2–4 names), `arrow`  | One idea in a line and a few boxes.                |
| How it fits together | `core:HowItFits`      | `question`, `agent`, `parts[]`              | Where the thing you build sits among the others.   |
| A part switches on   | `core:PartSwitchesOn` | `parts[]`, `part`, `from`, `to`             | One part of a known system becoming active.        |
| Chat with memory     | `core:ChatMemory`     | `question`, `memory`, `answer`, `tool`      | What the agent remembers between turns.            |
| API to tools         | `core:ApiToTools`     | `headings`, `rows[]`, `match`               | Endpoints becoming agent tools.                    |
| Before and after     | `core:BeforeAfter`    | `question`, `before`, `after`               | A change in behaviour.                             |
| Table, row by row    | `core:TableRows`      | `title`, `columns[]`, `rows[]`, `highlight` | Data the viewer reads a row at a time.             |
| Pick and explain     | `core:PickExplain`    | `options[]`, `picks[]`                      | Choosing between options, one explained at a time. |
| Code, close up       | `core:CodeCloseUp`    | `code`, `focus`, `call`                     | One line of code that matters.                     |
| The agent at work    | `core:AgentAtWork`    | `question`, `agent`, `tools[]`, `answer`    | The agent calling tools to answer.                 |

## On the recording

| Kit tile                         | Component                                                               | Props                                                      | Rule                                                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Recording on a ground            | the recording card (automatic)                                          | none                                                       | Starts full screen, settles into the card at the first step.                                                             |
| Click                            | `core:ClickRipple` (automatic on clicks)                                | `color`, `length`                                          | Light Cobalt ring spreads out, 0.6 s. The cursor stays as it is.                                                         |
| Typing                           | recorded typing at a steady speed                                       | none                                                       | Don't speed typing up unevenly.                                                                                          |
| Zoom in here                     | `core:Zoom` (anchored)                                                  | `zoom` (1.9), `ease`                                       | One target. Inside it, the click ring is the only marker.                                                                |
| Point out · A · Arrow            | `core:Arrow` (anchored)                                                 | `from` (the empty side), `label`, `color`                  | Slides in 0.5 s.                                                                                                         |
| Point out · B · Highlight box    | `core:Box` (anchored)                                                   | `padding`, `width`                                         | Draws in 6 frames, 8% fill, same padding all round.                                                                      |
| Add a callout                    | `core:Callout` (anchored)                                               | `title`, `text`, `step`, `side`                            | Four words at most in all.                                                                                               |
| Focus                            | `core:Highlight` (anchored)                                             | `dim`, `padding`                                           | Everything else steps back in 12 frames.                                                                                 |
| Hide something                   | `core:Blur` (anchored)                                                  | `amount`, `padding`, `tag`                                 | Keys, tokens, emails, anything private.                                                                                  |
| Step pins · A · Map pins on top  | `core:StepPin` (anchored)                                               | `n`                                                        | Pops in 0.42 s, 0.6 s apart, on top of the target.                                                                       |
| Hold this frame                  | `freeze_frame(at, 2)`                                                   | none                                                       | Off by default: the user turns on "Freeze zoom" in the editor; then a hold of 1 s or more eases in 4% from the middle.   |
| 2× badge                         | `core:FastForward` (automatic on fast stretches)                        | `rate`, `place`, `show`                                    | Top-right corner of the card by default; `place: "canvas"` for the kit spot. `show: false` hides it and keeps the speed. |
| Cut a part out                   | `core:Cut` (automatic at cuts)                                          | none                                                       | Dip, 4 frames.                                                                                                           |
| Skipped label                    | `core:Skip`                                                             | `seconds`, `place`, `show`                                 | Says how long was skipped. Top-right corner of the card by default.                                                      |
| Picture in picture               | `core:ChatPanel`                                                        | `messages[]`: `{from: "user" \| "agent", text, at, tool?}` | The chat in a corner; it moves before a pointer lands under it.                                                          |
| Chat view · A · Expand to split  | `core:ChatView` `{view: "split"}`                                       |                                                            | The chat and the product side by side, 50/50.                                                                            |
| Chat view · B · Swap places      | `core:ChatView` `{view: "swap"}`                                        |                                                            | The chat is the subject; the product shrinks to the side.                                                                |
| Chat view · C · Bring to front   | `core:ChatView` `{view: "front"}`                                       |                                                            | The chat over the product at 22%.                                                                                        |
| Chat view · D · Side by side     | `core:ChatView` `{view: "side"}`                                        |                                                            | 60/40, the product larger.                                                                                               |
| Chat view · E · Copy from source | `core:ChatView` `{view: "copy", source: {title, rows[], pick, secret}}` |                                                            | A value travels from its source into the field; secrets blur on landing.                                                 |
| Chat view · F · Two systems      | `core:ChatView` `{view: "systems", system: {title, request, response}}` |                                                            | Two systems talking, no product UI.                                                                                      |

Text labels and keys: `core:TextLabel` `{text, x, y, tone: "card" | "ink" | "accent"}` and
`core:Keystroke` `{keys[]}`.

## Transitions

| Kit tile                                            | Component                                        | When                                               |
| --------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------- |
| Brand wipe                                          | `core:BrandWipe`                                 | Into a new part of the series.                     |
| Transition · A · Match cut / Explainer to recording | `core:MatchCut`                                  | The explainer and the product show the same thing. |
| Transition · B · Push                               | `core:Push`                                      | Routine switches mid-video (the default).          |
| Transition · C · Rise up / left / right             | `core:RiseUp`, `core:RiseLeft`, `core:RiseRight` | A calm switch; going back a step; moving on.       |

None between two recordings: cut.

## What the checks enforce

`check_overlay`, `check_scene` and `check_video` measure the rendered text of every frame they
render and report, as `guideline` problems:

- text under 24 px;
- orange text (signal orange is a small dot or rule only);
- text in the caption zone (the bottom 15%), except the captions;
- in explainers, text outside the 7% side margins or within 5% of the top;
- two pointers on one target at the same time;
- callouts of more than four words;
- a video that doesn't end on the end card or the outro (`check_video`).

Fix every one before you hand over.
