import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  createSdkMcpServer,
  query,
  tool,
  type CanUseTool,
  type Options,
} from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { buildTimeMap, hashString, type BrandItem, type BrandRange, type Timeline } from '@studio/core';
import type { RenderedFrame } from '@studio/exporters/node';
import { claudeEnv, type ClaudeChoice } from './agent/session';
import { normalize } from './agent/events';
import { contactSheet } from './overlayCheck';

/**
 * The brand check's optional review by eye: a one-off agent run that looks at contact sheets of
 * the moments that matter (scene starts and middles, overlays coming in, step starts) next to the
 * identity skill and the kit, and reports what breaks the identity with report_brand_issue. It
 * only reads and reports; fixing is the user's choice (they send items like measured ones).
 */

export interface BrandEyesDeps {
  workspace: string;
  dir(slug: string): string;
  render(slug: string, times: number[]): Promise<RenderedFrame[]>;
  claude(): Promise<ClaudeChoice>;
  model(): Promise<string>;
  skills(): Promise<string[]>;
  /** The kit's HTML reference, when it is on this machine. */
  kit: string | null;
  activity(slug: string, text: string): void;
  /** Replaces the SDK's `query` in tests. */
  query?: typeof query;
}

const READ_TOOLS = ['Read', 'Glob', 'Grep'];
const REPORT_TOOL = 'mcp__brand__report_brand_issue';
const PER_SHEET = 9;
const MAX_FRAMES = 54;
/** Samples closer than this are one moment. */
const MIN_GAP = 1.5;
/** A sample every this many seconds where nothing else is picked. */
const FILL = 5;

const fmt = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

/** The moments worth a look in [from, to]: scene starts and middles, overlays coming in, step starts, then a steady fill. */
export function eyeTimes(tl: Timeline, range: BrandRange): number[] {
  const tm = buildTimeMap(tl);
  const end = Math.min(range.to, tm.duration - 0.05);
  const key: number[] = [];
  const scenes = new Map(tm.scenes.map((x) => [x.sceneId, { from: x.start, to: x.end }]));
  for (const s of tl.scenes) {
    const span = scenes.get(s.id);
    if (!span) continue;
    if (s.kind === 'explainer') key.push(span.from + 0.8, (span.from + span.to) / 2, span.to - 0.6);
    else key.push(span.from + 1);
  }
  for (const o of tl.overlays) if (o.author !== 'auto') key.push(o.start + 0.6, (o.start + o.end) / 2);
  for (const s of tl.steps) {
    const at = tm.toOutput(s.take, s.from)[0];
    if (at !== undefined) key.push(at + 1);
  }
  const picked: number[] = [];
  const add = (t: number) => {
    if (t < range.from || t > end || picked.some((p) => Math.abs(p - t) < MIN_GAP)) return;
    picked.push(Math.round(t * 100) / 100);
  };
  for (const t of key.sort((a, b) => a - b)) add(t);
  for (let t = range.from + FILL / 2; t <= end; t += FILL) add(t);
  picked.sort((a, b) => a - b);
  if (picked.length <= MAX_FRAMES) return picked;
  // Too many: keep an even spread.
  return Array.from({ length: MAX_FRAMES }, (_, i) => picked[Math.floor((i * picked.length) / MAX_FRAMES)]!);
}

export function eyeInstruction(opts: {
  skillDir: string;
  kit: string | null;
  sheets: { file: string; times: number[] }[];
  ground: string;
  range: BrandRange | null;
}): string {
  return [
    '[Brand check · review by eye]',
    `Review a Choreo Labs demo video against its identity${opts.range ? ` (only ${fmt(opts.range.from)}–${fmt(opts.range.to)})` : ''}. This turn only reviews: do not change any file, the timeline or a component. Report each problem with report_brand_issue; the user decides what to fix.`,
    `The reference: ${opts.skillDir}/SKILL.md (read it first, all of it), and ${opts.skillDir}/reference/ (tokens and components)${opts.kit ? `. The kit's HTML is ${opts.kit}: it is large, so Grep it for the part you need instead of reading it whole` : ''}.`,
    `The video's ground is ${opts.ground === 'blackout' ? 'Blackout (#050A1C)' : 'Mist (#EAF6FF)'}. Frames are 1920×1080; each contact sheet has up to ${PER_SHEET} frames, 3 per row, 640×360 each, left to right then down.`,
    'The contact sheets (Read each one):\n' +
      opts.sheets
        .map((s) => `- ${s.file}: ${s.times.map((t, i) => `#${i + 1} ${t.toFixed(2)} s`).join(', ')}`)
        .join('\n'),
    [
      'Look for what the engine cannot measure: layout and hierarchy (one thing that matters per frame, Cobalt on it), spacing and alignment against the kit, colours that look off the palette, a ground that is not flat, crowded or empty frames, diagrams that read badly, icons or logos drawn wrong, pointers or highlights on the wrong thing, anything that looks unlike the kit.',
      'Skip what the engine already measures on every frame (text under 24 px, orange text, text cut off or spilling, the caption zone, margins, fonts and weights, drifting text) unless it is glaring.',
      'For each problem: from and to in seconds (the moment you saw it; widen it if neighbouring frames show the same), the box on the 1920×1080 frame when it is one place (sheet pixels within a frame × 3), a short message naming what is wrong and what the identity asks for, and the severity (error when it clearly breaks a rule, warning for taste).',
      'Report a problem once, even when several frames show it. If the video follows the identity, report nothing.',
      'Finish with one sentence saying how close the video is to the identity.',
    ].join('\n'),
  ].join('\n\n');
}

const IssueInput = {
  from: z.number().min(0).describe('Seconds where the problem starts'),
  to: z.number().min(0).describe('Seconds where it ends'),
  box: z
    .object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() })
    .optional()
    .describe('Where on the 1920×1080 frame, when it is one place'),
  message: z
    .string()
    .min(3)
    .describe('What is wrong and what the identity asks for, in one or two sentences'),
  severity: z.enum(['error', 'warning']),
};

/** The explainer scene (or overlay) on screen at t, for naming the file to fix. */
export function targetAt(tl: Timeline, t: number): BrandItem['target'] {
  const tm = buildTimeMap(tl);
  // The incoming scene during a transition.
  const span = tm.scenes.findLast((x) => t >= x.start && t < x.end);
  const scene = span && tl.scenes.find((s) => s.id === span.sceneId);
  if (scene?.kind === 'explainer') return { id: scene.id, component: scene.component };
  const o = tl.overlays.find((x) => x.author !== 'auto' && t >= x.start && t <= x.end);
  return o ? { id: o.id, component: o.component } : null;
}

/** One reported issue as a report item. */
export function eyeItem(
  tl: Timeline,
  range: BrandRange,
  input: { from: number; to: number; box?: BrandItem['box']; message: string; severity: 'error' | 'warning' },
): BrandItem {
  const from = Math.max(range.from, Math.min(input.from, input.to));
  const to = Math.min(range.to, Math.max(input.from, input.to, from + 0.1));
  const fingerprint = hashString(
    `visual|${input.message
      .toLowerCase()
      .replace(/[^a-z]+/g, ' ')
      .trim()}`,
  );
  return {
    id: `${fingerprint}-${Math.round(from * 1000)}`,
    fingerprint,
    rule: 'visual',
    severity: input.severity,
    source: 'visual',
    from,
    to,
    target: targetAt(tl, from),
    box: input.box ?? null,
    message: input.message.trim(),
    image: null,
    status: 'open',
  };
}

export class BrandEyes {
  constructor(private readonly deps: BrandEyesDeps) {}

  /**
   * Renders contact sheets of `range`, runs the review and returns its items (open, source
   * visual). When the agent can't run or stops early, returns what it reported with a note.
   */
  async review(
    slug: string,
    tl: Timeline,
    range: BrandRange,
    opts: {
      whole: boolean;
      signal: AbortSignal;
      progress: (done: number, total: number, message: string) => void;
    },
  ): Promise<{ items: BrandItem[]; note?: string }> {
    const claude = await this.deps.claude();
    if (!claude.executable)
      return { items: [], note: 'Claude Code was not found, so the review by eye did not run.' };
    const times = eyeTimes(tl, range);
    if (!times.length) return { items: [] };

    // Contact sheets, written to the project so the agent can Read them.
    const dir = path.join(this.deps.dir(slug), '.studio', 'brand', 'eye');
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    const sheets: { file: string; times: number[] }[] = [];
    for (let i = 0; i < times.length; i += PER_SHEET) {
      if (opts.signal.aborted) throw new Error('stopped');
      const part = times.slice(i, i + PER_SHEET);
      opts.progress(i, times.length, `Drawing frames to look at (${i + part.length} of ${times.length})`);
      const frames = await this.deps.render(slug, part);
      const sheet = await contactSheet(frames.map((f) => ({ png: f.png, label: `${f.t.toFixed(2)} s` })));
      const file = path.join(dir, `sheet-${sheets.length + 1}.jpg`);
      await writeFile(file, sheet);
      sheets.push({ file, times: part });
    }

    const items: BrandItem[] = [];
    const server = createSdkMcpServer({
      name: 'brand',
      version: '0.1.0',
      alwaysLoad: true,
      tools: [
        tool(
          'report_brand_issue',
          'Report one place where the video breaks the Choreo Labs demo-video identity. Only reports: nothing is changed.',
          IssueInput,
          async (input) => {
            const item = eyeItem(tl, range, input);
            if (!items.some((i) => i.id === item.id)) items.push(item);
            return { content: [{ type: 'text', text: `Reported (${items.length} so far).` }] };
          },
        ),
      ],
    });
    const canUseTool: CanUseTool = async (name, input) =>
      READ_TOOLS.includes(name) || name === REPORT_TOOL
        ? { behavior: 'allow', updatedInput: input }
        : { behavior: 'deny', message: 'The review by eye only reads and reports.' };
    const abort = new AbortController();
    const onStop = () => abort.abort();
    opts.signal.addEventListener('abort', onStop);
    const options: Options = {
      cwd: this.deps.workspace,
      additionalDirectories: [dir, ...(this.deps.kit ? [path.dirname(this.deps.kit)] : [])],
      settingSources: ['project'],
      strictMcpConfig: true,
      settings: { disableClaudeAiConnectors: true, disableBundledSkills: true },
      skills: await this.deps.skills().catch(() => []),
      model: await this.deps.model(),
      permissionMode: 'default',
      tools: [...READ_TOOLS],
      allowedTools: [...READ_TOOLS, REPORT_TOOL],
      mcpServers: { brand: server },
      canUseTool,
      maxTurns: 60,
      abortController: abort,
      env: claudeEnv(claude),
      pathToClaudeCodeExecutable: claude.executable,
      stderr: (data: string) => {
        const line = data.trim();
        if (line) console.error(`[brand ${slug}] ${line}`);
      },
    };
    const prompt = eyeInstruction({
      skillDir: path.join(this.deps.workspace, '.claude', 'skills', 'choreo-labs-demo-video-identity'),
      kit: this.deps.kit,
      sheets,
      ground: tl.ground ?? 'mist',
      range: opts.whole ? null : range,
    });
    let note: string | undefined;
    opts.progress(0, 1, 'The agent is looking at the frames');
    try {
      for await (const m of (this.deps.query ?? query)({ prompt, options })) {
        for (const e of normalize(m, false)) {
          if (e.kind === 'tool_use') {
            const text =
              e.name === REPORT_TOOL
                ? `Found ${items.length + 1} by eye`
                : `${e.name} ${path.basename(e.summary)}`.trim();
            this.deps.activity(slug, text);
            opts.progress(items.length, items.length + 1, `The agent is looking: ${text}`);
          } else if (e.kind === 'result' && !e.ok)
            note = `The review by eye stopped early: ${e.text || e.subtype}.`;
        }
      }
    } catch (e) {
      if (!opts.signal.aborted)
        note = `The review by eye stopped early: ${e instanceof Error ? e.message : String(e)}`;
    } finally {
      opts.signal.removeEventListener('abort', onStop);
    }
    if (opts.signal.aborted) throw new Error('stopped');
    return { items, ...(note ? { note } : {}) };
  }
}
