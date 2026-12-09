---
name: "choreo-labs-demo-video-identity"
description: "Choreo Labs motion identity for demo and training videos. Use whenever you plan, generate, build or review any scene, animation, caption, diagram or screen-recording treatment for a Choreo Labs demo video."
---

# Demo video animation guidelines

Use these rules whenever you design, storyboard, generate, build or review an animation, graphic or scene for a Choreo Labs demo or training video. This file holds the rules: what to use, when, and what never to do. The exact look and motion live in the reference files, read them before building:

- `reference/tokens.json`: every color, size, spacing value, radius, shadow, ease and duration. Use these values exactly; never approximate.
- `reference/components.md`: every animation one by one, with its job, rule, timing and reference frames.
- `reference/delivery.md`: what a finished video must include when it is handed to the video team.
- `examples/frames/`: what each animation looks like at 1920×1080. Match them.
- `examples/wrong/`: mistakes to avoid, each labeled with the rule it breaks.
- `assets/`: Sora, the Choreo Labs lockup and the intro and outro logo sequences.

When this file and a reference file disagree, this file wins.

## How to work

1. Start from the voice-over or script. Split it into beats: one idea, one action or one part per beat.
2. Give each beat one animation from this file, chosen by its "use it when". If no animation is needed, show the recording or hold.
3. Time every animation to the words: a part appears when the voice names it, not before.
4. Build, then check the frame against the checklist at the end before handing it over.
5. Never add on-screen text the user did not ask for. If in doubt, leave it out and ask.

## Strict rules

- **Only what was asked.** Put on screen only the title or the main animation. No taglines, eyebrows, subtitles or sentences that repeat what the voice or the picture already says. The only lines allowed above a title are the part title's series line and the end card's NEXT · PART line.
- **Least text.** Explain with the fewest words. If the voice says it, the screen does not.
- **Step by step.** Diagrams build with the voice, one part at a time, and reach the full picture only at the end. Never explain everything in one frame.
- **One thing at a time.** Use the camera (zoom, push, focus) to take the eye to one thing at a time when a frame holds more than one idea. A small diagram that reads at full frame needs no zoom, but it still builds step by step; it never appears all at once.
- **Nothing moves for no reason.** Every move has a job: a part arriving, the eye travelling, a change. Idle things stay still.
- **Text never moves unless it is animating.** No drift, slow zoom, pan or idle bob on any layer that holds text or a screen recording: sub-pixel motion makes text crawl pixel by pixel. The only moves allowed on those layers are deliberate camera moves (zoom, focus, the 4% hold-frame ease-in) that ease in, end and stop. The ground stays still; ambient motion lives only in the intro and outro sequences. Every move ends exactly on its final value and then stops; text sits on whole pixels, never half pixels. Render at 2x and export at a high bitrate so text edges stay clean.
- **Never everything at once.** Elements arrive one after another with a short delay, never all in the same moment: the lines of a title, the parts of a list, a name and then its designation. Lines are 0.06 s apart, words 0.05 s apart.
- **One pointer at a time.** Seven pointing methods, each with one job (see Pointing out). Never two on the same target, except the click ring inside a zoom.
- **Calm motion.** Smooth and unhurried. Nothing pops or bounces; the only overshoot is the small settle of the dot-numeral dots and step pins.
- **Colors.** Use the kit's colors as they are; never invent new ones. Cobalt marks the one thing that matters: lines, the click ring, highlight box, step pins and the active box. Signal orange appears only as a single small dot or rule, never on text, boxes or lines.
- **Constant spacing.** One fixed padding, margin and gap everywhere (see Spacing). Text never touches a border.
- **Every animation has a purpose.** Pick each pointer, transition and chat view by its job (tables below), never for variety.
- **Labels never hide what matters.** A badge, label or callout never covers an important detail on screen. If it would, zoom the recording in or out to clear it, or move the badge to the top-right corner of the recording card.
- **Picture in picture stays put.** It always sits in empty dead space and moves only when it would cover something we must show.
- **Step pins sit on top, centered.** A pin is centered on the thing it marks and always sits above it, so it never covers it.
- **Highlight boxes close.** The outline has no gap and the same padding on every side.
- **Section card is bare.** A few words, centered. No step number, no logo, no tagline.

## Spacing (constant in every frame)

- **Frame margin.** 7% of the width on each side, 134 px at 1080p. Titles, cards and diagrams all start on this line. The recording card is the one exception (see Recording card).
- **Top and bottom.** Keep text 5% clear of the top and bottom edges. The bottom 15% is the caption zone when captions are on.
- **Box padding.** 20 px on every side of every box, the same everywhere. Text never touches a border; if it does not fit, the box grows, the text does not shrink.
- **Gaps.** 32 px between boxes, 32 px between a heading and its content, 12 px between list rows. One value per kind of gap, across every frame.
- **Centering.** A composition sits on the frame's middle line. Pins, rings and highlights are centered on their target.
- **Type sizes.** Nothing smaller than 24 px at 1080p.
- **Measure before you ship.** The widest line in a box sits as far from the right edge as the first letter does from the left.

## When text grows or shrinks

- **Anchor, never pin.** The text block hangs on the 7% left margin and re-centers vertically when the text changes length.
- **Gaps stay fixed.** 50 px between the lines, whatever the length; only the block's height changes.
- **Title size ladder.** 142 px for up to two lines, then 120 px, then 96 px with three lines at most. Part title and end card titles sit beside the dot numeral at 107 px, two lines at most. Never smaller; if it still doesn't fit, shorten the words.
- **Never upscale.** A short title stays at 142 px, and the spare room stays empty.
- **Measure and line breaks.** A title line is at most 62% of the frame width. Lines are balanced and break at a natural phrase, with never one word alone on the last line.
- **One-line items.** The tag and series line keep their size and stay on one line; if they're too long, shorten the words.
- **Boxes grow with text.** Padding stays 20 px, and text never shrinks to fit a box.
- **Beside a numeral.** The title stops 64 px before a dot-matrix number.

## Text on screen

- Show only the title or the words the user asked for. No eyebrow above a title, no subtitle under it, no sentence explaining what the picture already shows.
- Long values (keys, URLs, IDs) are typed or shown, never read out, and private ones are blurred.
- **Pick the text motion by its job.**
  - Word by word: only the big moments (part title, section card, end card), one or two short lines alone on screen.
  - Line with blur: headlines and answers inside scenes; a line lands as one unit, so it reads at once.
  - Plain line push: small text such as tags and chips. Never blur small text; it reads as a focus glitch.
  - Soft rise: the end card or long, slow voice-over pauses at most. Never over the product UI.
- Text enters by pushing up out of a hidden line and leaves the same way.
- No decoration on text: no typing cursor, no blinking underscore, no underline.

## Name cards and lower thirds

- Name, designation and company each sit on their own line, in that order.
- They come in one after another, name first, then designation, then company, never all at once.
- The designation stays on one line.
- Names leave before anything crosses them, such as a divider line drawing through the frame.

## Captions

- **Position.** Centred, 33 px above the bottom edge, inside the bottom caption zone. Nothing else enters that zone while captions run.
- **Font and weight.** Sora. Text in 400 (Regular); key words the voice stresses, like a button name, in 600 (SemiBold). Nothing bolder, no italics, no underline.
- **Size.** 34 px at 1080p, the same in every video, never scaled to fit.
- **Chip.** On a solid chip with constant padding: 13 px top and bottom, 27 px left and right.
- **Length.** One line at a time, about 42 characters at most. A longer sentence becomes two captions in a row, never two lines.
- **Words.** Exactly what the voice says, cleaned of fillers. Long values are never captioned in full.

## Recording card

- **Size and place.** 1690 × 883 px at 1080p, 115 px from the left and right edges and 96 px from the top. Same card, same place, in every recording step.
- **Corner radius.** 23 px on all four corners; the recording inside is clipped to it.
- **Border.** 2 px solid in the line color.
- **Drop shadow.** One soft shadow straight down: 0 x, 27 px y, 77 px blur, no spread, Midnight Ink at 14% on Mist (black at 45% on Blackout). No second shadow, no glow.
- **Fill.** The recording fills the card edge to edge.
- **Settle once.** The recording starts full screen and settles into the card once, at the first recording step. After that the card holds still and moves only with a deliberate camera move (zoom, focus), never with an ambient drift.
- **Around the card.** Nothing sits in the margin around the card except captions in the caption zone. No part label: the part title already said it.

## So far, for any number of parts

- **What is listed.** Finished parts and the current part only. Upcoming parts are never listed.
- **Up to four rows.** Three finished parts plus the current one fit. For parts 1 to 4, show every finished part, with no scroll and no fade.
- **More than fit: scroll and fade.** From part 5 on, the list opens on part 1 and scrolls up through every finished part in one smooth move (about 2 s), ending on the three parts just before the current one. As it scrolls, the parts above fade: the nearest keeps the normal finished look, the next 55%, the furthest 25%, so the list reads as going on. Then the current part lights up.
- **Never squeeze.** Never shrink rows, tighten gaps or add a second column to fit more parts. Never add "+ 11 earlier" or a part count: the scroll and fade say it.
- **Current part.** Always the last row. Only it shows its PART number above and one short line below; the space for them opens as it is highlighted. Before that, every row has the same gap.
- **Same frame every time.** Same tag, sizes, gaps and position whatever the series length; the block re-centers on the frame's middle line.

## Pointing out: seven methods, one job each

| Method | Use it when | Never |
|---|---|---|
| Click ring | every click in a recording, automatically | as a pointer on its own |
| Zoom | the target is too small to read at full frame; one target per zoom | to point at something already readable |
| Highlight box | the voice names one control or field without clicking it | with a gap in the outline or uneven padding |
| Arrow | the eye has to travel: the target is far from where the viewer was looking, or among lookalikes | covering the target, its label or a line |
| Focus | a whole area matters: a dialog that opens, a form to fill | for a single small control (use the box) |
| Callout | a step must be remembered and the voice cannot carry it, like a value to type; four words at most | to repeat what the voice says |
| Step pins | before a task with several steps; each pin centered on its target and sitting on top of it | off-center, covering the target, or for a single step |

One pointer at a time. Never two on the same target; the only allowed pair is the click ring inside a zoom. Not used: spotlight (focus does it), labels with leader lines (callout does it), dot ring (click ring does it), magnifier (zoom does it), click pop (click ring does it).

## Transitions between explainer and recording: which one when

| Transition | Use it when |
|---|---|
| Brand wipe | Moving into a new part of the series. |
| A · Match cut | The explainer and the product show the same thing, like a chip and the real node, so the viewer connects the idea to the screen. |
| B · Push | Routine switches in the middle of a video, when nothing carries over. |
| C · Rise | Rise up: a calm switch after a pause or a section card. Rise left: going back a step. Rise right: moving on to the next step. |

One transition per change of mode; never mix two in one switch, and never transition between two recording steps.

## Chat views: which one when

Start from picture in picture; move to another view only when the chat is the subject, then return to picture in picture.

| Chat view | Use it when |
|---|---|
| Picture in picture | Default. Always in empty dead space; it moves only when it would cover something we need to show. |
| A · Expand to split | One answer in the chat must be read. |
| B · Swap places | The chat is the subject for a while, over several messages. |
| C · Bring to front | A single message needs full attention and the product does not matter for that moment. |
| D · Side by side | We test while we build, so cause and result stay on screen together. |
| E · Copy from source | A value comes from another system, like an API key or a URL. Nothing is covered; secrets blur. |
| F · Two systems | Two systems talk to each other, like the agent and an API. Show only the conversation, no product UI. |

## Diagrams and explainers

- Build step by step with the voice. Each part appears when it is named; lines go from sender to receiver. The whole picture appears only at the end. This holds for small diagrams too: skip the zoom if it reads at full frame, never the build.
- Lines always touch both boxes: no gap at either end, and an arrowhead's tip sits on the box edge.
- A box or shape appears only when its line reaches it. Never show a box before the line that leads to it has drawn; only the starting box may be there first.
- **Brand line style.** Lines run straight, horizontal or vertical only, and turn with a small rounded corner. Never a curve or a diagonal. Thin cobalt line; when it has an arrowhead, the head sits at the receiving box and is drawn as part of the line, so it arrives with the line. When boxes line up, the line is one straight run with no bend; several lines leaving one box share one trunk and branch at right angles.
- **Line types, as the design system defines them.** Arrowheads and dashes change what a diagram means, so use them only for their meaning, never for decoration.
  - **Solid line:** every connection. This is the default.
  - **Arrowhead:** only when direction carries meaning: a request, a call, or data going from sender to receiver. A line that only says "connected to" or "part of" has no arrowhead.
  - **Two-way:** two parallel lines, one each way, each with its own arrowhead (like request and response). Never one line with a head at both ends.
  - **Dashed or dotted:** never a static line style. A short dash running along a solid line means data is moving right now; use it only while the voice describes the flow, then let it stop.
- When a frame holds more than one idea, use the camera: start close on the first thing, move to the next, pull out to show them together at the end.
- Boxes carry a name only. No descriptions inside boxes unless the user asks.
- One idea per explainer. The shortest sentence that states it, if any.

## Every animation, and its rule

### Openers and closers

- **Intro.** Use once, at the very start of each video. Never add text to it.
- **Part title.** Opens each part: series line, title and the part number as a big dot-matrix numeral. No "Part 4 of 10" line: the numeral says it. Nothing else on screen.
- **So far.** Recap between parts: finished parts dim, the current part lights up. Names only; the PART number and one short line appear only on the current part. More parts than fit: scroll from part 1 and fade (see So far, for any number of parts).
- **Section card.** A plain beat between steps: a few words, centered. No step number, no logo, no tagline.
- **End card.** Last frame of every part except the last one in the series: NEXT · PART above the headline, the next part number as the numeral, the link in a pill, the logo bottom left.
- **Outro.** Only at the end of the last part, when the series is over; every other part ends on the end card. It uses the same logo sequence as the intro, fades up over the last shot, and nothing comes after it. Never add text to it.

### Explainer scenes

- **Short explainer.** One idea. The shortest sentence that states it, then the picture builds part by part with the voice.
- **How it fits together.** One part at a time as the voice names it: the question, then the agent, then each thing it can reach. Full picture only at the end. Names only in boxes.
- **A part switches on.** When one part changes, only that part moves; the rest dim. One change per beat.
- **Chat with memory.** Question, then the reply. Show a tool chip only when the voice mentions the tool.
- **API to tools.** The chain one column at a time, in the order the voice tells it.
- **Before and after.** Take the eye to one thing at a time, then pull out so both read together. No before/after labels.
- **Table, row by row.** Rows come in one by one. Highlight only the row the voice is on.
- **Pick and explain.** Highlight the option the voice names. Few words beside the menu, or none.
- **Code, close up.** Highlight only the line the voice is talking about.
- **The agent at work.** Lines go from sender to receiver and touch both boxes. Each box appears as its line arrives, never before. Every box keeps the same padding.

### Screen recordings

- **Recording on a ground.** A recording always sits on the plain ground in the recording card (see Recording card), never raw full screen. Every recording step uses the same card.
- **Click.** A ring on every click. It marks where the action happened; never used on its own to point.
- **Typing.** One steady speed. Long values are typed fast and not read out.
- **Zoom in here.** Only when the target is too small to read. One target per zoom: in, act, out. The click ring is the only marker allowed inside a zoom.
- **Focus.** When a whole area matters. Everything else dims.
- **Hide something.** Keys, emails and names blur in place. Hide anything private before it appears, every time it appears.
- **Hold this frame.** When the voice needs to catch up. Freeze for 2 s while the camera eases in 4% from the middle, never toward the pointer; it ends and stops. No timeline on screen.
- **2× badge.** Slow parts (loading, installs, long forms) run faster with a badge. Never speed up a step the viewer has to follow. The badge sits exactly where the kit shows it: centered on the product canvas near the bottom of the recording card (center at 883, 845 px at 1080p), above the caption zone. If it would cover something important, zoom the recording in or out to clear it, or move the badge to the top-right corner of the recording card.
- **Cut a part out.** Never cut inside a step the viewer must see.
- **Skipped label.** When a cut removes time the viewer would notice, say how long was skipped, so nobody thinks something was hidden.
- **Picture in picture.** The default chat view (see Chat views).

### Pointing out

- **Arrow.** When the eye has to travel. It comes from the empty side and never covers the target, its label or a line.
- **Highlight box.** When the voice names one control without clicking it. One box at a time, same padding on every side, no gap.
- **Callout.** Only when a step must be remembered and the voice cannot carry it. Four words at most, with its step number.
- **Step pins.** Before a task with several steps. Pins appear in order, each centered on its target and sitting on top of it, then each step plays out.

### Foundations

- **Voice.** Voice-over only, no presenter on screen. Captions follow the Captions rules.
- **Icons.** One icon set, one stroke weight. An icon only when it replaces words, never next to the same words.
- **Background.** A plain, flat ground with no pattern and no motion: Mist on light, Blackout on dark. Mist as a ground is for video only; the website uses White or Paper. It never pulls the eye from the content.
- **Numbers.** Part numbers are big dot-matrix numerals.

## Checklist before handing over

Whoever builds the video, a person or Claude using this skill, checks every item before sending it to the video team.


- [ ] Every on-screen word was asked for, and none repeats the voice.
- [ ] Each beat shows one thing; diagrams build part by part and reach the full picture last.
- [ ] Margins are 7% at the sides; text stays clear of the top, bottom and caption zone.
- [ ] Every box has the same 20 px padding; no text touches a border; gaps are the same everywhere.
- [ ] Text blocks re-center when their length changes; title sizes follow the ladder; nothing is upscaled or shrunk to fit.
- [ ] Captions: centered, Sora 400 at 34 px with key words in 600, one line at a time.
- [ ] Pins, rings and boxes are centered on their targets; pins sit on top, never over; highlight outlines have no gap.
- [ ] Exactly one pointer per target, chosen by its job.
- [ ] Each switch between explainer and recording uses the transition that matches the moment, one per switch.
- [ ] Picture in picture sits in empty space and moves only when it would cover something.
- [ ] Nothing moves without a reason; motion is calm.
- [ ] No text or recording sits on a drifting, zooming or bobbing layer; every move ends on its exact final value.
- [ ] Elements arrive one after another, never all at once; text motion matches its job; no cursor or underscore on text.
- [ ] Small diagrams still build step by step; nothing appears all at once.
- [ ] Arrowheads only where direction matters; dashes only for data moving now; two-way is two lines.
- [ ] No badge, label or callout covers an important detail; the 2× badge is in its kit position or the top-right corner of the card.
- [ ] Diagram lines are straight with rounded corners, touch both boxes, end in an arrowhead on the box edge, and each box appears only when its line reaches it.
- [ ] Name cards: name, designation, company on their own lines, in that order, one after another.
- [ ] The part ends on the end card, or on the outro if it is the last part of the series.
- [ ] Nothing under 24 px at 1080p.