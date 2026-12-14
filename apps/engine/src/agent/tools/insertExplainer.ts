import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { Beat, StoryboardBeat } from '@studio/core';
import { fail, json, type ToolContext } from './context';
import { frameJpeg } from '../../overlayCheck';

/**
 * The last full-frame review per scene (`slug/sceneId`): the version it looked at and whether
 * it passed. explainer_done needs one for the scene as it is now.
 */
const reviews = new Map<string, { stamp: string; ok: boolean }>();

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function explainerTools(ctx: ToolContext) {
  return [
    tool(
      'insert_explainer',
      'Insert an animated explainer scene at output time `at` (seconds of the final video; a step boundary reads best). Splits the recording there, adds a placeholder with transitions in and out, and returns what to do next: write a storyboard for the user to approve before building it. Use it when the user asks to explain a concept, or for explainers proposed in the plan.',
      { at: z.number().min(0), brief: z.string().min(3).max(400) },
      async ({ at, brief }) => {
        try {
          const job = await ctx.explainers.start(ctx.slug, at, brief, false);
          return {
            content: [
              { type: 'text' as const, text: await ctx.explainers.storyboardInstruction(ctx.slug, job) },
            ],
          };
        } catch (e) {
          return fail(msg(e));
        }
      },
    ),
    tool(
      'series_card',
      "Put the part title (core:PartTitle: the series line, the title and the part number as the kit's dot-matrix numeral; outside a series, the title alone) or the So far recap (core:SoFar: the earlier parts, this one lit; series parts after the first) right after the intro, or take it out (on: false). The studio fills in what they show from the project and its series and gives them the kit's length and transitions. Every video opens with the part title after the intro (the guideline); add So far where it helps the viewer find their place. This is the only way to title a video: never a core:TitleCard (a centred section beat between steps) or a title, opener or recap scene or overlay of your own. No storyboard or narration needed.",
      { card: z.enum(['part_title', 'so_far']), on: z.boolean().default(true) },
      async ({ card, on }) => {
        try {
          return { content: [{ type: 'text' as const, text: await ctx.seriesCard(card, on) }] };
        } catch (e) {
          return fail(msg(e));
        }
      },
    ),
    tool(
      'save_storyboard',
      "Save an explainer's storyboard for the user's review: a title, the approach (which scene component and why), and 3–6 beats, each with an id (a lowercase word), one spoken narration line and what is shown. The narration lines and beats go onto the scene.",
      {
        sceneId: z.string(),
        title: z.string(),
        approach: z.string().optional(),
        beats: z.array(z.object({ id: z.string(), narration: z.string(), visual: z.string().optional() })),
      },
      async ({ sceneId, ...storyboard }) => {
        try {
          const beats = z.array(StoryboardBeat).parse(storyboard.beats);
          const job = await ctx.explainers.saveStoryboard(ctx.slug, sceneId, { ...storyboard, beats });
          return json({
            saved: true,
            beats: job.storyboard?.beats.map((b) => b.id),
            next: 'set_explainer to a rough draft, then check_scene, then end your turn',
          });
        } catch (e) {
          return fail(msg(e));
        }
      },
    ),
    tool(
      'set_explainer',
      'Set an explainer scene\'s component (a scene from list_scenes: core:ShortExplainer, core:HowItFits, core:PartSwitchesOn, core:ChatMemory, core:ApiToTools, core:BeforeAfter, core:TableRows, core:PickExplain, core:CodeCloseUp, core:AgentAtWork, a library scene, or one written for this tutorial or its series: project:<Name>, series:<Name>), its props (validated against the component), its narration lines and optionally beats ([{id, at}] with at = "vo:N", "word:x" or seconds; by default the component\'s beats fall on narration lines 0, 1, 2…).',
      {
        sceneId: z.string(),
        component: z.string().optional(),
        props: z.record(z.string(), z.unknown()).optional(),
        narration: z.array(z.string()).optional(),
        beats: z.array(Beat).optional(),
      },
      async ({ sceneId, ...input }) => {
        try {
          const text = await ctx.explainers.setScene(ctx.slug, sceneId, {
            ...(input.component ? { component: input.component } : {}),
            ...(input.props ? { props: input.props } : {}),
            ...(input.narration ? { narration: input.narration } : {}),
            ...(input.beats ? { beats: input.beats } : {}),
          });
          return { content: [{ type: 'text' as const, text }] };
        } catch (e) {
          return fail(msg(e));
        }
      },
    ),
    tool(
      'check_scene',
      'Check an explainer scene: code checks for its component file (type-check, and the determinism and tokens-only lint: colours, fonts, eases and spacing only from the SDK), frames rendered in the tutorial just after each beat (plus start and end), a determinism re-render, the brand check on every frame of the scene (the demo-video identity: text under 24 px, orange text or fills, fonts and weights, colours off the palette, the ground, a typed company name, outside the 7% margins or in the caption zone, text spilling out of or touching its box, cut off or shortened with "…", text over text, text that drifts or rests on half pixels), and how the beats line up with the narration (or voice-over). Frames come as one contact sheet; frames: "all" sends every frame at full size for the review before explainer_done. Run it after every change to the scene; during the storyboard its frames become the review cards.',
      { sceneId: z.string(), frames: z.enum(['sheet', 'all']).default('sheet') },
      async ({ sceneId, frames }) => {
        try {
          const r = await ctx.checkScene(sceneId);
          await ctx.explainers.attachFrames(ctx.slug, sceneId, r.frames, r.ok);
          if (frames === 'all') reviews.set(`${ctx.slug}/${sceneId}`, { stamp: r.stamp, ok: r.ok });
          const lines = [
            r.ok
              ? `✓ ${r.component} in ${r.sceneId} passed every check.`
              : `✗ ${r.component} in ${r.sceneId}: ${r.problems.length} problem(s) and/or alignment warnings.`,
            ...r.problems.map((p) => `- [${p.stage}]${p.line ? ` line ${p.line}` : ''} ${p.message}`),
            `Beats (${r.voiced ? 'from the voice-over' : 'estimated from the narration text'}):`,
            ...r.alignment.map((a) => `  ${a}`),
            `Frames (scene runs ${r.span.start.toFixed(2)}–${r.span.end.toFixed(2)} s): ${r.frames.map((f) => `${f.label} ${(f.t - r.span.start).toFixed(2)} s`).join(', ')}. The contact sheet shows them left to right, top to bottom.`,
          ];
          if (frames === 'all') {
            lines.push(
              'Review every frame below at full size against the demo-video identity checklist: text that overflows, is cut off, touches a border or sits on something; boxes, lines and text that should line up but don\'t (shared edges, centres, equal gaps and padding); lines that miss a box edge; anything off the 7% margins or in the caption zone; a beat that shows the wrong thing, or reads as a slide of text instead of a motion graphic with this tutorial\'s names and a relatable picture. Fix only what you find, then run check_scene({"sceneId": "' +
                sceneId +
                '", "frames": "all"}) again until it passes and every frame looks right.',
            );
            const shots = await Promise.all(r.frames.map((f) => frameJpeg(f.png)));
            return {
              content: [
                { type: 'text' as const, text: lines.join('\n') },
                ...r.frames.flatMap((f, i) => [
                  {
                    type: 'text' as const,
                    text: `Frame ${i + 1}: ${f.label} at ${(f.t - r.span.start).toFixed(2)} s`,
                  },
                  { type: 'image' as const, data: shots[i]!.toString('base64'), mimeType: 'image/jpeg' },
                ]),
              ],
            };
          }
          return {
            content: [
              { type: 'text' as const, text: lines.join('\n') },
              ...(r.sheet
                ? [{ type: 'image' as const, data: r.sheet.toString('base64'), mimeType: 'image/jpeg' }]
                : []),
            ],
          };
        } catch (e) {
          return fail(msg(e));
        }
      },
    ),
    tool(
      'explainer_done',
      'Tell the Studio an explainer is finished (built, voiced, checked). The summary is shown to the user. It needs a passing check_scene({sceneId, frames: "all"}) review of the scene as it is now. If something truly can\'t be fixed after that review, say what and why in unresolved; it is shown to the user.',
      {
        sceneId: z.string(),
        summary: z.string().max(600),
        unresolved: z.string().max(400).optional(),
      },
      async ({ sceneId, summary, unresolved }) => {
        try {
          const review = reviews.get(`${ctx.slug}/${sceneId}`);
          const now = await ctx.sceneStamp(sceneId);
          if (!review || review.stamp !== now)
            return fail(
              `Not finished: review the scene as it is now first. Run check_scene({"sceneId": "${sceneId}", "frames": "all"}), look at every frame for overflow, cut-off or overlapping text, misalignment and guideline problems, fix them, and run it again until it passes. ${review ? 'The scene changed since the last review.' : 'There is no full review yet.'}`,
            );
          if (!review.ok && !unresolved?.trim())
            return fail(
              `Not finished: the last review of ${sceneId} found problems. Fix them and run check_scene({"sceneId": "${sceneId}", "frames": "all"}) again. If one truly can't be fixed, finish with unresolved saying which and why.`,
            );
          await ctx.explainers.done(
            ctx.slug,
            sceneId,
            unresolved?.trim() ? `${summary} Not fixed: ${unresolved.trim()}` : summary,
          );
          return { content: [{ type: 'text' as const, text: 'Recorded. Finish your turn.' }] };
        } catch (e) {
          return fail(msg(e));
        }
      },
    ),
  ];
}
