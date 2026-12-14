import {
  describeAction,
  needsReview,
  type CaptureAction,
  type Pace,
  type Plan,
  type Silence,
  type StepTiming,
} from '@studio/core';
import { lateCueLines, type LateCue } from '../pace';
import { timingLines } from '../stepTiming';

/**
 * The messages the pipeline sends into the agent session, one per agent stage. Each names the
 * stage, says what "done" means, and ends with the `stage_done` call the machine waits for.
 */

const done = (stage: string) =>
  `When you have finished, call the studio tool stage_done with {"stage": "${stage}", "summary": "<one or two sentences>"}. If you changed a skill, add "knowledge": "<one line: what you learned>" and don't commit it yourself: the pipeline commits skill changes after each stage. If you cannot finish, call it with "ok": false and say what is blocking you.`;

const SERIES_PLAN =
  "This tutorial is a part of a series: read the Series section of the project's CLAUDE.md. Don't teach again what earlier parts covered; build on it. Use the names and sample data in its series notes.";

const SERIES_NARRATION =
  "This tutorial is a part of a series (the Series section of the project's CLAUDE.md). Where it helps, open with one line that recaps what earlier parts built, and close with one line that leads into the next part (or, in the last part, closes the series). Keep both short: they are narration of the first and last steps, not steps of their own.";

export function planInstruction(
  opts: { explainers: boolean; series?: boolean } = { explainers: true },
): string {
  return [
    '[Pipeline · plan]',
    "Plan this tutorial. Read the brief in this project's CLAUDE.md (and any files it lists under References) and the product skill, then follow the tutorial-authoring skill to split it into 3–8 steps. Fit the length and style the brief asks for.",
    "Research first: for every part of the task the product skill doesn't already cover (no page object or component note for it, or notes that may be out of date), open the live product with inspect_ui and find the screens and controls involved, and record what you learn in the skill (following skill-maintenance). Plan steps from what you saw, not from guesses.",
    `Save the plan with the studio tool save_plan: for each step an id (s1, s2, …), a short imperative title, and what happens on screen, naming the controls as they appear. Leave narration empty: it's written after the script has been dry-run, once every step is known. ${opts.explainers ? 'Propose explainers only where a concept is easier to show than to click through.' : "Don't propose explainers: the brief asks for a recording only."}`,
    "Keep the camera on what teaches, without changing what is taught. Build what the brief and the user ask for, the way a developer would (e.g. four tools stay four tools: don't merge them into one to save camera time unless the user asks). When the task repeats a slow flow (several similar tools, endpoints, fields or records), show the first one in full and do the rest as off-camera setup, before recording starts: say so in that step's action (e.g. \"Off camera: setup creates subtract, multiply and divide the same way\"), then show the result. A product flow that takes more than about a minute and isn't the point of the tutorial is setup too.",
    "Don't write or run the script yet; the user reviews the plan first.",
    opts.series ? SERIES_PLAN : '',
    done('plan'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * One line per captured action for the agent: what, where, the locator used, its marked shot,
 * and REVIEW when it needs judging (hovers, scrolls, drags, weak locators).
 */
export function captureLines(actions: CaptureAction[]): string {
  return actions
    .map((a) => {
      const parts = [`${a.id} (${a.t.toFixed(1)} s) · ${describeAction(a)}`];
      if ('locators' in a) {
        const best = a.locators[0];
        parts.push(a.frame);
        parts.push(
          best
            ? `${a.frame === 'webview' ? 'webview().' : 'page.'}${best.code}${best.count > 1 ? ` (matched ${best.count})` : ''}`
            : 'no locator',
        );
      }
      if (a.shot) parts.push(`shots/${a.shot}`);
      if (needsReview(a)) parts.push('REVIEW');
      return `- ${parts.join(' · ')}`;
    })
    .join('\n');
}

/**
 * Feed mode: the user demonstrated the tutorial. The agent turns the capture into a plan and a
 * script without researching the product.
 */
export function fromCaptureInstruction(input: {
  actions: CaptureAction[];
  explainers: boolean;
  series?: boolean;
}): string {
  return [
    '[Pipeline · steps from the demo]',
    'The user demonstrated this tutorial in the product instead of having you research it (feed mode). Their actions, in order, are below. script.spec.ts in this project is a draft generated from them: every action in one step, with the locators as captured. Every interaction was captured, including hovers, scrolls, drags and keys typed outside fields, so some are incidental. For each action there are two shots in `.studio/capture/shots/`: `<id>-marked.jpg`, the screen just before it with the target in a steel-blue box and the pointer as an orange dot, and `<id>.png`, the screen just after it. Open the marked shot of every action marked REVIEW: if the dot is outside the box, the locator points at the wrong element, so locate what is under the dot instead. The full capture is `.studio/capture/trace.json`.',
    "Clean up the interactions before scripting: keep a hover only when it reveals what the next action uses (a hover-only button, a menu) or shows the viewer something; keep a scroll only when the viewer should see it (clicks scroll to their targets themselves); keep drags and keys typed outside fields unless they're clearly accidental. Say what you dropped in your summary.",
    "Don't research the product: the demo is the research. Use inspect_ui only to check a locator you can't trust from the capture and the screenshots (one marked \"matched N\", or a CSS path), with probe, and don't explore beyond that.",
    "1. Split the actions into 3–8 steps, following the tutorial-authoring skill and the brief in this project's CLAUDE.md. Save them with save_plan: for each step `id` (s1, s2, …), `title` (short and imperative) and `action` (what happens on screen, naming the controls as they appear; the storyboard shows it). Leave `narration` empty: it's written after the dry run.",
    `   ${input.explainers ? 'Propose explainers only where a concept is easier to show than to click through.' : "Don't propose explainers: the brief asks for a recording only."}`,
    "2. Rewrite script.spec.ts into those steps, with exactly those ids and titles. Click what the user clicked: when a locator is a container (a test id on a row or card) and the user's click was on a link or label inside it, click that inner element, since a click elsewhere in the container's box may do nothing. Keep the user's order and the values they typed. Where the product skill has a page object for a control, use it; otherwise keep the captured locator and make it unique and readable (a role and name over a CSS path, `.nth()` only as a last resort). Start each step by waiting for the screen it expects (tut.waitFor), so a failure shows in the step that caused it.",
    "   Leave out actions that are clearly accidental (a misclick that was undone, clicks on empty space, closing a notification) and say which in your summary. Don't add steps the user didn't show. A password field's value was never captured (`«secret»` in the draft): use the fixture's or the skill's test credentials, or ask the user by calling stage_done with \"ok\": false.",
    "3. When a page object or locator from the demo isn't in the product skill yet, add it there (following skill-maintenance), so the next tutorial can reuse it.",
    "Don't run the script with run_script: the pipeline dry-runs it as soon as you finish. Don't record.",
    input.series ? SERIES_PLAN : '',
    `Captured actions:\n\n${captureLines(input.actions)}`,
    done('from_capture'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Feed mode: the user asked for changes at the storyboard review. */
export function captureReviseInstruction(feedback: string): string {
  return [
    '[Pipeline · storyboard revision]',
    `The user reviewed the steps made from their demo and asked for changes:\n\n${feedback}`,
    'Update the plan with save_plan (keep step ids in order: s1, s2, …) and script.spec.ts to match it, with the same step ids and titles. Keep to what the user demonstrated unless they ask otherwise.',
    done('from_capture'),
  ].join('\n\n');
}

export function reviseInstruction(feedback: string): string {
  return [
    '[Pipeline · plan revision]',
    `The user reviewed the plan and asked for changes:\n\n${feedback}`,
    'Update the plan with save_plan. Keep step ids in order (s1, s2, …).',
    done('plan'),
  ].join('\n\n');
}

export function scriptInstruction(plan: Plan): string {
  return [
    '[Pipeline · script]',
    "Write script.spec.ts in this project for the approved plan below, following the tutorial-authoring skill: reuse the product skill's page objects, and use exactly these step ids and titles.",
    "Reuse first: run list_script_portions and import every published portion that does what a part of this script needs (setup, steps, checks, helpers) instead of writing that code again; read a portion's code in the product skill's scripts/ folder when you need to know exactly what it does. Code you write that another tutorial of this product would need too (an off-camera setup, a service or key check, a flow shown in several parts) goes into the library as its own portion (save_script_portion, with parameters for what varies) and the script imports it; what only this tutorial needs stays in the script.",
    "Use the fixture the product skill describes. A product without one starts from an empty folder: `export const fixture: ScriptFixture = { kind: 'empty', folder: 'tutorial', title: 'Tutorial' }` (add readyText to wait for text the product shows once it has loaded).",
    'Work the plan marks as off camera goes in `export const setup = async (ctx) => { … }` (it runs after the product loads and before recording starts, with the same tut and page objects), not in a step. Start every step by waiting for the screen it expects (tut.waitFor), so a failure shows in the step that caused it.',
    "Before you script a step the skill doesn't cover, research it in the live product with inspect_ui (replay up to the step before it) and add page objects or notes for what you find, so the script isn't written from guesses.",
    "Don't run it with run_script: the pipeline dry-runs it as soon as you finish, and each run takes minutes. Don't record.",
    '```json\n' + JSON.stringify(plan.steps, null, 2) + '\n```',
    done('script'),
  ].join('\n\n');
}

export function repairInstruction(input: {
  attempt: number;
  max: number;
  mode: 'dry' | 'record';
  stepId: string | null;
  error: string;
  errorDetail?: string;
  feedback?: string;
}): string {
  return [
    `[Pipeline · repair, attempt ${input.attempt} of ${input.max}]`,
    `The ${input.mode === 'dry' ? 'dry run' : 'recording'} failed${input.stepId ? ` at step ${input.stepId}` : ''}: ${input.error}`,
    input.errorDetail ? '```\n' + input.errorDetail + '\n```' : '',
    input.feedback ? `The user adds:\n\n${input.feedback}` : '',
    "Fix it by following the skill-maintenance skill: read the failure (the screenshot and ARIA snapshots of a failed run), research with inspect_ui only if that isn't enough, then fix the page objects or the script and update the skill notes. If the failure is inside a script-library portion, fix the portion (save_script_portion), keeping it compatible with the other scripts that import it (list_script_portions shows them).",
    input.stepId
      ? `Check your fix up to the failing step only, not the whole script: run_script({"mode": "${input.mode === 'record' ? 'rehearse' : 'dry'}", "until": "${input.stepId}"})${input.mode === 'record' ? ' (rehearse runs at recording pace without recording: this step failed while recording)' : ''}. Make sure each step starts on the screen it expects (waitFor it) so a problem shows where it happens. Don't run the full script yourself: the pipeline does that next.`
      : 'Check your fix with a dry run before you finish.',
    input.attempt >= input.max
      ? "This is your last repair before the user is asked for help, so don't guess. If you found the cause and fixed it, finish as usual. If you're not sure, stop: call stage_done with \"ok\": false and a summary for the user in three short parts: what you tried, what you think is wrong, and one specific question (for example which screen or control to use, whether the product needs a sign-in or setup first, or whether to drop the step). The user's answer comes back to you."
      : '',
    done('repair'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * The dry run shows the tutorial will run well past the brief's length: the agent shortens the
 * script before any narration is written.
 */
export function trimInstruction(input: { seconds: number; target: string; timing: StepTiming[] }): string {
  const mins = (s: number) => `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
  return [
    '[Pipeline · script, length budget]',
    `The dry run passed, but the tutorial will run about ${mins(input.seconds)} on camera and the brief asks for ${input.target}. Shorten it before the narration is written:`,
    timingLines(input.timing),
    [
      "1. Move what the viewer doesn't need to watch off camera: `export const setup = async (ctx) => { … }` in script.spec.ts runs after the product loads and before recording starts, with the same tut and page objects (create the extra items, fill sample data, do a repeated flow's later rounds there). The steps then start from that state.",
      "2. Merge or drop steps that don't serve the brief's goal. If the steps change, save the plan again with save_plan (ids s1, s2, … in order) and keep the script's step ids and titles matching it.",
      "3. Don't speed things up with shorter holds or waits: the recording needs them.",
      "Dry-run the script with run_script until it passes. If it can't get shorter without losing what the brief asks for, say why in your stage_done summary; the pipeline goes on.",
    ].join('\n'),
    done('script'),
  ].join('\n\n');
}

/**
 * Voice-first recording: after a passing dry run the agent writes the final narration and ties
 * the script's actions to its words; the pipeline then voices it and records paced to it.
 */
export function narrateInstruction(
  plan: Plan,
  timing: StepTiming[] = [],
  opts: { series?: boolean } = {},
): string {
  return [
    '[Pipeline · narrate]',
    'The dry run passed, so you know what the script does on screen. Write the final narration and tie the actions to it: the pipeline voices this narration before recording, and the recorder paces the take to the voice-over.',
    timing.length
      ? `How long each step will take on camera, measured in the dry run (the product's own time) with the recorder's pacing added:\n${timingLines(timing)}`
      : '',
    timing.length ? NARRATION_LENGTH : '',
    [
      "1. Write each step's narration now, from what you researched and what the dry run showed on screen, following the narration style in the tutorial-authoring skill. Where the plan below already has narration for a step, the user wrote it in the storyboard: keep their wording unless it no longer matches what happens on screen. Describe the actions in the order the script does them, about 2.5 words per second of action. Save it with save_plan, keeping the step ids, titles and actions.",
      "2. In script.spec.ts, give each action the viewer should see happen on a word a cue: `tut.cue('Create')` right before the call (this works before a page-object call too: its first click or key press takes the cue), or the `cue` option of tut.click, tut.type and tut.press. A cue is a word or short phrase copied from that step's narration, usually the control's name as spoken. Cues in a step follow the narration's order. Actions without a cue run at their own pace, and every step lasts at least its line.",
      "3. Don't change what the script does. Don't record: the pipeline voices the narration, then dry-runs the script to check every cue.",
    ].join('\n'),
    opts.series ? SERIES_NARRATION : '',
    plan.steps.map((s) => `- ${s.id} ${s.title}: ${s.narration || '(none)'}`).join('\n'),
    done('narrate'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** How long a line should be for its step, and what happens to the time it doesn't cover. */
const NARRATION_LENGTH = [
  'Size every line to its step, at about 2.5 words a second:',
  "- A line covers the step's time on camera, give or take 20%. Nothing is ever sped up: post-production plays the recording as recorded, freezes where a line is longer and cuts dead time (waits with nothing moving), so every action the viewer sees must be covered by words that describe it as it happens.",
  '- A product wait inside the step (listed above): talk through it, saying what the product is doing, and put the cue of the next action on a word that comes after the wait. Or end the line before it, and the dead part of the wait is cut.',
  '- A step that is much longer than anything worth saying (the same flow repeated, a long list of fields): narrate the first time in full and say what the rest does as it happens ("Add the other three tools the same way"). If the rest is too long to watch at normal speed, say so in your stage_done summary: it\'s better done in the fixture or cut.',
].join('\n');

/**
 * After the voice-over: the agent sees each line's real length and ElevenLabs' word timings and
 * fits the script to them (cues, holds, waits). The approved narration doesn't change.
 */
export function alignInstruction(
  plan: Plan,
  pace: Pace,
  timing: StepTiming[] = [],
  late: LateCue[] = [],
  /** The user's notes at the late-cue gate. */
  feedback?: string,
): string {
  const steps = plan.steps
    .map((s) => {
      const line = pace.steps[s.id];
      const t = timing.find((x) => x.id === s.id);
      const onCamera = t
        ? ` · about ${Math.round(t.recorded)} s on camera${t.waits.length ? ` (product waits: ${t.waits.map((w) => `${w.seconds} s after ${w.after}`).join(', ')})` : ''}`
        : '';
      if (!line) return `- ${s.id} ${s.title}: no voice line${onCamera}`;
      const words = line.words.map((w) => `${w.w}@${w.start.toFixed(1)}`).join(' ');
      return `- ${s.id} ${s.title} · line ${line.duration.toFixed(1)} s${onCamera}\n  ${words}`;
    })
    .join('\n');
  return [
    late.length ? '[Pipeline · align, late cues]' : '[Pipeline · align]',
    late.length
      ? [
          'The take was recorded, but these actions landed after their words:',
          lateCueLines(late),
          "The recorder waits for each cue's word, but it can't make the product faster. Recording again as it is would land them late again, so fix the script first: cue an action that depends on a slow screen on a later word, one spoken after the screen is ready. If no later word fits, the line needs more words before the action: change that step's narration with save_plan (the pipeline voices it again). The pipeline then dry-runs the script and records again.",
          feedback ? `The user chose to record again and adds:\n\n${feedback}` : '',
        ]
          .filter(Boolean)
          .join('\n')
      : '',
    `The narration is approved and voiced. Each line below has its length and ElevenLabs' word timings (word@seconds from the start of the line; the line starts ${pace.leadIn} s into its step). The recorder lands a cued action as its word starts, and each step lasts at least its line plus ${pace.tail} s.`,
    steps,
    [
      'Read script.spec.ts and fit it to these timings:',
      "1. Every cue must be a word of its step's line, in order, placed on the word that names the action.",
      '2. A pointer move takes 0.2–0.75 s, typing about 14 characters a second, and the product needs time to respond: if an action depends on a screen that is still loading at its word, cue it on a later word or wait for the screen first.',
      "3. If a line is much longer than its step's actions, add tut.hold after the action the words describe, so the screen the viewer hears about is on screen while it's described. If the actions take much longer than the line, the extra actions play at normal speed with no words over them: cue them on words of the line, or flag the step in your summary. Nothing is sped up afterwards.",
      '4. A product wait (listed with its step) between two cues: put the second cue on a word that is spoken after the wait has ended, or the click lands late and the take is recorded again.',
      "Don't change the narration (it's approved) or what the script does, and don't record: the pipeline dry-runs the script to check the cues, then records.",
    ].join('\n'),
    done('align'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** The user asked for changes at the narration gate: revise the narration and keep the cues in step. */
export function reviseNarrationInstruction(feedback: string): string {
  return [
    '[Pipeline · narrate revision]',
    `The user reviewed the final narration and asked for changes:\n\n${feedback}`,
    "Update the narration with save_plan (same step ids, titles and actions), following the narration style in the tutorial-authoring skill. Then update the cues in script.spec.ts so every cue is still a word or phrase of its step's narration, in order. Don't change what the script does, and don't record.",
    done('narrate'),
  ].join('\n\n');
}

/** The user edited narration lines at the gate: match the script's cues to them. */
export function syncCuesInstruction(steps: { id: string; title: string; narration: string }[]): string {
  return [
    '[Pipeline · narrate cues]',
    "The user edited the narration of these steps. Keep their wording exactly: don't call save_plan.",
    steps.map((s) => `- ${s.id} ${s.title}: ${s.narration || '(none)'}`).join('\n'),
    "Update the cues in script.spec.ts for these steps so every cue is a word or phrase of the new narration, in order; drop a cue whose word is gone or move it to the word that now names the action. Don't change what the script does, and don't record.",
    done('narrate'),
  ].join('\n\n');
}

/** How every video opens (the guideline's Part title), for the post-production stages. */
const OPENING_NOTE =
  "The video opens with the studio's intro, then the part title: add it with series_card part_title right after the intro if it isn't there (on a series part it shows the part number as the kit's dot-matrix numeral). Never title the video with a core:TitleCard (a centred section beat between steps) or a title or opener of your own: the brand check fails those.";

export function postInstruction(plan: Plan | null = null, opts: { narrated?: boolean } = {}): string {
  return [
    '[Pipeline · post-production]',
    opts.narrated
      ? "The take is recorded against the final narration, which is already on the steps and voiced. Don't change it."
      : "The take is recorded. Write the narration for each recorded step: read them with list_steps, then set each step's narration with apply_timeline_patch (replace /steps/<index>/narration).",
    opts.narrated
      ? ''
      : "Follow the narration style in the tutorial-authoring skill, describe what the take shows, and fit each step's length at about 2.5 words per second.",
    plan && !opts.narrated && plan.steps.some((s) => s.narration.trim())
      ? "The user wrote narration for some steps in the storyboard; keep their wording unless it doesn't fit the step's length:\n\n" +
        plan.steps.map((s) => `- ${s.id} ${s.title}: ${s.narration || '(none)'}`).join('\n')
      : '',
    plan?.explainers.length
      ? 'The approved plan also proposes explainers. For each, call insert_explainer at the end of the step it follows (get_timeline gives step times), with the idea as the brief, and write its storyboard; stop there for each, the user approves storyboards in the Studio:\n\n' +
        plan.explainers.map((e) => `- after ${e.after}: ${e.idea}`).join('\n')
      : '',
    OPENING_NOTE,
    done('post'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

const clock = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

/** One silent stretch as a line of the polish instruction. */
export function silenceLine(s: Silence): string {
  const tags = [
    s.owner ? `${s.owner.id} ${s.owner.title}` : '',
    s.rate > 1 ? `plays at ${s.rate}×` : '',
    s.freezes ? 'has a freeze' : '',
    s.idle ? 'idle: nothing happens on screen' : '',
    s.repeats ? 'repeats controls used earlier' : '',
    s.manual ? 'edited by hand: leave it' : '',
  ].filter(Boolean);
  const acts = s.actions.slice(0, 8).map((a) => `${clock(a.at)} ${a.what}`);
  const more = s.actions.length > 8 ? ` (+${s.actions.length - 8} more)` : '';
  return `- ${clock(s.start)}–${clock(s.end)} (${s.seconds.toFixed(1)} s) · ${tags.join(' · ')}${
    acts.length ? `\n  ${acts.join('; ')}${more}` : ''
  }`;
}

/**
 * A redo of post-production on a recorded take, under the current rules: speed-ups go back to
 * normal speed, and every explainer is storyboarded again (the user approves each, then the agent
 * builds it with a full-frame review). The voice-over, silent stretches, sync and QA follow.
 */
export function redoPostInstruction(input: {
  explainers: { sceneId: string; brief: string }[];
  speeds: { from: number; to: number; rate: number; manual: boolean }[];
  /** Scene files of other parts of the series already made in the current style. */
  references?: string[];
}): string {
  return [
    '[Pipeline · redo post-production]',
    "This project is recorded and was edited under older rules. Make its post-production again under the current ones. Keep the recording, the step narration and the approved plan; don't record.",
    input.speeds.length
      ? [
          'Speed-ups: nothing is sped up any more, so play these pieces as recorded with edit_recording "normal" (output seconds). The sync pass after you fixes the timing they leave with freezes, cuts of dead time and moved lines:',
          ...input.speeds.map(
            (x) => `- ${clock(x.from)}–${clock(x.to)} at ${x.rate}×${x.manual ? ' (by hand)' : ''}`,
          ),
        ].join('\n')
      : '',
    input.explainers.length
      ? [
          "Explainers: make each of these again, following the explainer-authoring skill as it is now (good motion graphics, relevant and relatable; the demo-video identity; the full-frame review before explainer_done). Keep each one's idea and place, and start from its last storyboard (it is in the explainer job), but its look is new: the current scene files were made under the old rules, so don't point the storyboard at them unchanged. Write a new version of each (rewrite a project: or series: scene in place, or write a new one) on the video's ground, in the identity. For each: save_storyboard, a rough draft with set_explainer, check_scene until it passes (that gives the review card a frame per beat), then go on to the next. The pipeline doesn't accept stage_done until every one has a passing draft. The user approves each storyboard in the Studio, and you build it then.",
          ...(input.references?.length
            ? [
                `For the look, read these scenes from parts of this series already made in the current style, and match them (layout, type, colour, motion), without copying their content:\n${input.references.map((r) => `  - ${r}`).join('\n')}`,
              ]
            : []),
          ...input.explainers.map((e) => `- ${e.sceneId}: ${e.brief}`),
        ].join('\n')
      : '',
    "The intro (the brand reveal), the closing card (end card or outro), their transitions, the ground and the freeze zoom are the studio's and locked: leave them, and place nothing before the intro or after the closing card. The video opens with the part title right after the intro: add it with series_card part_title if it isn't there (So far too where it helps), never as a core:TitleCard or a scene or overlay of your own (the brand check fails those). Scenes and overlays use tokens only (colours, fonts, eases and spacing from the SDK): check_scene and check_overlay lint them, so rewrite raw values in any scene you remake.",
    'When the speed-ups are back to normal and every explainer has a storyboard and a draft that passed check_scene, call stage_done. The pipeline waits for the explainers to be built, then voices and fits the timeline, handles silent stretches, runs the sync pass and QA.',
    done('post'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** A redo's stage_done came with storyboards that have no passing draft: make them. */
export function redoDraftsInstruction(
  missing: { sceneId: string; failed: boolean }[],
  feedback = '',
): string {
  return [
    '[Pipeline · redo drafts]',
    'These storyboards are waiting for review without a draft that passed check_scene, so the user has nothing new to look at:',
    missing
      .map(
        (m) =>
          `- ${m.sceneId}: ${m.failed ? 'its last check_scene failed; fix what it reported' : 'no check_scene since its storyboard or component changed'}`,
      )
      .join('\n'),
    'For each: write the new version of its scene in the current style (tokens only, the identity), set_explainer to it, and run check_scene until it passes. Keep the storyboard unless the draft shows it needs a change (then save_storyboard again and re-check).',
    feedback ? `The user adds:\n\n${feedback}` : '',
    done('post'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Post-production polish: the voice-over is on and fitted, but stretches still play with no
 * voice. The agent decides, like an editor, whether each is narrated or taken off camera; nothing
 * is sped up.
 */
export function polishInstruction(silences: Silence[]): string {
  return [
    '[Pipeline · silent stretches]',
    `The voice-over is on and the timing is fitted, but ${silences.length} stretch${silences.length === 1 ? '' : 'es'} still play with no voice (output seconds; find_silences gives the same list):`,
    silences.map(silenceLine).join('\n'),
    [
      'Decide for each stretch what serves the viewer best, as an editor would, using the hand-edit tools (see "Hand edits after recording" in the tutorial-authoring skill). Look at frames with capture_frame when the actions alone do not tell you what the viewer sees.',
      '- Narrate it (add_voice_line) when it shows something the viewer should follow and has not seen yet. Start each line at or just before the first action it describes (times above) and say what the viewer sees happen, in the narration style of the skill, at about 2.5 words per second of the part you keep at normal speed. Several short lines read better than one long one.',
      '- Routine action (a flow already shown, scrolling, obvious fields): narrate it briefly as it happens ("The other two tools are added the same way.") at normal speed. Never speed it up: a sped-up picture runs away from the voice.',
      '- Take it off camera (edit_recording "remove") when nothing the viewer needs happens: an idle wait, a product working with nothing moving, a detour, a slip and its fix. Cut whole stretches, between actions, never through one. A badge marks the cut.',
      '- Leave it when it is short and the screen speaks for itself (a result appearing), or when it was edited by hand.',
    ].join('\n'),
    "Then run fit_timing and find_silences. Handle what is left once more, then stop: two rounds at most. Don't rewrite step narration or regenerate the voice-over. Your summary lists each stretch and what you did with it.",
    done('post'),
  ].join('\n\n');
}

/**
 * The sync pass: the agent goes through the video step by step, frame by frame, and lines the
 * voice-over up with the picture using freezes, cuts of dead time and moved lines. Never speed.
 */
export function syncInstruction(): string {
  return [
    '[Pipeline · voice and picture in sync]',
    'The voice-over is on and fitted. Now make sure that, at every moment, what the voice says is what the viewer sees. Go through the video step by step, frame by frame, like an editor at the timeline.',
    [
      '1. Run check_sync. It lists every click, key press and typed value with the word that names it, how far before (-) or after (+) the word it lands, and what is being said at that moment, plus a contact sheet of the frames at those actions. Pass steps to see the frames of particular steps; capture_frame shows any other moment.',
      '2. For each step, read its line against its actions and look at the frames. An action should land as its word is spoken (from just before to about half a second after it), and the screen the voice describes should be on screen while it is described.',
      '3. Fix each problem with these, and nothing else:',
      '   - the picture runs ahead (an action before its word, a result shown before it is mentioned): freeze_frame just before the action for as long as it is early, or move the line earlier (edit_voice_line start) if the line has room before it.',
      '   - the voice runs ahead (the word comes and the action follows late): cut dead time before the action (edit_recording "remove" on a stretch where nothing moves, between actions, never through one), or move the line later (edit_voice_line start).',
      '   - a line running into the next step: freeze_frame at the end of its step, or shorten the line (edit_voice_line text) if it says more than the step shows.',
      '   - a cut that took away something the voice describes: restore_cut.',
      '   - a sped-up stretch: edit_recording "normal", then fix the timing it leaves with the moves above. Never use "speed": a sped-up picture runs away from the voice.',
      '4. Run check_sync again after each round of fixes, and look at the frames again. Repeat until it reports the video in sync and every frame matches its words, or nothing more can be fixed from the timeline (three rounds at most).',
    ].join('\n'),
    "Don't regenerate the voice-over or rewrite step narration beyond shortening a line, and don't record. A click that is too far off its word to fix from the timeline needs a new take: list it in your summary. Your summary lists what was out of sync and what you did about each.",
    done('post'),
  ].join('\n\n');
}

/** Final QA: the agent checks the video as it will be exported and fixes what it can. */
export function qaInstruction(): string {
  return [
    '[Pipeline · qa]',
    'Check the tutorial as it will be exported, before the user watches it. Run check_video and look at every frame in its contact sheets, as a viewer would.',
    [
      'Fix what you can with timeline patches (apply_timeline_patch), then run check_video again:',
      '- an overlay covering what is being clicked or described: move, resize or shorten it',
      '- captions over the important part of the screen: edit them, or hide captions if they get in the way throughout',
      '- secrets, emails or machine paths on screen: add a core:Blur over them for as long as they show',
      '- a zoom that cuts off its target or moves too often: adjust or remove it',
      '- the demo-video identity (choreo-labs-demo-video-identity skill): check_video runs the brand check on every frame (the same one the user sees in the editor) and lists its open items as "brand · …" lines with the rule, where, the component and the guideline. Fix each at its cause: the overlay or scene file (then check_scene or check_overlay), its props, or the timeline (fewer words, one pointer, the built-in that draws it). Items the user ignored are not listed',
      '- voice running into the next step: run generate_voiceover again (unchanged lines come from the cache, and it re-runs the timing fit)',
      '- stretches with no voice (find_silences lists them): narrate or cut each, as an editor would (add_voice_line, edit_recording "remove"), then fit_timing. Never speed the recording up',
      '- voice and picture out of sync: run check_sync and fix as the sync pass does (freeze_frame, edit_voice_line, edit_recording "remove")',
      "Things you can't fix from the timeline (an error dialog in the recording, a click off its word, a wrong screen) need a new take or a script change: don't record, list them in your summary for the user.",
    ].join('\n'),
    'When check_video reports nothing you can fix, finish. Your summary is the QA report: what you checked, what you fixed, and what is left for the user.',
    done('qa'),
  ].join('\n\n');
}

export function retroInstruction(input: {
  history: { stage: string; ok: boolean | null; summary: string }[];
  claudeMdBytes: number;
  feedback?: string;
}): string {
  const log = input.history
    .map((h) => `- ${h.stage}: ${h.ok === false ? 'FAILED' : 'ok'}${h.summary ? ` · ${h.summary}` : ''}`)
    .join('\n');
  return [
    '[Pipeline · retro]',
    'The tutorial is recorded. Review this run so the next tutorial goes faster:',
    log,
    input.feedback ? `The user reviewed your previous retrospective and says:\n\n${input.feedback}` : '',
    [
      'Then:',
      '1. Product facts you confirmed or corrected (labels, flows, timings, gotchas) go into the product skill (components/*.md, pages/*.ts, SKILL.md), following skill-maintenance.',
      '2. Lessons that apply to every tutorial go into the workspace CLAUDE.md under "Learned lessons" or "Gotchas": at most 3, one line each, only if new. Merge or replace existing lines instead of repeating them.',
      `3. Keep the workspace CLAUDE.md under 8 KB (it is ${input.claudeMdBytes} bytes now).`,
      "4. The product's script library (list_script_portions): publish the portions this run verified that you'd reuse (publish_script_portion). Move code that this script and earlier ones repeat (helpers copied between project scripts, the same setup or flow) into portions with parameters, import them here, and leave the old projects' scripts as they are. Retire portions that turned out wrong for the product now, and delete drafts nobody imports that you won't finish. A portion can be published only after a passing run, so new ones stay drafts until a later tutorial runs them.",
      '5. If this tutorial produced an overlay or scene worth reusing, say which in your summary (promotion arrives later).',
      "If nothing is worth recording, change nothing and say so. Don't commit: the user reviews the diff, then it is committed.",
    ].join('\n'),
    'When you have finished, call the studio tool stage_done with {"stage": "retro", "summary": "<what you recorded, the script portions you published, saved, retired or deleted, and any overlays worth promoting>", "knowledge": "<one line for the commit message>"}.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export function nudge(stage: string): string {
  return `[Pipeline] Your turn ended while the pipeline is still waiting for the "${stage}" stage. Continue it, then call stage_done. If you are blocked, call stage_done with "ok": false and explain.`;
}

/** A steer the user sends while the agent works on a stage: it goes in mid-turn. */
export function steerMessage(stage: string, text: string): string {
  return `[User steer] While you work on the "${stage}" stage, the user says:\n\n${text}\n\nFollow this now: where it conflicts with the stage instruction, the user's direction wins. Keep working on the stage and call stage_done when it is finished.`;
}

/** Steers sent while no agent stage was running, opening the next stage's instruction. */
export function withSteers(instruction: string, steers: string[]): string {
  if (!steers.length) return instruction;
  return `${instruction}\n\n[User steer] While the pipeline was busy, the user said the following. Follow it in this stage; where it conflicts with the instruction above, the user's direction wins:\n\n${steers.map((t) => `- ${t}`).join('\n')}`;
}

/** After a turn the user steered ended without stage_done. */
export function steerNudge(stage: string): string {
  return `[Pipeline] You've read the user's steer. Carry on with the "${stage}" stage with it in mind, then call stage_done. If you are blocked, call stage_done with "ok": false and explain.`;
}

/** The product's own name, read from the installed app, for narration, titles and explainers. */
export function productNote(name: string | null): string {
  return name
    ? `\n\nProduct name: "${name}" (what the installed app calls itself). Use exactly this name for the product in narration, titles, captions, overlays and explainers. The company is Choreo Labs.`
    : '';
}
