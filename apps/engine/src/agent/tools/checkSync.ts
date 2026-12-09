import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { fail, type ToolContext } from './context';

/**
 * check_sync: the voice-over against the picture, action by action, with frames at the actions.
 * The agent goes through it step by step and aligns them with freezes, cuts of dead time and
 * moved lines, never with speed-ups.
 */
export function checkSyncTools(ctx: ToolContext) {
  return [
    tool(
      'check_sync',
      "Check that the voice-over and the picture are in sync, frame by frame. For every step: its voice lines (output times) and every click, key press and typed value shown, at its output time, next to the word that names it (its cue word in a paced take, otherwise the first word of the line matching its label), how far before (-) or after (+) the word it happens, and the words being spoken at that moment. It lists what is out of sync: actions more than 0.3 s before or 0.6 s after their word, lines still speaking into the next step, and any sped-up recording. It returns a contact sheet of the frames at the actions (the out-of-sync ones first, at most 12; pass steps to see those steps' actions). Look at each frame: is what the voice says at that moment what the viewer sees?",
      { steps: z.array(z.string()).optional() },
      async ({ steps }) => {
        try {
          const r = await ctx.checkSync(steps);
          const text = [
            r.text,
            r.labels.length
              ? `Frames (${r.labels.length} of ${r.total} actions, left to right, top to bottom): ${r.labels.join(' · ')}`
              : 'No frames: no clicks or keys in these steps.',
          ].join('\n\n');
          return {
            content: [
              { type: 'text' as const, text },
              ...(r.sheet
                ? [{ type: 'image' as const, data: r.sheet.toString('base64'), mimeType: 'image/jpeg' }]
                : []),
            ],
          };
        } catch (e) {
          return fail(e instanceof Error ? e.message : String(e));
        }
      },
    ),
  ];
}
