import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AgentEvent, PipelineStage, PipelineState } from '@studio/core';
import { ProjectStore } from '../src/projects';
import { PipelineManager, type PipelineDeps } from '../src/pipeline/machine';
import type { ProjectRunResult } from '../src/recording';
import { saveTimings } from '../src/stepTiming';
import { DRY_SCRIPT, normalizeScript } from '../src/pipeline/cueCheck';

const PLAN = {
  summary: 'Create a service',
  steps: [
    { id: 's1', title: 'Open the catalogue' },
    { id: 's2', title: 'Create the service' },
  ],
};

/** What the fake agent session reports as spent so far. */
let agentCost = 0;

/**
 * A fake agent: for each pipeline message it runs `react(stage, text)`, which may call the
 * pipeline (save_plan / stage_done), then ends its turn with a result event.
 */
function fakeAgents(react: (stage: string, text: string) => Promise<void> | void) {
  const listeners = new Set<(e: AgentEvent) => void>();
  const sent: string[] = [];
  let seq = 0;
  const session = {
    subscribe(fn: (e: AgentEvent) => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    async send(text: string) {
      sent.push(text);
      const stage = /\[Pipeline(?: · ([a-z -]+?))?(?:,|\])/.exec(text)?.[1] ?? 'nudge';
      // The sync pass is a post-production stage: the fakes finish it like the others.
      const asked = stage === 'voice and picture in sync' ? 'post-production' : stage;
      setTimeout(async () => {
        await react(asked, text);
        const e = {
          kind: 'result',
          slug: 'x',
          seq: ++seq,
          at: 0,
          ok: true,
          subtype: 'success',
          turns: 1,
          durationMs: 1,
          costUsd: 0,
          text: '',
        } as AgentEvent;
        for (const fn of [...listeners]) fn(e);
      }, 1);
    },
    async status() {
      return { status: { costUsd: agentCost } };
    },
    async interrupt() {
      return true;
    },
  };
  return { agents: { get: () => session } as never, sent };
}

const run = (passed: boolean, stepId = 's2'): ProjectRunResult =>
  ({
    passed,
    events: passed ? [{ kind: 'step-end' }, { kind: 'step-end' }] : [],
    failure: passed ? null : { stepId, error: 'Resource Path was not visible', errorDetail: 'call log' },
    take: null,
  }) as never;

describe('PipelineManager', () => {
  let ws: string;
  let store: ProjectStore;
  let slug: string;
  let states: PipelineState[];
  beforeEach(async () => {
    ws = await mkdtemp(path.join(os.tmpdir(), 'pipe-'));
    store = new ProjectStore(ws);
    slug = (await store.create({ title: 'Pipe', product: 'wso2-integrator' })).slug;
    states = [];
  });
  afterEach(() => rm(ws, { recursive: true, force: true }));

  const until = async (pred: () => boolean, ms = 3000) => {
    for (let i = 0; i < ms / 5 && !pred(); i++) await new Promise((r) => setTimeout(r, 5));
    if (!pred()) console.log(JSON.stringify(states.at(-1), null, 1));
    expect(pred()).toBe(true);
  };
  const last = () => states.at(-1)!;

  it("commits skill changes after an agent stage with the agent's knowledge line", async () => {
    const commits: string[] = [];
    let dirty = false;
    const git = {
      head: async () => 'h0',
      skillCommitsSince: async () => [],
      knowledgeDiff: async () => '',
      commitSkills: async (summary: string, version: string | null) => {
        if (!dirty) return null;
        dirty = false;
        commits.push(`${summary} [${version}]`);
        return { hash: 'abc1234', subject: `skills(wso2-integrator): ${summary}` };
      },
    };
    const { p } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') {
          dirty = true;
          p.stageDone(slug, 'script', true, 'Script written', 'http-service: Resource Path renamed');
        } else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [true, true],
      git,
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'done');
    expect(commits).toEqual(['http-service: Resource Path renamed [null]']);
    expect(last().history.find((h) => h.stage === 'script')?.summary).toContain('abc1234');
  });

  it('shows the retrospective diff at a knowledge gate and commits it on approval', async () => {
    const commits: string[] = [];
    let diff = '';
    const git = {
      head: async () => 'h0',
      skillCommitsSince: async () => [],
      commitSkills: async () => null,
      knowledgeDiff: async () => diff,
      commitKnowledge: async (message: string) => {
        commits.push(message);
        diff = '';
        return { hash: 'def5678', subject: message };
      },
      discardKnowledge: async () => {},
    };
    const { p, sent } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') {
          diff = '+- Wait for toasts to close before clicking.';
          p.stageDone(slug, 'retro', true, 'Added one lesson.', 'wait for toasts before clicking');
        }
      },
      [true, true],
      git,
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'waiting');
    expect(last().gate).toMatchObject({
      kind: 'knowledge',
      stage: 'retro',
      diff: expect.stringContaining('toasts'),
    });
    expect(sent.find((t) => t.startsWith('[Pipeline · retro]'))).toContain('script: ok');
    await p.approve(slug);
    await until(() => last().status === 'done');
    expect(commits).toEqual(['lessons: wait for toasts before clicking']);
    expect(last().history.at(-1)?.summary).toContain('def5678');
  });

  function make(
    react: (p: PipelineManager, stage: string, text: string) => Promise<void> | void,
    runs: boolean[],
    git?: unknown,
    extra: Partial<PipelineDeps> = {},
    handlesQa = false,
  ) {
    const queue = [...runs];
    const modes: string[] = [];
    const ref: { p?: PipelineManager } = {};
    // Final QA: the fake agent finds nothing (tests of it answer it themselves).
    const { agents, sent } = fakeAgents((stage, text) =>
      stage === 'qa' && !handlesQa
        ? void ref.p!.stageDone(slug, 'qa', true, 'qa done')
        : react(ref.p!, stage, text),
    );
    const p = (ref.p = new PipelineManager({
      store,
      agents,
      runProject: async (_slug, mode) => {
        modes.push(mode);
        return run(queue.shift() ?? true);
      },
      stopRun: () => {},
      onTake: () => {},
      emit: (s) => states.push(s),
      ...(git ? { git: git as never } : {}),
      ...extra,
    }));
    return { p, sent, modes };
  }

  const done = (p: PipelineManager, stage: PipelineStage) => p.stageDone(slug, stage, true, `${stage} done`);

  it('pushes a steer into the running stage, without a nudge', async () => {
    let delivered: unknown;
    const { p, sent } = make(
      async (p, stage, text) => {
        if (text.startsWith('[User steer]')) {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'plan') delivered = await p.steer(slug, 'Use the default model provider');
        else if (stage === 'script') done(p, 'script');
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [true, true],
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'done', 5000);
    expect(delivered).toEqual({ delivered: 'now' });
    expect(sent.find((t) => t.startsWith('[User steer]'))).toContain('Use the default model provider');
    expect(sent.some((t) => t.includes('Your turn ended'))).toBe(false);
  });

  it('takes a steer sent at a gate as the revision', async () => {
    const { p, sent } = make(
      async (p, stage) => {
        if (stage === 'plan' || stage === 'plan revision') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [true, true],
    );
    await expect(p.steer(slug, 'too early')).rejects.toThrow(/not running/);
    await p.start(slug, { storyboard: true, narration: false });
    await until(() => last().status === 'waiting');
    expect(await p.steer(slug, 'Keep every step under 20 seconds')).toEqual({ delivered: 'now' });
    await until(() => sent.some((t) => t.includes('Keep every step under 20 seconds')));
    await until(() => last().status === 'waiting');
    await p.approve(slug);
    await until(() => last().status === 'done');
  });

  it('stops a dry run to steer the agent, which repairs with the steer', async () => {
    let release: (() => void) | null = null;
    let steered = false;
    const { p, sent } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'repair') done(p, 'repair');
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [],
      undefined,
      {
        runProject: async () => {
          if (steered) return run(true);
          steered = true;
          await new Promise<void>((r) => (release = r));
          return { ...run(false), failure: { stepId: 's1', error: 'Stopped by user' } } as never;
        },
        stopRun: () => release?.(),
      },
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().stage === 'dry_run' && release !== null);
    expect(await p.steer(slug, 'Use the OpenAI provider')).toEqual({ delivered: 'now' });
    await until(() => last().status === 'done');
    const repair = sent.find((t) => t.startsWith('[Pipeline · repair'));
    expect(repair).toContain('Use the OpenAI provider');
    expect(
      last().history.some((h) => h.stage === 'dry_run' && h.summary === 'Stopped to steer the agent'),
    ).toBe(true);
    expect(sent.some((t) => t.includes('You stopped'))).toBe(false);
  });

  it('plans, waits at the storyboard gate, then scripts, repairs, records and finishes', async () => {
    const { p, sent, modes } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'repair') done(p, 'repair');
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [false, true, true],
    );
    await p.start(slug, { storyboard: true });
    await until(() => last().status === 'waiting');
    expect(last()).toMatchObject({ stage: 'storyboard_gate', gate: { kind: 'storyboard' } });
    expect(last().plan?.steps).toHaveLength(2);
    expect((await store.open(slug)).project.status).toBe('storyboard');

    await p.approve(slug);
    await until(() => last().status === 'done');
    expect(modes).toEqual(['dry', 'dry', 'record']);
    expect(last().history.map((h) => [h.stage, h.ok])).toEqual([
      ['plan', true],
      ['storyboard_gate', true],
      ['script', true],
      ['dry_run', false],
      ['repair', true],
      ['dry_run', true],
      ['record', true],
      ['post', true],
      ['qa', true],
      ['retro', true],
    ]);
    expect(sent.find((t) => t.includes('repair, attempt 1 of 1'))).toContain('Resource Path was not visible');
    expect((await store.open(slug)).project.status).toBe('edit');
  });

  it('narrates, voices and checks the cues before a paced recording, then skips the post agent', async () => {
    const calls: string[] = [];
    let narration: unknown;
    const { p, sent, modes } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'narrate') {
          await p.savePlan(slug, {
            ...PLAN,
            steps: PLAN.steps.map((s) => ({ ...s, narration: `Final ${s.id}.` })),
          });
          done(p, 'narrate');
        } else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [true, true, true],
      undefined,
      {
        pace: {
          blocker: async () => null,
          voice: async (_slug, plan) => {
            calls.push(`voice ${plan.steps.map((s) => s.narration).join(' ')}`);
            return 'Voiced 2 lines (3.0 s) to pace the take';
          },
          clear: async () => void calls.push('clear'),
        },
        voiceover: async (_slug, _group, n) => {
          narration = n;
          return 'Voice-over: 2 lines, 3.0 s.';
        },
      },
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'done');
    expect(modes).toEqual(['dry', 'dry', 'record']);
    expect(calls).toEqual(['clear', 'voice Final s1. Final s2.']);
    expect(last().history.map((h) => h.stage)).toEqual([
      'plan',
      'script',
      'dry_run',
      'narrate',
      'voice',
      'dry_run',
      'record',
      'post',
      // The sync pass: the agent lines the voice up with the picture, frame by frame.
      'post',
      'qa',
      'retro',
    ]);
    expect(sent.some((t) => t.startsWith('[Pipeline · voice and picture in sync]'))).toBe(true);
    expect(last().history[5]!.summary).toBe('2 steps passed, cues checked');
    expect(last().history[6]!.summary).toContain('no cues');
    expect(sent.some((t) => t.startsWith('[Pipeline · post-production]'))).toBe(false);
    expect(narration).toMatchObject({ steps: [{ narration: 'Final s1.' }, { narration: 'Final s2.' }] });
    expect(last().paced).toBe(true);
  });

  /** A paced pipeline whose first take has "Open" 0.4 s late and whose second lands on it. */
  function lateTake(sent: string[], modes: string[]) {
    const bbox = { x: 0, y: 0, w: 1, h: 1 };
    const click = (t: number, at: number) => ({
      kind: 'click',
      t,
      stepId: 's1',
      x: 0,
      y: 0,
      target: 'a',
      bbox,
      cue: { word: 'Open', at },
    });
    let records = 0;
    return make(
      async (p, stage, text) => {
        sent.push(text);
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (['script', 'narrate', 'align'].includes(stage)) done(p, stage as PipelineStage);
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [],
      undefined,
      {
        pace: {
          blocker: async () => null,
          voice: async () => 'Voiced',
          clear: async () => {},
          read: async () => ({
            leadIn: 0.25,
            clickGap: 0.6,
            tail: 0.35,
            steps: {
              s1: {
                text: 'Open it.',
                duration: 1,
                words: [
                  { w: 'Open', start: 0, end: 0.4 },
                  { w: 'it.', start: 0.45, end: 0.9 },
                ],
              },
            },
          }),
        },
        runProject: async (_slug, mode) => {
          modes.push(mode);
          const events =
            mode === 'record'
              ? [
                  { kind: 'step-start', t: 0, stepId: 's1', title: 'One' },
                  click(++records === 1 ? 1.4 : 1.02, 1),
                  { kind: 'step-end' },
                ]
              : [{ kind: 'step-end' }];
          return { passed: true, events, failure: null, take: null } as never;
        },
      },
    );
  }

  it('asks what to do about late cues: record again fixes the script first, once', async () => {
    const sent: string[] = [];
    const modes: string[] = [];
    const { p } = lateTake(sent, modes);
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().gate?.kind === 'cues');
    expect(last().gate).toMatchObject({
      stage: 'align',
      title: '1 action landed after its word',
      choices: [
        { id: 'edit', label: 'Fix in the edit' },
        { id: 'retake', label: 'Record again' },
      ],
      remember: true,
      cues: [{ stepId: 's1', word: 'Open', late: 0.4 }],
    });
    await expect(p.approve(slug, { choice: 'nope' })).rejects.toThrow(/not a choice/);
    await p.approve(slug, { choice: 'retake' });
    await until(() => last().status === 'done');
    // The late take goes back to the agent, is dry-run again, then recorded again.
    expect(modes).toEqual(['dry', 'dry', 'record', 'dry', 'record']);
    expect(sent.find((t) => t.startsWith('[Pipeline · align]'))).toBeDefined();
    const fix = sent.find((t) => t.startsWith('[Pipeline · align, late cues]'));
    expect(fix).toContain('- s1: "Open" landed 0.4 s after the word');
    expect(sent.filter((t) => t.includes('late cues]'))).toHaveLength(1);
    expect(
      last()
        .history.filter((h) => h.stage === 'record')
        .map((h) => h.summary),
    ).toEqual([expect.stringContaining('0 of 1 cues on time'), expect.stringContaining('1 cue on time')]);
    expect(last().gates.lateCues).toBe('ask');
  });

  it('fixes late cues in the edit without recording again, and can remember that', async () => {
    const sent: string[] = [];
    const modes: string[] = [];
    const { p } = lateTake(sent, modes);
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().gate?.kind === 'cues');
    await p.approve(slug, { choice: 'edit', remember: true });
    await until(() => last().status === 'done');
    expect(modes).toEqual(['dry', 'dry', 'record']);
    expect(sent.some((t) => t.includes('late cues]'))).toBe(false);
    expect(last().history.find((h) => h.stage === 'record')?.summary).toContain('1 action late');
    expect(last().gates.lateCues).toBe('edit');

    // The next run doesn't ask.
    modes.length = 0;
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'done');
    expect(states.some((s) => s.gate?.kind === 'cues' && s.runId === last().runId)).toBe(false);
    expect(modes).toEqual(['dry', 'dry', 'record']);
  });

  it('continues from a late-cue gate after an engine restart', async () => {
    const sent: string[] = [];
    const modes: string[] = [];
    await lateTake(sent, modes).p.start(slug, { storyboard: false, narration: false });
    await until(() => last().gate?.kind === 'cues');
    // A new engine (the first is left waiting): the gate is restored from disk with its cues.
    const again = lateTake(sent, modes).p;
    expect((await again.get(slug)).gate?.cues).toHaveLength(1);
    await again.approve(slug, { choice: 'edit' });
    await until(() => last().status === 'done');
    expect(modes).toEqual(['dry', 'dry', 'record']);
    expect(last().history.some((h) => h.summary.includes('fixed in the edit'))).toBe(true);
  });

  it("records again with the user's notes from the late-cue gate", async () => {
    const sent: string[] = [];
    const modes: string[] = [];
    const { p } = lateTake(sent, modes);
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().gate?.kind === 'cues');
    await p.revise(slug, 'Wait for the build log before clicking Open.');
    await until(() => last().status === 'done');
    const fix = sent.find((t) => t.startsWith('[Pipeline · align, late cues]'));
    expect(fix).toContain('The user chose to record again and adds:\n\nWait for the build log');
    expect(modes).toEqual(['dry', 'dry', 'record', 'dry', 'record']);
  });

  it('stops for the narration review: edits make the agent re-match cues, feedback revises', async () => {
    const sentStages: string[] = [];
    const { p } = make(
      async (p, stage) => {
        sentStages.push(stage);
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'narrate' || stage === 'narrate revision' || stage === 'narrate cues') {
          if (stage === 'narrate')
            await p.savePlan(slug, {
              ...PLAN,
              steps: PLAN.steps.map((x) => ({ ...x, narration: `Line ${x.id}.` })),
            });
          done(p, 'narrate');
        } else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [true, true, true],
      undefined,
      {
        pace: { blocker: async () => null, voice: async () => 'Voiced', clear: async () => {} },
        voiceover: async () => null,
      },
    );
    await p.start(slug, { storyboard: false });
    await until(() => last().status === 'waiting');
    expect(last().gate).toMatchObject({ stage: 'narrate', kind: 'narration' });
    expect(last().gate!.text).toMatch(/^2 lines/);

    await p.revise(slug, 'Shorter, please.');
    await until(() => sentStages.includes('narrate revision') && last().status === 'waiting');

    await p.editPlan(slug, [{ op: 'step', id: 's2', field: 'narration', value: 'My own words.' }]);
    await p.approve(slug);
    await until(() => last().status === 'done');
    expect(sentStages.filter((x) => x.startsWith('narrate'))).toEqual([
      'narrate',
      'narrate revision',
      'narrate cues',
    ]);
    expect(last().history.map((h) => h.stage)).toContain('voice');
  });

  it('voices a paced take before the agent adds explainers, then voices the explainers', async () => {
    const order: string[] = [];
    const { p } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, { ...PLAN, explainers: [{ after: 's1', idea: 'How routing works' }] });
          done(p, 'plan');
        } else if (stage === 'script' || stage === 'narrate') done(p, stage);
        else if (stage === 'post-production') {
          order.push('agent');
          done(p, 'post');
        } else if (stage === 'retro') done(p, 'retro');
      },
      [true, true, true],
      undefined,
      {
        pace: { blocker: async () => null, voice: async () => 'Voiced', clear: async () => {} },
        voiceover: async () => {
          order.push('voice');
          return null;
        },
      },
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'done');
    // Explainers, voice-over again, then the sync pass.
    expect(order).toEqual(['voice', 'agent', 'voice', 'agent']);
  });

  it('has the agent handle silent stretches after the voice-over, only when there are some', async () => {
    const gap = {
      start: 9,
      end: 20.5,
      seconds: 11.5,
      owner: { id: 's2', title: 'Add a resource' },
      rate: 1,
      freezes: false,
      manual: false,
      actions: [{ at: 11, what: 'click button "Add"' }],
      idle: false,
      repeats: false,
    };
    let checks = 0;
    const { p, sent } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script' || stage === 'narrate') done(p, stage);
        else if (stage === 'post-production' || stage === 'silent stretches') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [true, true, true],
      undefined,
      {
        pace: { blocker: async () => null, voice: async () => 'Voiced', clear: async () => {} },
        voiceover: async () => null,
        // Found before the agent's turn; none left after it.
        silences: async () => (checks++ === 0 ? [gap] : []),
      },
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'done');
    const polish = sent.find((t) => t.startsWith('[Pipeline · silent stretches]'));
    expect(polish).toContain('0:09.0–0:20.5 (11.5 s) · s2 Add a resource');
    expect(polish).toContain('0:11.0 click button "Add"');
    expect(checks).toBe(2);
  });

  it('redoes post-production on a recorded take: reopens explainers, waits for them, then QA', async () => {
    let pending = 1;
    let reopened = 0;
    let drafted = false;
    let fresh = 0;
    const { p, sent, modes } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, stage);
        else if (stage === 'post-production' || stage === 'redo post-production') {
          done(p, 'post');
          // The user approves the storyboard and the agent builds it a moment later.
          setTimeout(() => (pending = 0), 20);
        } else if (stage === 'redo drafts') {
          drafted = true;
          done(p, 'post');
        } else if (stage === 'retro') done(p, 'retro');
      },
      [true, true],
      undefined,
      {
        explainers: {
          reopenAll: async (_slug: string, _note: string, review?: boolean) => {
            if (review) fresh++;
            reopened++;
            return [{ sceneId: 'sc-1', brief: 'How it fits together' }];
          },
          pending: async () => ({ storyboarding: 0, review: pending, building: 0 }),
          // The first stage_done comes without a passing draft; the agent is sent back once.
          undrafted: async () => (drafted ? [] : [{ sceneId: 'sc-1', failed: false }]),
        },
        styleReferences: async () => ['projects/part-1/scenes/RoadAhead.tsx'],
        speedPieces: async () => [{ from: 4, to: 9, rate: 2, manual: false }],
      },
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'done');
    const tl = path.join(ws, 'projects', slug, 'tutorial.json');
    const cur = JSON.parse(await readFile(tl, 'utf8'));
    const take = {
      id: 't1',
      video: 'r.webm',
      events: 'e.jsonl',
      width: 1920,
      height: 1080,
      fps: 30,
      duration: 10,
    };
    await writeFile(tl, JSON.stringify({ ...cur, takes: [take] }));
    sent.length = 0;
    modes.length = 0;
    await p.start(slug, {}, 'redo_post');
    await until(() => last().status === 'done' && last().entry === 'redo_post', 8000);
    expect(modes).toEqual([]);
    expect(fresh).toBe(1);
    expect(reopened).toBe(2);
    const redo = sent.find((t) => t.startsWith('[Pipeline · redo post-production]'));
    expect(redo).toContain('- sc-1: How it fits together');
    expect(redo).toContain('0:04.0–0:09.0 at 2×');
    expect(redo).toContain('projects/part-1/scenes/RoadAhead.tsx');
    expect(sent.find((t) => t.startsWith('[Pipeline · redo drafts]'))).toContain(
      '- sc-1: no check_scene since',
    );
    expect(last().history.map((h) => h.stage)).toEqual(expect.arrayContaining(['post', 'qa']));
  });

  it('pauses at a help gate once the run passes its cost limit, then finishes when approved', async () => {
    agentCost = 0;
    const { p, sent } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          agentCost = 3; // planning spent more than the limit
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [true, true],
      undefined,
      { costLimit: async () => 2 },
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'waiting');
    expect(last().gate).toMatchObject({
      stage: 'script',
      kind: 'help',
      title: 'This run reached its cost limit',
    });
    expect(last().gate!.text).toContain('$3.00');
    expect(sent.some((t) => t.startsWith('[Pipeline · script]'))).toBe(false);
    await p.approve(slug);
    await until(() => last().status === 'done');
    agentCost = 0;
  });

  it('records without pacing when the project has no voice, or voicing fails', async () => {
    for (const failVoice of [false, true]) {
      states = [];
      const { p, sent, modes } = make(
        async (p, stage) => {
          if (stage === 'plan') {
            await p.savePlan(slug, PLAN);
            done(p, 'plan');
          } else if (stage === 'script' || stage === 'narrate') done(p, stage);
          else if (stage === 'post-production') done(p, 'post');
          else if (stage === 'retro') done(p, 'retro');
        },
        [true, true],
        undefined,
        {
          pace: {
            blocker: async () => (failVoice ? null : 'No voice chosen in the brief.'),
            voice: async () => {
              throw new Error('ElevenLabs returned 401');
            },
            clear: async () => {},
          },
        },
      );
      await p.start(slug, { storyboard: false, narration: false });
      await until(() => last().status === 'done');
      expect(modes).toEqual(['dry', 'record']);
      const history = last().history;
      if (failVoice)
        expect(history.find((h) => h.stage === 'voice')).toMatchObject({
          ok: false,
          summary: 'ElevenLabs returned 401 · recording without pacing',
        });
      else
        expect(history.find((h) => h.stage === 'dry_run')!.summary).toContain('without voice-first pacing');
      expect(last().paced).toBe(false);
      expect(sent.some((t) => t.startsWith('[Pipeline · post-production]'))).toBe(true);
    }
  });

  it('sends revisions back to the agent and reopens the gate', async () => {
    const { p, sent } = make(async (p, stage) => {
      if (stage === 'plan' || stage === 'plan revision') {
        await p.savePlan(slug, PLAN);
        done(p, 'plan');
      }
    }, []);
    await p.start(slug, { storyboard: true });
    await until(() => last().status === 'waiting');
    await p.revise(slug, 'Add a step that tests the endpoint');
    await until(() => last().status === 'waiting' && last().gate?.title === 'Review the revised storyboard');
    expect(sent.some((t) => t.includes('Add a step that tests the endpoint'))).toBe(true);
    await p.stop(slug);
    await until(() => last().status === 'stopped');
  });

  it('feed mode: makes the steps from the captured demo, skips the script stage, revises in feed mode', async () => {
    const dir = path.join(store.dir(slug), '.studio', 'capture');
    await mkdir(dir, { recursive: true });
    const actions = [
      {
        kind: 'click',
        id: 'a1',
        t: 1.2,
        frame: 'webview',
        label: 'button "Create"',
        bbox: null,
        button: 'left',
        locators: [{ code: "getByRole('button', { name: 'Create', exact: true })", count: 1 }],
      },
      { kind: 'press', id: 'a2', t: 2, key: 'Enter' },
    ];
    await writeFile(path.join(dir, 'trace.json'), JSON.stringify({ actions }));
    await writeFile(path.join(dir, 'draft.spec.ts'), '// draft');
    const { p, sent, modes } = make(
      async (p, stage) => {
        if (stage === 'steps from the demo' || stage === 'storyboard revision') {
          await p.savePlan(slug, PLAN);
          done(p, 'from_capture');
        } else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [true, true],
    );
    await p.start(slug, { storyboard: true }, 'from_capture');
    await until(() => last().status === 'waiting');
    expect(last()).toMatchObject({ entry: 'from_capture', stage: 'storyboard_gate' });
    // The agent starts from the draft, with every action and its locator.
    expect(await readFile(path.join(store.dir(slug), 'script.spec.ts'), 'utf8')).toBe('// draft');
    const first = sent.find((t) => t.startsWith('[Pipeline · steps from the demo]'))!;
    expect(first).toContain(
      "a1 (1.2 s) · Click button \"Create\" · webview · webview().getByRole('button', { name: 'Create', exact: true })",
    );
    expect(first).toContain('a2 (2.0 s) · Press Enter');
    expect(sent.some((t) => t.includes('[Pipeline · plan]') || t.includes('[Pipeline · script]'))).toBe(
      false,
    );

    await p.revise(slug, 'Merge the two steps');
    await until(() => last().status === 'waiting' && last().gate?.title === 'Review the revised storyboard');
    expect(sent.find((t) => t.includes('Merge the two steps'))).toContain('[Pipeline · storyboard revision]');

    await p.approve(slug);
    await until(() => last().status === 'done');
    expect(modes).toEqual(['dry', 'record']);
    expect(
      last()
        .history.map((h) => h.stage)
        .slice(0, 5),
    ).toEqual(['from_capture', 'storyboard_gate', 'from_capture', 'storyboard_gate', 'dry_run']);
  });

  it('feed mode fails clearly when nothing was captured', async () => {
    const { p } = make(() => {}, []);
    await p.start(slug, {}, 'from_capture');
    await until(() => last().status === 'failed');
    expect(last().error).toContain('no captured demo');
  });

  it('edits the plan only during the storyboard review, and passes the edits to post-production', async () => {
    await store.saveBrief(slug, { ...(await store.readBrief(slug)), explainers: 'off' });
    const { p, sent } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, { ...PLAN, explainers: [{ after: 's1', idea: 'Request flow' }] });
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [true, true],
    );
    await expect(
      p.editPlan(slug, [{ op: 'step', id: 's1', field: 'narration', value: 'x' }]),
    ).rejects.toThrow(/storyboard or narration review/);
    await p.start(slug, { storyboard: true });
    await until(() => last().status === 'waiting');
    expect(sent[0]).toContain("Don't propose explainers");
    await p.editPlan(slug, [
      { op: 'step', id: 's2', field: 'narration', value: 'Click Create to finish.' },
      { op: 'explainer', index: 0, idea: 'How a request reaches the service' },
    ]);
    expect(last().plan?.steps[1]?.narration).toBe('Click Create to finish.');
    expect(last().plan?.explainers[0]?.idea).toBe('How a request reaches the service');
    await expect(p.editPlan(slug, [{ op: 'step', id: 's9', field: 'title', value: 'x' }])).rejects.toThrow(
      /no step/,
    );
    await p.approve(slug);
    await until(() => last().status === 'done');
    expect(sent.find((t) => t.includes('[Pipeline · post-production]'))).toContain(
      's2 Create the service: Click Create to finish.',
    );
  });

  it('nudges once when a turn ends without stage_done, then asks the user for help', async () => {
    const { p, sent } = make(() => {}, []);
    await p.start(slug, { storyboard: true });
    await until(() => last().status === 'waiting');
    expect(sent.filter((t) => t.includes('still waiting'))).toHaveLength(1);
    expect(last().gate).toMatchObject({ kind: 'help', stage: 'plan' });
    await p.stop(slug);
    await until(() => last().status === 'stopped');
  });

  it('resumes a run cut off by a reload from the stage it was in, and a stopped run on request', async () => {
    const react = async (p: PipelineManager, stage: string) => {
      if (stage === 'plan') {
        await p.savePlan(slug, PLAN);
        done(p, 'plan');
      } else if (stage === 'script') done(p, 'script');
      else if (stage === 'post-production') done(p, 'post');
      else if (stage === 'retro') done(p, 'retro');
    };
    // The first engine is reloaded while it records: its recording never comes back.
    let reloading: PipelineManager | null = null;
    const first = make(react, [], undefined, {
      runProject: async (_slug, mode) => {
        if (mode === 'record') {
          reloading!.prepareForReload();
          return new Promise<never>(() => {});
        }
        return run(true);
      },
    });
    reloading = first.p;
    await first.p.start(slug, { storyboard: false, narration: false });
    await until(() => last().stage === 'record' && last().status === 'running');

    // The next engine finds the run and continues it from the recording.
    const second = make(react, [true]);
    await second.p.restore();
    await until(() => last().status === 'done');
    expect(second.modes).toEqual(['record']);
    expect(last().history.map((h) => [h.stage, h.ok])).toEqual([
      ['plan', true],
      ['script', true],
      ['dry_run', true],
      ['record', false],
      ['record', true],
      ['post', true],
      ['qa', true],
      ['retro', true],
    ]);
    expect(last().resumeOnStart).toBe(false);
    await expect(second.p.resume(slug)).rejects.toThrow(/no stopped run/);
  });

  it('resumes after a reload only once in a while, so reloads in a row cannot loop a stage', async () => {
    const hang = new Promise<never>(() => {});
    const react = async (p: PipelineManager, stage: string) => {
      if (stage === 'plan') {
        await p.savePlan(slug, PLAN);
        done(p, 'plan');
      } else if (stage === 'script') await hang;
    };
    const first = make(react, []);
    await first.p.start(slug, { storyboard: false, narration: false });
    await until(() => last().stage === 'script' && last().status === 'running');
    first.p.prepareForReload();
    // The next engine resumes the script stage, then is reloaded again straight away.
    const second = make(react, []);
    await second.p.restore();
    await until(
      () =>
        last().status === 'running' &&
        last().autoResumed?.stage === 'script' &&
        last().history.filter((h) => h.stage === 'script').length === 2,
    );
    second.p.prepareForReload();
    const third = make(react, []);
    await third.p.restore();
    const state = await third.p.get(slug);
    expect(state).toMatchObject({ status: 'stopped', stage: 'script', resumeOnStart: false });
    expect(state.error).toMatch(/restarted again/);
  });

  it('marks a run cut off without a reload as stopped, for the user to resume', async () => {
    const { p } = make(async (p, stage) => {
      if (stage === 'plan') {
        await p.savePlan(slug, PLAN);
        done(p, 'plan');
      } else if (stage === 'script') await new Promise(() => {}); // the engine dies mid-turn
    }, []);
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().stage === 'script' && last().status === 'running');
    // A new engine without the reload mark: nothing restarts by itself.
    const next = make(() => {}, []);
    await next.p.restore();
    const state = await next.p.get(slug);
    expect(state).toMatchObject({ status: 'stopped', stage: 'script' });
    expect(state.error).toMatch(/Resume/);
    expect(state.history.at(-1)).toMatchObject({ stage: 'script', ok: false, summary: 'Interrupted' });
  });

  it('sends a script well over the brief length back once to be shortened before narrating', async () => {
    const dry: number[] = [];
    const { p, sent, modes } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [],
      undefined,
      {
        // The first dry run measures 6 minutes for a 2–3 minute brief; after shortening, 2.
        runProject: async (_slug, mode) => {
          modes.push(mode);
          if (mode === 'dry') {
            dry.push(1);
            const seconds = dry.length === 1 ? 180 : 60;
            await saveTimings(store.dir(slug), [
              { id: 's1', title: 'Open', recorded: seconds, actions: 3, waits: [] },
              { id: 's2', title: 'Create', recorded: seconds, actions: 40, waits: [] },
            ]);
          }
          return run(true);
        },
      },
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'done');
    expect(modes).toEqual(['dry', 'dry', 'record']);
    const trim = sent.find((t) => t.startsWith('[Pipeline · script, length budget]'));
    expect(trim).toContain('about 6 min 0 s on camera and the brief asks for 2–3 minutes');
    expect(trim).toContain('export const setup');
    expect(sent.filter((t) => t.includes('length budget'))).toHaveLength(1);
  });

  it('skips the cue-check dry run when only cues changed, and runs each stage on its model', async () => {
    const models: string[] = [];
    const scriptFile = () => path.join(store.dir(slug), 'script.spec.ts');
    const plain = "await tut.step('s1', 'Open', async () => {\n  await tut.click(open);\n});\n";
    const { p, modes } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') {
          await writeFile(scriptFile(), plain);
          done(p, 'script');
        } else if (stage === 'narrate') {
          // Narration adds a cue to the script; nothing else changes.
          await writeFile(scriptFile(), plain.replace('tut.click(open)', "tut.click(open, { cue: 'Open' })"));
          done(p, 'narrate');
        } else if (stage === 'align') done(p, 'align');
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [],
      undefined,
      {
        agentModel: async () => 'balanced',
        pace: {
          blocker: async () => null,
          voice: async () => 'Voiced',
          clear: async () => {},
          read: async () => ({
            leadIn: 0.25,
            clickGap: 0.6,
            tail: 0.35,
            steps: {
              s1: {
                text: 'Open it.',
                duration: 1,
                words: [
                  { w: 'Open', start: 0, end: 0.4 },
                  { w: 'it.', start: 0.45, end: 0.9 },
                ],
              },
            },
          }),
        },
        runProject: async (_slug, mode) => {
          modes.push(mode);
          // A passing full dry run leaves the script it passed with (as runProjectScript does).
          if (mode === 'dry') {
            await mkdir(path.join(store.dir(slug), '.studio'), { recursive: true });
            await writeFile(
              path.join(store.dir(slug), DRY_SCRIPT),
              normalizeScript(await readFile(scriptFile(), 'utf8')),
            );
          }
          return run(true);
        },
      },
    );
    // The fake session records the model each stage asks for.
    const session = (p as unknown as { deps: PipelineDeps }).deps.agents.get(slug) as unknown as Record<
      string,
      unknown
    >;
    session.setModel = async (m: string) => void models.push(m);
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'done');
    // One dry run before the narration; the cue check after the voice-over needs none.
    expect(modes).toEqual(['dry', 'record']);
    expect(
      last()
        .history.filter((h) => h.stage === 'dry_run')
        .map((h) => h.summary),
    ).toEqual(['2 steps passed', expect.stringContaining('Cues checked against the voiced lines')]);
    expect(models[0]).toBe('claude-opus-5-5'); // plan
    expect(models).toContain('claude-sonnet-5-5'); // the writing stages
  });

  it('asks the user after one repair by default, with what the agent said, and uses their answer', async () => {
    const { p, sent } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'repair')
          p.stageDone(slug, 'repair', true, 'Widened the wait. Is Resource Path the right field?');
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [false, false, true, true],
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'waiting');
    expect(last().gate).toMatchObject({
      kind: 'help',
      stage: 'repair',
      title: 'The agent needs your help at s2',
    });
    expect(last().gate?.text).toContain(
      'the agent says: Widened the wait. Is Resource Path the right field?',
    );
    expect(last().history.filter((h) => h.stage === 'repair')).toHaveLength(1);
    // The last repair is told to ask rather than guess.
    expect(sent.find((t) => t.includes('repair, attempt 1 of 1'))).toContain("so don't guess");
    // It checks its fix up to the failing step, not with the whole script.
    expect(sent.find((t) => t.includes('repair, attempt 1 of 1'))).toContain('"mode": "dry", "until": "s2"');
    expect(p.stageDone(slug, 'plan', true, 'x')).toMatch(/No pipeline stage is waiting/);

    await p.revise(slug, 'Use the Path field instead');
    await until(() => last().status === 'done');
    expect(sent.filter((t) => t.includes('Use the Path field instead'))).toHaveLength(1);
  });

  it('uses the answer to an out-of-repairs help gate restored after an engine restart', async () => {
    const react = async (p: PipelineManager, stage: string) => {
      if (stage === 'plan') {
        await p.savePlan(slug, PLAN);
        done(p, 'plan');
      } else if (stage === 'script') done(p, 'script');
      else if (stage === 'repair') p.stageDone(slug, 'repair', true, 'Widened the wait.');
      else if (stage === 'post-production') done(p, 'post');
      else if (stage === 'retro') done(p, 'retro');
    };
    await make(react, [false, false]).p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'waiting' && last().gate?.stage === 'repair');
    // A new engine (the first is left waiting): the user answers the restored gate.
    const again = make(react, [true, true]);
    await again.p.revise(slug, 'Use the Path field instead');
    await until(() => last().status === 'done');
    expect(again.sent.filter((t) => t.includes('Use the Path field instead'))).toHaveLength(1);
    expect(last().history.filter((h) => h.stage === 'repair').length).toBeGreaterThanOrEqual(2);
  });

  it('repairs with the change asked at a restored "You stopped the dry run" gate', async () => {
    const react = async (p: PipelineManager, stage: string) => {
      if (stage === 'plan') {
        await p.savePlan(slug, PLAN);
        done(p, 'plan');
      } else if (stage === 'script') done(p, 'script');
      else if (stage === 'repair') done(p, 'repair');
      else if (stage === 'post-production') done(p, 'post');
      else if (stage === 'retro') done(p, 'retro');
    };
    const stopped = {
      runProject: async () =>
        ({
          passed: false,
          events: [],
          failure: { stepId: 's1', error: 'Stopped by user' },
          take: null,
        }) as never,
    };
    await make(react, [], undefined, stopped).p.start(slug, { storyboard: false, narration: false });
    await until(() => last().gate?.title === 'You stopped the dry run');
    const again = make(react, [true, true]);
    await again.p.revise(slug, 'Open the agent menu first');
    await until(() => last().status === 'done');
    expect(again.sent.some((t) => t.includes('Open the agent menu first'))).toBe(true);
    expect(again.modes).toEqual(['dry', 'record']);
  });

  it('reads the repair limit from Settings: 0 asks before any repair', async () => {
    const { p } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
      },
      [false],
      undefined,
      { maxRepairs: async () => 0 },
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'waiting');
    expect(last().gate?.text).toContain("hasn't tried to repair it yet");
    expect(last().history.some((h) => h.stage === 'repair')).toBe(false);
    await p.stop(slug);
  });

  it("doesn't repair a run the user stopped: it asks whether to run it again", async () => {
    const { p, modes } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'post-production') done(p, 'post');
        else if (stage === 'retro') done(p, 'retro');
      },
      [],
      undefined,
      {
        runProject: async (_slug, mode) => {
          modes.push(mode);
          // The first dry run is stopped by the user at s1.
          return modes.length === 1
            ? ({
                passed: false,
                events: [],
                failure: { stepId: 's1', error: 'Stopped by user' },
                take: null,
              } as never)
            : run(true);
        },
      },
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'waiting');
    expect(last().gate).toMatchObject({ kind: 'help', title: 'You stopped the dry run' });
    await p.approve(slug);
    await until(() => last().status === 'done');
    expect(modes).toEqual(['dry', 'dry', 'record']);
    expect(last().history.some((h) => h.stage === 'repair')).toBe(false);
  });

  it('keeps counting repairs through passing dry runs until a take is recorded', async () => {
    // The recording fails twice at the same step although the dry runs pass.
    const { p, modes } = make(
      async (p, stage) => {
        if (stage === 'plan') {
          await p.savePlan(slug, PLAN);
          done(p, 'plan');
        } else if (stage === 'script') done(p, 'script');
        else if (stage === 'repair') done(p, 'repair');
      },
      [true, false, true, false],
    );
    await p.start(slug, { storyboard: false, narration: false });
    await until(() => last().status === 'waiting');
    expect(modes).toEqual(['dry', 'record', 'dry', 'record']);
    expect(last().gate).toMatchObject({ kind: 'help', stage: 'repair' });
    await p.stop(slug);
  });

  it('rejects stage_done for the wrong stage and invalid plans', async () => {
    const { p } = make(async (p, stage) => {
      if (stage === 'plan') {
        expect(p.stageDone(slug, 'script', true, 'x')).toMatch(/waiting for the "plan" stage/);
        await expect(p.savePlan(slug, { steps: [{ id: 'one', title: 'x' }] })).rejects.toThrow();
        await p.savePlan(slug, PLAN);
        done(p, 'plan');
      }
    }, []);
    await p.start(slug, { storyboard: true });
    await until(() => last().status === 'waiting');
    await p.stop(slug);
  });
});
