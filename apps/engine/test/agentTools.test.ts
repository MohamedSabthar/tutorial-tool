import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sampleTimeline } from '@studio/core';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { ProjectStore } from '../src/projects';
import { TimelineStore } from '../src/timeline';
import { startOverlayServer, type OverlayServer } from '../src/overlayServer';
import { loadCatalog } from '../src/agent/catalog';
import type { ToolContext } from '../src/agent/tools/context';
import { timelineTools } from '../src/agent/tools/timeline';
import { projectTools } from '../src/agent/tools/project';
import { frameTools } from '../src/agent/tools/frames';
import { voTools } from '../src/agent/tools/vo';
import { editingTools } from '../src/agent/tools/editing';
import { explainerTools } from '../src/agent/tools/insertExplainer';
import { RecordingEdits, TimingFit } from '../src/timing';
import { Voiceover } from '../src/vo';
import { annotationMessage } from '../src/agent/annotationContext';
import { buildTimeMap, voiceSpans } from '@studio/core';

let ws: string;
let server: OverlayServer;
let ctx: ToolContext;
let store: ProjectStore;
let timelines: TimelineStore;
let run = 'agent-run-1';
let vo: Voiceover;
const ttsCalls: { text: string; previousText?: string; nextText?: string }[] = [];
const changes: { author: string }[] = [];

const CUSTOM = `import { z } from 'zod';
export const meta = {
  name: 'CodeCallout',
  description: 'A callout with code',
  props: z.object({ title: z.string(), code: z.string().default('') }),
};
export default function CodeCallout() { return null; }
`;

beforeAll(async () => {
  ws = await mkdtemp(path.join(os.tmpdir(), 'studio-tools-'));
  store = new ProjectStore(ws);
  const project = await store.create({ title: 'Tools test', product: 'wso2-integrator' });
  const dir = store.dir(project.slug);
  await writeFile(path.join(dir, 'tutorial.json'), JSON.stringify(sampleTimeline()));
  await mkdir(path.join(ws, 'overlays'), { recursive: true });
  await writeFile(path.join(ws, 'overlays', 'CodeCallout.tsx'), CUSTOM);
  // A 60 s take with recorder events for s3.
  await mkdir(path.join(dir, 'recordings', 'take-1'), { recursive: true });
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc=size=320x180:rate=5:duration=60',
    '-pix_fmt',
    'yuv420p',
    path.join(dir, 'recordings', 'take-1', 'video.mp4'),
  ]);
  const events = [
    { kind: 'step-start', t: 30, stepId: 's3', title: 'Set the base path' },
    {
      kind: 'mouse',
      t: 31,
      points: [
        [31, 0, 0],
        [31.5, 50, 60],
        [32, 100, 120],
      ],
    },
    {
      kind: 'click',
      t: 32,
      stepId: 's3',
      target: 'textbox "Service Base Path"',
      x: 100,
      y: 120,
      bbox: { x: 80, y: 110, w: 200, h: 24 },
    },
    { kind: 'step-end', t: 45, stepId: 's3' },
  ];
  await writeFile(
    path.join(dir, 'recordings', 'take-1', 'events.jsonl'),
    events.map((e) => JSON.stringify(e)).join('\n') + '\n',
  );
  server = await startOverlayServer(ws, () => {});
  timelines = new TimelineStore(store, (e) => changes.push(e));
  ctx = {
    slug: project.slug,
    seriesCard: async () => '',
    store,
    timelines,
    catalog: () => loadCatalog(server, project.slug),
    runId: () => run,
    runner: null as never,
    docs: null as never,
    pipeline: null as never,
    voiceover: null as never,
    edits: null as never,
    fit: null as never,
    checkOverlay: null as never,
    checkScene: null as never,
    sceneStamp: null as never,
    checkSync: null as never,
    checkVideo: null as never,
    explainers: null as never,
    onTake: () => {},
  };
  // A fake ElevenLabs: a real 1.2 s MP3 (ffmpeg sine) and evenly spread character timings.
  ttsCalls.length = 0;
  ctx.voiceover = vo = new Voiceover({
    store,
    timelines,
    tts: {
      synthesize: async (slug, input) => {
        ttsCalls.push(input);
        const rel = `audio/${input.text.length}-${ttsCalls.length}.mp3`;
        await mkdir(path.join(store.dir(slug), 'audio'), { recursive: true });
        execFileSync('ffmpeg', [
          '-v',
          'error',
          '-y',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=440:duration=1.2',
          path.join(store.dir(slug), rel),
        ]);
        const chars = [...input.text];
        const step = 1.2 / chars.length;
        return {
          hash: 'h',
          audio: rel,
          audioPath: '',
          duration: 1.2,
          cached: false,
          alignment: {
            chars,
            starts: chars.map((_, i) => i * step),
            ends: chars.map((_, i) => (i + 1) * step),
          },
        };
      },
    },
  });
}, 30000);

afterAll(async () => {
  await server.close();
  await rm(ws, { recursive: true, force: true });
});

const tools = () => [
  ...timelineTools(ctx),
  ...projectTools(ctx),
  ...frameTools(ctx),
  ...voTools(ctx),
  ...editingTools(ctx),
];
async function call(name: string, args: Record<string, unknown> = {}): Promise<CallToolResult> {
  const t = tools().find((x) => x.name === name);
  if (!t) throw new Error(`no tool ${name}`);
  return t.handler(args as never, {});
}
const text = (r: CallToolResult) => (r.content.find((c) => c.type === 'text') as { text: string }).text;

describe('studio tools', () => {
  it('lists core, workspace and project components with prop schemas', async () => {
    const list = JSON.parse(text(await call('list_overlays', {}))) as {
      id: string;
      props: { properties?: object };
    }[];
    const ids = list.map((e) => e.id);
    expect(ids).toContain('core:TitleCard');
    expect(ids).toContain('workspace:CodeCallout');
    const custom = list.find((e) => e.id === 'workspace:CodeCallout')!;
    expect(Object.keys(custom.props.properties ?? {})).toEqual(['title', 'code']);
    const filtered = JSON.parse(text(await call('list_overlays', { query: 'TitleCard' }))) as {
      id: string;
    }[];
    expect(filtered.map((e) => e.id)).toEqual(['core:TitleCard']);
  });

  it('summarizes the timeline with output times and overlay indexes', async () => {
    const s = JSON.parse(text(await call('get_timeline', { detail: 'summary' })));
    expect(s.steps.map((x: { id: string }) => x.id)).toEqual(['s1', 's2', 's3']);
    expect(s.overlays.map((o: { index: number; id: string }) => [o.index, o.id])).toEqual([
      [0, 'ov-1'],
      [1, 'ov-2'],
    ]);
    const ranged = JSON.parse(text(await call('get_timeline', { from: 35, to: 50 })));
    expect(ranged.overlays.map((o: { id: string }) => o.id)).toEqual(['ov-2']);
  });

  it('applies a valid patch as the agent, grouped by run, and undo removes it', async () => {
    const r = await call('apply_timeline_patch', {
      patch: [
        {
          op: 'add',
          path: '/overlays/-',
          value: {
            id: 'ov-agent',
            component: 'core:TitleCard',
            start: 0,
            end: 3,
            props: { title: 'HTTP services' },
          },
        },
      ],
      label: 'Add title card',
    });
    expect(r.isError).toBeFalsy();
    const { timeline } = await timelines.get(ctx.slug);
    expect(timeline.overlays.at(-1)).toMatchObject({ id: 'ov-agent', author: 'agent' });
    expect(changes.at(-1)).toMatchObject({ author: 'agent' });
    // A second patch in the same run joins the same undo step.
    await call('apply_timeline_patch', {
      patch: [{ op: 'replace', path: '/overlays/2/end', value: 4 }],
    });
    await timelines.undo(ctx.slug);
    expect((await timelines.get(ctx.slug)).timeline.overlays.map((o) => o.id)).toEqual(['ov-1', 'ov-2']);
    run = 'agent-run-2';
  });

  it('rejects unknown components and bad props with a message the agent can act on', async () => {
    const unknown = await call('apply_timeline_patch', {
      patch: [
        { op: 'add', path: '/overlays/-', value: { id: 'x', component: 'core:Nope', start: 0, end: 1 } },
      ],
    });
    expect(unknown.isError).toBe(true);
    expect(text(unknown)).toMatch(/unknown component "core:Nope". Available: .*core:TitleCard/);
    const bad = await call('apply_timeline_patch', {
      patch: [
        {
          op: 'add',
          path: '/overlays/-',
          value: { id: 'y', component: 'workspace:CodeCallout', start: 0, end: 1, props: {} },
        },
      ],
    });
    expect(text(bad)).toMatch(/props for workspace:CodeCallout: .*title/);
    const pointer = await call('apply_timeline_patch', { patch: [{ op: 'remove', path: '/overlays/9' }] });
    expect(text(pointer)).toMatch(/Patch rejected/);
    expect((await timelines.get(ctx.slug)).timeline.overlays).toHaveLength(2);
  });

  it('returns one step’s recorder events with mouse paths condensed', async () => {
    const r = JSON.parse(text(await call('get_events', { stepId: 's3' })));
    expect(r.events.map((e: { kind: string }) => e.kind)).toEqual([
      'step-start',
      'mouse',
      'click',
      'step-end',
    ]);
    expect(r.events[1]).toMatchObject({ points: 3, from: [31, 0, 0], to: [32, 100, 120] });
    expect((await call('get_events', { stepId: 'zz' })).isError).toBe(true);
  });

  it('captures a recorded frame (optionally a region) and refuses explainer time', async () => {
    const r = await call('capture_frame', { t: 5 });
    const img = r.content.find((c) => c.type === 'image') as { data: string; mimeType: string };
    expect(img.mimeType).toBe('image/jpeg');
    expect(Buffer.from(img.data, 'base64').subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(text(r)).toMatch(/take-1 at 5 s/);
    const crop = await call('capture_frame', { t: 5, region: { x: 0, y: 0, w: 100, h: 50 } });
    expect(crop.isError).toBeFalsy();
    // sc-1 is 32 s; the explainer follows the 1 s transition.
    const explainer = await call('capture_frame', { t: 36 });
    expect(text(explainer)).toMatch(/explainer scene "sc-2"/);
  });

  it('voices step narration into timeline lines with word timings, and computes waveform peaks', async () => {
    const slug = ctx.slug;
    expect(text(await call('generate_voiceover'))).toMatch(/Choose a voice/);
    await store.saveBrief(slug, { ...(await store.readBrief(slug)), voice: 'voice-1' });
    await timelines.patch(
      slug,
      [
        { op: 'replace', path: '/steps/0/narration', value: 'Open the project.' },
        { op: 'replace', path: '/steps/1/narration', value: 'Add an HTTP service.' },
      ],
      { author: 'user' },
    );
    run = 'agent-run-vo';
    const r = JSON.parse(text(await call('generate_voiceover'))) as {
      lines: { stepId: string }[];
      skipped: { stepId: string }[];
    };
    // Steps with narration, then the explainer sc-2's two narration lines.
    expect(r.lines.map((l) => l.stepId)).toEqual(['s1', 's2', 'sc-2', 'sc-2']);
    expect(r.skipped).toEqual([{ stepId: 's3', reason: 'no narration' }]);
    expect(ttsCalls[0]).toMatchObject({ text: 'Open the project.', nextText: 'Add an HTTP service.' });
    expect(ttsCalls[1]).toMatchObject({ previousText: 'Open the project.' });

    const { timeline } = await timelines.get(slug);
    expect(timeline.voice.map((v) => [v.id, v.owner, v.start, v.duration])).toEqual([
      ['vo-s1', 's1', 0.25, 1.2],
      ['vo-s2', 's2', 0.25, 1.2],
      // Explainer lines play one after another inside the scene.
      ['vo-sc-2-0', 'sc-2', 0.4, 1.2],
      ['vo-sc-2-1', 'sc-2', 1.9, 1.2],
    ]);
    expect(timeline.voice[1]!.words.map((w) => w.w)).toEqual(['Add', 'an', 'HTTP', 'service.']);
    const spans = voiceSpans(timeline, buildTimeMap(timeline));
    expect(spans.filter((x) => x.line.owner !== 'sc-2').map((x) => x.start)).toEqual([0.25, 10.25]);

    // Redo one step: the other line stays.
    await call('generate_voiceover', { stepIds: ['s1'] });
    expect((await timelines.get(slug)).timeline.voice.map((v) => v.id).sort()).toEqual([
      'vo-s1',
      'vo-s2',
      'vo-sc-2-0',
      'vo-sc-2-1',
    ]);
    expect((await call('generate_voiceover', { stepIds: ['s9'] })).isError).toBe(true);

    const peaks = await vo.peaks(slug, timeline.voice[0]!.audio!);
    expect(peaks.rate).toBe(50);
    expect(Math.abs(peaks.peaks.length - 60)).toBeLessThanOrEqual(3);
    expect(Math.max(...peaks.peaks)).toBeCloseTo(0.125, 1); // ffmpeg sine amplitude
    await expect(vo.peaks(slug, '../tutorial.json')).rejects.toThrow(/audio/);
  });

  it('keeps the lines but reports a failed timing fit, and the agent tool says not to call it done', async () => {
    const slug = ctx.slug;
    const failing = new Voiceover({
      store,
      timelines,
      tts: vo['deps'].tts,
      after: async () => {
        throw new Error('scenes.0.segments.1.rate: Too big');
      },
    });
    const r = await failing.generate(slug, { stepIds: ['s1'] });
    expect(r.fitError).toMatch(/Too big/);
    expect(r.lines.map((l) => l.stepId)).toEqual(['s1']);
    expect((await timelines.get(slug)).timeline.voice.some((v) => v.id === 'vo-s1')).toBe(true);

    const real = ctx.voiceover;
    ctx.voiceover = failing;
    try {
      const out = await call('generate_voiceover', { stepIds: ['s1'] });
      expect(out.isError).toBe(true);
      expect(text(out)).toMatch(
        /saved, but the timing fit .* failed[\s\S]*Don't report the voice-over as done/,
      );
    } finally {
      ctx.voiceover = real;
    }
  });

  it('adds, rewrites, moves and deletes hand-written voice lines; regenerating keeps them', async () => {
    const slug = ctx.slug;
    // s1 shows from 0 s and s2 from 10 s of output.
    const { line } = await vo.addLine(slug, { text: 'Note the port number.', at: 4 });
    expect(line).toMatchObject({ owner: 's1', start: 4, duration: 1.2, manual: true });
    expect(ttsCalls.at(-1)).toMatchObject({ text: 'Note the port number.' });
    let tl = (await timelines.get(slug)).timeline;
    expect(tl.captions.some((c) => c.text.includes('port number'))).toBe(true);

    // New text is voiced again; a move re-attaches the line to the step showing there.
    await vo.editLine(slug, { id: line.id, text: 'Note the port.' });
    const moved = (await vo.editLine(slug, { id: line.id, at: 12.5 })).line;
    expect(moved).toMatchObject({ owner: 's2', start: 2.5, text: 'Note the port.', manual: true });

    // Generating the whole voice-over again keeps the hand-written line.
    await call('generate_voiceover');
    tl = (await timelines.get(slug)).timeline;
    expect(tl.voice.find((v) => v.id === line.id)).toMatchObject({ owner: 's2', start: 2.5 });
    expect(tl.voice.filter((v) => v.owner === 's2')).toHaveLength(2);

    await vo.removeLine(slug, { id: line.id });
    tl = (await timelines.get(slug)).timeline;
    expect(tl.voice.some((v) => v.id === line.id)).toBe(false);
    expect(tl.captions.some((c) => c.text.includes('Note the port'))).toBe(false);
    await expect(vo.removeLine(slug, { id: line.id })).rejects.toThrow(/no voice line/);
  });

  it('lists silent stretches and re-fits the timing for the agent', async () => {
    ctx.fit = new TimingFit({ store, timelines });
    const r = JSON.parse(text(await call('find_silences', { minSeconds: 1 }))) as {
      count: number;
      silences: { start: number; end: number; owner: { id: string } | null; idle: boolean }[];
    };
    expect(r.count).toBe(r.silences.length);
    expect(r.count).toBeGreaterThan(0);
    for (const s of r.silences) expect(s.end - s.start).toBeGreaterThanOrEqual(1);
    const fit = JSON.parse(text(await call('fit_timing'))) as { before: number; after: number };
    expect(fit.after).toBeGreaterThan(0);
    // Later tests rely on the unfitted times.
    await timelines.undo(ctx.slug);
  });

  it('edits the recording and voice lines in output time with the editing tools', async () => {
    ctx.edits = new RecordingEdits(new TimingFit({ store, timelines }), { store, timelines });
    const pieces = async () =>
      JSON.parse(text(await call('get_timeline'))) as {
        pieces: { start: number; end: number; kind: string; rate?: number; manual?: boolean }[];
        cuts: { at: number; removed: number }[];
        voiceLines: { id: string; start: number; manual?: boolean }[];
      };

    expect(text(await call('edit_recording', { from: 2, to: 6, action: 'speed' }))).toMatch(/Give a rate/);
    expect((await call('edit_recording', { from: 2, to: 6, action: 'speed', rate: 2 })).isError).toBeFalsy();
    let tl = await pieces();
    expect(tl.pieces).toContainEqual({ start: 2, end: 4, kind: 'speed', rate: 2, manual: true });

    await call('edit_recording', { from: 6, to: 8, action: 'remove' });
    tl = await pieces();
    // After the 2× piece (output 2–4 s), output 6–8 s is take 8–10 s: the cut sits at 6 s.
    expect(tl.cuts).toEqual([{ at: 6, removed: 2 }]);
    await call('restore_cut', { at: 6.2 });
    expect((await pieces()).cuts).toEqual([]);
    expect((await call('restore_cut', { at: 6.2 })).isError).toBe(true);

    await call('freeze_frame', { at: 9, seconds: 1.5 });
    expect((await pieces()).pieces.some((p) => p.kind === 'hold' && p.manual)).toBe(true);

    const added = JSON.parse(text(await call('add_voice_line', { text: 'Watch the port.', at: 3 }))) as {
      line: { id: string };
    };
    expect((await pieces()).voiceLines).toContainEqual(
      expect.objectContaining({ id: added.line.id, start: 3, manual: true }),
    );
    // A second line 0.5 s later plays over the first (each is 1.2 s): get_timeline says so.
    const second = JSON.parse(text(await call('add_voice_line', { text: 'And the path.', at: 3.5 }))) as {
      line: { id: string };
    };
    const both = (await pieces()).voiceLines as unknown as { id: string; playsOver?: string[] }[];
    expect(both.find((v) => v.id === added.line.id)?.playsOver).toEqual([second.line.id]);
    await call('remove_voice_line', { id: second.line.id });
    expect(text(await call('edit_voice_line', { id: added.line.id }))).toMatch(/new text/);
    await call('remove_voice_line', { id: added.line.id });
    expect((await pieces()).voiceLines.some((v) => v.id === added.line.id)).toBe(false);
  });

  it('builds one agent message per batch of annotations, with frames and context', async () => {
    const slug = ctx.slug;
    await timelines.patch(
      slug,
      [
        { op: 'replace', path: '/steps/2/narration', value: 'Set the base path.' },
        {
          op: 'add',
          path: '/annotations/-',
          value: {
            id: 'an-1',
            t: 40,
            shape: { kind: 'rect', x: 600, y: 300, w: 300, h: 80 },
            comment: 'Add a callout here explaining the base path',
            status: 'open',
          },
        },
        {
          op: 'add',
          path: '/annotations/-',
          value: { id: 'an-2', t: 5, shape: { kind: 'point', x: 100, y: 100 }, comment: '', status: 'open' },
        },
      ],
      { author: 'user' },
    );
    const { timeline } = await timelines.get(slug);
    await expect(annotationMessage({ timeline, projectDir: store.dir(slug), events: [] })).rejects.toThrow(
      /Write what should change/,
    );
    const m = await annotationMessage({ timeline, projectDir: store.dir(slug), events: [], ids: ['an-1'] });
    expect(m.ids).toEqual(['an-1']);
    expect(m.text).toContain('Instruction: Add a callout here explaining the base path');
    expect(m.text).toContain('Step 3 "Set the base path" (s3)');
    expect(m.text).toContain('Narration: "Set the base path."');
    expect(m.text).toMatch(/overlay rect \{x: \d+, y: \d+, w: 300, h: 80\}/);
    expect(m.text).toContain('ov-2 workspace:CodeCallout');
    expect(m.images).toHaveLength(2);
    for (const im of m.images)
      expect(Buffer.from(im.data, 'base64').subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
  });
  it('refuses an agent change to the ground, and takes the same change from the user', async () => {
    const slug = ctx.slug;
    const ground = (await timelines.get(slug)).timeline.ground;
    const other = ground === 'blackout' ? 'mist' : 'blackout';
    await expect(
      timelines.patch(slug, [{ op: 'replace', path: '/ground', value: other }], { author: 'agent' }),
    ).rejects.toThrow(/demo-video identity/);
    await timelines.patch(slug, [{ op: 'replace', path: '/ground', value: other }], { author: 'user' });
    await timelines.patch(slug, [{ op: 'replace', path: '/ground', value: ground }], { author: 'user' });
  });
  it('sends a brand check item with its rule, the guideline, the component file and its frame', async () => {
    const slug = ctx.slug;
    const dir = store.dir(slug);
    await mkdir(path.join(dir, '.studio/brand'), { recursive: true });
    const jpg = execFileSync('ffmpeg', [
      ...['-v', 'error', '-f', 'lavfi', '-i', 'color=c=white:s=64x36', '-frames:v', '1'],
      ...['-f', 'image2pipe', '-vcodec', 'mjpeg', '-'],
    ]);
    await writeFile(path.join(dir, '.studio/brand/b1.jpg'), jpg);
    await timelines.patch(
      slug,
      [
        {
          op: 'add',
          path: '/annotations/-',
          value: {
            id: 'an-b1',
            t: 12,
            shape: { kind: 'rect', x: 200, y: 300, w: 400, h: 60 },
            comment: 'Brand check: Font weight. "EMP-1042" is weight 500',
            status: 'open',
            brand: {
              item: 'b1',
              rule: 'weight',
              target: { id: 'sc-4', component: 'project:MeetHrAgent' },
              image: '.studio/brand/b1.jpg',
            },
          },
        },
      ],
      { author: 'user' },
    );
    const { timeline } = await timelines.get(slug);
    const m = await annotationMessage({ timeline, projectDir: dir, events: [], ids: ['an-b1'] });
    expect(m.text).toContain('brand check finding');
    expect(m.text).toContain('Rule: Wrong weight. The guideline says: Sora 400');
    expect(m.text).toContain('project:MeetHrAgent (id sc-4)');
    expect(m.text).toContain(`projects/${slug}/scenes/MeetHrAgent.tsx`);
    expect(m.text).toContain('Where: {x: 200, y: 300, w: 400, h: 60}');
    expect(m.images).toHaveLength(1);
    expect(Buffer.from(m.images[0]!.data, 'base64').subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
  });
  it('finishes an explainer only after a passing full review of the scene as it is now', async () => {
    let stamp = 'v1';
    let ok = false;
    const done: string[] = [];
    const png = execFileSync('ffmpeg', [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=c=white:s=64x36',
      '-frames:v',
      '1',
      '-f',
      'image2pipe',
      '-vcodec',
      'png',
      '-',
    ]);
    const local: ToolContext = {
      ...ctx,
      sceneStamp: async () => stamp,
      checkScene: async (sceneId) => ({
        ok,
        sceneId,
        component: 'core:HowItFits',
        problems: ok ? [] : [{ stage: 'guideline', message: '"Long name" spills out of its box' }],
        alignment: [],
        voiced: false,
        frames: [{ label: 'start', t: 10.3, beat: null, png }],
        sheet: null,
        span: { start: 10, end: 20 },
        stamp,
      }),
      explainers: {
        attachFrames: async () => {},
        done: async (_slug: string, _id: string, summary: string) => {
          done.push(summary);
        },
      } as never,
    };
    const ex = (name: string, args: Record<string, unknown>) =>
      explainerTools(local)
        .find((t) => t.name === name)!
        .handler(args as never, {});
    const finish = { sceneId: 'sc-9', summary: 'Built it.' };
    // No review yet.
    expect(text(await ex('explainer_done', finish))).toMatch(/no full review/);
    // A contact-sheet check is not the review; a full one with problems isn't enough either.
    await ex('check_scene', { sceneId: 'sc-9' });
    expect(text(await ex('explainer_done', finish))).toMatch(/no full review/);
    const full = await ex('check_scene', { sceneId: 'sc-9', frames: 'all' });
    expect(full.content.filter((c) => c.type === 'image')).toHaveLength(1);
    expect(text(await ex('explainer_done', finish))).toMatch(/found problems/);
    // Fixed, but changed since the review: review again.
    ok = true;
    stamp = 'v2';
    expect(text(await ex('explainer_done', finish))).toMatch(/changed since the last review/);
    await ex('check_scene', { sceneId: 'sc-9', frames: 'all' });
    expect(text(await ex('explainer_done', finish))).toMatch(/Recorded/);
    expect(done).toEqual(['Built it.']);
  });
});
