import { writeFileSync } from 'node:fs';
import { copyFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { recapNarration } from '../seriesOutputs';
import path from 'node:path';
import {
  BRIEF_LENGTHS,
  CaptureAction,
  idlePipeline,
  Plan,
  PipelineState,
  RpcError,
  type AgentEvent,
  type PlanEdit,
  type Gate,
  type LateCueFix,
  type Pace,
  type PipelineProgress,
  type ProgressItem,
  type PipelineStage,
  type PipelineEntry,
  type Project,
  type Silence,
} from '@studio/core';
import type { AgentManager } from '../agent/session';
import type { ProjectStore } from '../projects';
import { cueDrift, driftLine, leftoversLine } from '../pace';
import { busyIntervals } from '../timing';
import { cueFixLine, planCueFixes } from '../cueFix';
import { readTimings } from '../stepTiming';
import { outlineChanges, scriptOutline } from './scriptOutline';
import { cueProblems, DRY_SCRIPT, normalizeScript } from './cueCheck';
import type { ProjectRunResult } from '../recording';
import { knowledgeLine, type WorkspaceGit } from '../workspaceGit';
import { getProduct } from '@studio/recorder/node';
import {
  alignInstruction,
  captureReviseInstruction,
  fromCaptureInstruction,
  narrateInstruction,
  trimInstruction,
  nudge,
  planInstruction,
  polishInstruction,
  postInstruction,
  qaInstruction,
  redoDraftsInstruction,
  redoPostInstruction,
  syncInstruction,
  repairInstruction,
  reviseNarrationInstruction,
  syncCuesInstruction,
  retroInstruction,
  reviseInstruction,
  scriptInstruction,
  steerMessage,
  productNote,
  steerNudge,
  withSteers,
} from './instructions';

export interface PipelineDeps {
  store: ProjectStore;
  /** Brings the project's series context in CLAUDE.md up to date before the agent plans. */
  beforePlan?(slug: string): Promise<void>;
  agents: AgentManager;
  runProject(slug: string, mode: 'dry' | 'record'): Promise<ProjectRunResult>;
  stopRun(): void;
  onTake(slug: string): void;
  emit(state: PipelineState): void;
  /**
   * Voices the narration after post-production; returns a line for the stage summary, or null
   * when there is no voice or key yet (optional in tests). With `narration` (a paced take), the
   * plan's final narration is put on the steps first.
   */
  voiceover?(slug: string, group: string, narration?: Plan): Promise<string | null>;
  /**
   * The project's explainer jobs, for a redo of post-production (optional in tests): reopen them
   * all for a new storyboard, and count those still being made.
   */
  explainers?: {
    reopenAll(
      slug: string,
      note: string,
      review?: boolean,
    ): Promise<{ sceneId: string; brief: string; storyboard?: unknown }[]>;
    pending(slug: string): Promise<{ storyboarding: number; review: number; building: number }>;
    /** Of these scenes, the storyboards waiting for review without a passing check_scene draft. */
    undrafted?(slug: string, sceneIds: string[]): Promise<{ sceneId: string; failed: boolean }[]>;
  };
  /**
   * Scene files (workspace-relative) of the other parts of this project's series already made in
   * the current style (with the opening and closing cards): the look a redo follows.
   */
  styleReferences?(slug: string): Promise<string[]>;
  /** Pieces of the recording played faster than recorded (output seconds), for the redo. */
  speedPieces?(slug: string): Promise<{ from: number; to: number; rate: number; manual: boolean }[]>;
  /** Stretches of the video still playing with no voice (after the voice-over and fit). */
  silences?(slug: string): Promise<Silence[]>;
  /**
   * Voice-first recording (optional in tests). `paceBlocker` says why a project can't be voiced
   * before recording (no voice or key), or null; `voicePace` voices the plan's narration into
   * pace.json and returns a line for the stage summary; `clearPace` removes it.
   */
  pace?: {
    blocker(slug: string): Promise<string | null>;
    voice(
      slug: string,
      plan: Plan,
      progress?: (p: Omit<PipelineProgress, 'slug' | 'stage'>) => void,
    ): Promise<string>;
    clear(slug: string): Promise<void>;
    /** The voiced lines with their ElevenLabs word timings, for the align stage. */
    read?(slug: string): Promise<Pace | null>;
  };
  /** Item-by-item progress of the running stage, for the windows (optional in tests). */
  progress?(p: PipelineProgress): void;
  /** Which models the agent uses, from Settings (default balanced). */
  agentModel?(): Promise<ModelChoice>;
  /** Repairs the agent tries on its own before asking the user, from Settings (default 1). */
  maxRepairs?(): Promise<number>;
  /** The most a run may spend on the agent (US dollars), from Settings; null for no limit. */
  costLimit?(): Promise<number | null>;
  /** Knowledge commits after repairs (optional in tests). */
  git?: WorkspaceGit;
  onCommit?(): void;
}

type Decision =
  { kind: 'approve'; choice?: string; remember?: boolean } | { kind: 'revise'; feedback: string };

class Stopped extends Error {}

const REDO_NOTE =
  'Made again under the current rules: good motion graphics (relevant and relatable), the demo-video identity, and a full-frame review before it is done. Keep the idea; redesign what does not meet the rules.';

/** Stages that need the most capable model under the balanced setting: research and fixing. */
const DEEP_STAGES = new Set<PipelineStage>(['plan', 'repair']);
const OPUS = 'claude-opus-5-5';
const SONNET = 'claude-sonnet-5-5';

/** The Settings choice of models: a preset, or custom models for the deep and the writing stages. */
export type ModelChoice = 'balanced' | 'opus' | 'sonnet' | { deep: string; writing: string };

/** The model an agent stage runs on for the Settings choice. */
export function modelFor(stage: PipelineStage, choice: ModelChoice): string {
  if (choice === 'opus') return OPUS;
  if (choice === 'sonnet') return SONNET;
  const { deep, writing } = choice === 'balanced' ? { deep: OPUS, writing: SONNET } : choice;
  return DEEP_STAGES.has(stage) ? deep : writing;
}

type LateCueNext = { stage: 'post' | 'align'; feedback?: string };

/** A late action this close to its word after the edit counts as fixed. */
const CUE_SLACK = 0.15;

const lateCount = (cues: LateCueFix[]) => `${cues.length} action${cues.length === 1 ? '' : 's'}`;

/** What the edit does with late actions, for the stage summary. */
function editSummary(cues: LateCueFix[]): string {
  const fixed = cues.filter((c) => c.cut !== null && c.left <= CUE_SLACK);
  const parts = [
    fixed.length
      ? `${fixed.length} fixed in the edit (${fixed.map((c) => `${c.stepId} ${c.cut} s of waiting cut`).join(', ')})`
      : '',
    cues.length > fixed.length ? `${cues.length - fixed.length} still late` : '',
  ].filter(Boolean);
  return parts.join(', ');
}

/** A stage resumes by itself after a reload at most once in this long. */
const AUTO_RESUME_MS = 120_000;

interface StageResult {
  ok: boolean;
  summary: string;
  /** One line describing skill changes, used as the knowledge commit message. */
  knowledge?: string;
}

interface Live {
  abort: AbortController;
  /** Resolves the waiting gate. */
  decide?: (d: Decision) => void;
  /** The user let this run go past its cost limit. */
  costApproved?: boolean;
  /** Resolves the agent stage the machine is waiting on. */
  stageDone?: { stage: PipelineStage; resolve: (r: StageResult) => void; done?: boolean };
  /** Steers sent while no agent stage ran: they open the next agent stage's instruction. */
  steers: string[];
  /** The user steered the agent during the current turn. */
  steered?: boolean;
  /** The engine is running a dry run or recording (a steer stops it). */
  engineRunning?: boolean;
  /** A steer stopped that run: go to the agent with the steer, not to the stopped gate. */
  steerStopped?: boolean;
}

/** How long after a steered turn ends to look for the turn the steer started. */
const STEER_SETTLE_MS = 1500;

const STAGE_STATUS: Partial<Record<PipelineStage, Project['status']>> = {
  storyboard_gate: 'storyboard',
  record: 'recording',
};

/**
 * Runs each project's production pipeline: plan → storyboard gate → script → dry run
 * (→ repair, capped) → narrate → voice → dry run → record → post → retro. Narrate and voice are
 * voice-first recording: the final narration is voiced before the take and the recorder paces
 * the script to it; without a voice or key they are skipped. Agent stages send an instruction into the
 * project's session and wait for `stage_done`; the engine runs dry runs and recordings itself,
 * so their result never depends on the agent's word. State is saved in `.studio/pipeline.json`.
 */
export class PipelineManager {
  private states = new Map<string, PipelineState>();
  private live = new Map<string, Live>();
  /** Product version seen in each project's latest run, for knowledge commit messages. */
  private versions = new Map<string, string>();

  constructor(private deps: PipelineDeps) {}

  private file(slug: string) {
    return path.join(this.deps.store.dir(slug), '.studio', 'pipeline.json');
  }

  /** Whether the project is a part of a series (its CLAUDE.md then has a Series section). */
  private async inSeries(slug: string): Promise<boolean> {
    return !!(await this.deps.store.open(slug).catch(() => null))?.project.series;
  }

  async get(slug: string): Promise<PipelineState> {
    const cached = this.states.get(slug);
    if (cached) return cached;
    let state = idlePipeline(slug);
    try {
      const parsed = PipelineState.safeParse(JSON.parse(await readFile(this.file(slug), 'utf8')));
      if (parsed.success) state = parsed.data;
    } catch {
      // No pipeline yet.
    }
    // A stage that was running when the engine stopped can't continue by itself (a gate can):
    // it is closed in the history, and the run can be resumed from it.
    if (state.status === 'running') {
      const history = state.history.map((h) =>
        h.endedAt === null ? { ...h, endedAt: Date.now(), ok: false, summary: 'Interrupted' } : h,
      );
      state = {
        ...state,
        status: 'stopped',
        history,
        error: 'The engine stopped while this stage was running. Resume to continue from it.',
      };
    }
    this.states.set(slug, state);
    return state;
  }

  private async set(slug: string, patch: Partial<PipelineState>): Promise<PipelineState> {
    const state = PipelineState.parse({ ...(await this.get(slug)), ...patch });
    this.states.set(slug, state);
    const file = this.file(slug);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(`${file}.tmp`, JSON.stringify(state, null, 2) + '\n');
    await rename(`${file}.tmp`, file);
    this.deps.emit(state);
    return state;
  }

  async start(
    slug: string,
    gates: Partial<PipelineState['gates']> = {},
    entry: PipelineEntry = 'plan',
  ): Promise<PipelineState> {
    await this.deps.store.open(slug);
    const cur = await this.get(slug);
    if (this.live.has(slug)) throw new RpcError('the pipeline is already running', 'bad_request');
    // A redo of post-production keeps the approved plan and the recording.
    const redo = entry === 'redo_post';
    if (redo && !cur.plan)
      throw new RpcError('this project has no approved plan: run it from the start instead', 'bad_request');
    if (redo && !(await this.hasTake(slug)))
      throw new RpcError('this project has no recording yet: run it from the start instead', 'bad_request');
    const { status: agent } = await this.deps.agents.get(slug).status();
    const state = await this.set(slug, {
      ...idlePipeline(slug),
      status: 'running',
      runId: `run-${Date.now().toString(36)}`,
      startedAt: Date.now(),
      gates: { ...cur.gates, ...gates },
      entry,
      costAtStart: agent.costUsd,
      ...(redo ? { plan: cur.plan, paced: cur.paced } : {}),
    });
    // A new redo also replaces storyboards left waiting for review by an earlier run; the run
    // itself (and a resume) keeps them.
    if (redo) await this.deps.explainers?.reopenAll(slug, REDO_NOTE, true);
    this.launch(slug, redo ? 'post' : entry);
    return state;
  }

  async approve(slug: string, opts: { choice?: string; remember?: boolean } = {}): Promise<PipelineState> {
    const state = await this.get(slug);
    const choices = state.gate?.choices;
    if (opts.choice !== undefined && !choices?.some((c) => c.id === opts.choice))
      throw new RpcError(`"${opts.choice}" is not a choice at this gate`, 'bad_request');
    return this.decide(slug, {
      kind: 'approve',
      ...(opts.choice !== undefined ? { choice: opts.choice } : {}),
      ...(opts.remember && state.gate?.remember ? { remember: true } : {}),
    });
  }

  async revise(slug: string, feedback: string): Promise<PipelineState> {
    return this.decide(slug, { kind: 'revise', feedback });
  }

  private async decide(slug: string, d: Decision): Promise<PipelineState> {
    const state = await this.get(slug);
    if (state.status !== 'waiting' || !state.gate)
      throw new RpcError('nothing is waiting for review', 'bad_request');
    const live = this.live.get(slug);
    if (live?.decide) {
      live.decide(d);
      return this.get(slug);
    }
    // A gate restored after a restart: continue from it.
    this.launch(slug, state.gate.stage, d);
    return this.get(slug);
  }

  /**
   * Steers the running pipeline, forcefully: the agent gets the text now, whatever is running.
   * - An agent stage: its turn (and any dry run its tool started) is interrupted and the steer
   *   goes into its queue, so the next turn starts from it.
   * - A dry run or recording: the run is stopped and the agent repairs with the steer.
   * - A gate: the steer is the user's revision.
   * Anything else (the voice-over) keeps it for the next agent stage.
   */
  async steer(slug: string, text: string): Promise<{ delivered: 'now' | 'next' }> {
    const live = this.live.get(slug);
    if (!live || live.abort.signal.aborted) throw new RpcError('the pipeline is not running', 'bad_request');
    if (live.decide) {
      await this.revise(slug, text);
      return { delivered: 'now' };
    }
    // A stage the agent already finished: the steer opens the next one instead.
    if (live.stageDone && !live.stageDone.done) {
      live.steered = true;
      const session = this.deps.agents.get(slug);
      this.deps.stopRun();
      await session.interrupt();
      await session.send(steerMessage(live.stageDone.stage, text), 'user', [], text);
      return { delivered: 'now' };
    }
    live.steers.push(text);
    if (live.engineRunning) {
      live.steerStopped = true;
      this.deps.stopRun();
      return { delivered: 'now' };
    }
    return { delivered: 'next' };
  }

  async stop(slug: string): Promise<PipelineState> {
    const live = this.live.get(slug);
    if (!live) {
      const state = await this.get(slug);
      return state.status === 'waiting'
        ? this.set(slug, { status: 'stopped', gate: null, endedAt: Date.now() })
        : state;
    }
    live.abort.abort();
    this.deps.stopRun();
    await this.deps.agents.get(slug).interrupt();
    return this.get(slug);
  }

  /**
   * Continues a stopped or failed run from the stage it was in, with its plan and history. A
   * repair starts again from the dry run that shows what to repair.
   */
  async resume(slug: string): Promise<PipelineState> {
    const state = await this.get(slug);
    if (this.live.has(slug)) throw new RpcError('the pipeline is already running', 'bad_request');
    if ((state.status !== 'stopped' && state.status !== 'failed') || !state.stage)
      throw new RpcError('there is no stopped run to resume', 'bad_request');
    const from: PipelineStage = state.stage === 'repair' ? 'dry_run' : state.stage;
    const next = await this.set(slug, {
      status: 'running',
      error: null,
      endedAt: null,
      gate: null,
      resumeOnStart: false,
    });
    this.launch(slug, from);
    return next;
  }

  /**
   * The engine is about to be reloaded (a dev code change): runs in progress are marked so the
   * next engine resumes them. Synchronous, because the watcher kills the process 5 s later.
   */
  prepareForReload(): void {
    for (const slug of this.live.keys()) {
      const state = this.states.get(slug);
      if (state?.status !== 'running') continue;
      const next = { ...state, resumeOnStart: true };
      this.states.set(slug, next);
      writeFileSync(this.file(slug), JSON.stringify(next, null, 2) + '\n');
    }
  }

  /**
   * At engine start: resumes the runs a reload interrupted, each stage at most once in
   * AUTO_RESUME_MS. Reloads in a row (code being edited) leave the run stopped for the user to
   * resume, instead of restarting it every few seconds.
   */
  async restore(): Promise<void> {
    for (const p of await this.deps.store.list().catch(() => [])) {
      const state = await this.get(p.slug).catch(() => null);
      if (!state?.resumeOnStart || !state.stage) continue;
      const again =
        state.autoResumed?.stage === state.stage && Date.now() - state.autoResumed.at < AUTO_RESUME_MS;
      if (again) {
        await this.set(p.slug, {
          resumeOnStart: false,
          error:
            'The engine restarted again while this stage ran: a file it loads changed. The "[tsx] change in" line in ~/.tutorial-studio/logs/engine-dev.log names it. Resume when it has settled.',
        });
        continue;
      }
      await this.set(p.slug, { autoResumed: { stage: state.stage, at: Date.now() } });
      await this.resume(p.slug).catch(() => {});
    }
  }

  /** Forgets a deleted project's pipeline (stop it first). */
  forget(slug: string): void {
    this.states.delete(slug);
  }

  /**
   * Feed mode: the captured demo, with its draft copied into script.spec.ts for the agent to
   * rewrite. Fails when nothing was captured.
   */
  private async capturedActions(slug: string): Promise<CaptureAction[]> {
    const dir = path.join(this.deps.store.dir(slug), '.studio', 'capture');
    const trace = await readFile(path.join(dir, 'trace.json'), 'utf8').catch(() => null);
    if (!trace) throw new Error('there is no captured demo: open Demo it on the brief first');
    const actions = CaptureAction.array().parse((JSON.parse(trace) as { actions: unknown }).actions);
    if (!actions.length) throw new Error('the captured demo has no actions');
    // A resumed stage keeps what the agent already wrote.
    const script = path.join(this.deps.store.dir(slug), 'script.spec.ts');
    const draft = path.join(dir, 'draft.spec.ts');
    const [s, d] = await Promise.all([stat(script).catch(() => null), stat(draft)]);
    if (!s || s.mtimeMs < d.mtimeMs) await copyFile(draft, script);
    return actions;
  }

  /** `save_plan` from the agent. */
  async savePlan(slug: string, plan: unknown): Promise<Plan> {
    const parsed = Plan.parse(plan);
    await this.set(slug, { plan: parsed });
    return parsed;
  }

  /** Storyboard edits from the user, while the plan is waiting for review. */
  async editPlan(slug: string, edits: PlanEdit[]): Promise<PipelineState> {
    const state = await this.get(slug);
    if (
      !state.plan ||
      state.status !== 'waiting' ||
      (state.gate?.kind !== 'storyboard' && state.gate?.kind !== 'narration')
    )
      throw new RpcError(
        'the plan can only be edited during the storyboard or narration review',
        'bad_request',
      );
    const plan = structuredClone(state.plan);
    for (const e of edits) {
      if (e.op === 'step') {
        const step = plan.steps.find((s) => s.id === e.id);
        if (!step) throw new RpcError(`no step "${e.id}" in the plan`, 'not_found');
        step[e.field] = e.value;
      } else {
        const ex = plan.explainers[e.index];
        if (!ex) throw new RpcError(`no explainer ${e.index} in the plan`, 'not_found');
        ex.idea = e.idea;
      }
    }
    return this.set(slug, { plan: Plan.parse(plan) });
  }

  /** `stage_done` from the agent: returns the text the tool replies with. */
  stageDone(slug: string, stage: PipelineStage, ok: boolean, summary: string, knowledge?: string): string {
    const waiting = this.live.get(slug)?.stageDone;
    if (!waiting) return 'No pipeline stage is waiting for you right now; nothing to do.';
    if (waiting.stage !== stage)
      return `The pipeline is waiting for the "${waiting.stage}" stage, not "${stage}".`;
    waiting.done = true;
    waiting.resolve({ ok, summary, ...(knowledge ? { knowledge } : {}) });
    return ok
      ? `Stage "${stage}" recorded. Finish your turn now; the pipeline continues with the next stage.`
      : `Stage "${stage}" marked as blocked; the user will be asked for help. Finish your turn now.`;
  }

  /** Waits `ms`, or throws Stopped as soon as the run is stopped. */
  private pause(live: Live, ms: number): Promise<void> {
    if (live.abort.signal.aborted) return Promise.reject(new Stopped());
    return new Promise((resolve, reject) => {
      const t = setTimeout(resolve, ms);
      live.abort.signal.addEventListener(
        'abort',
        () => {
          clearTimeout(t);
          reject(new Stopped());
        },
        { once: true },
      );
    });
  }

  /** The project has a recorded take on its timeline. */
  private async hasTake(slug: string): Promise<boolean> {
    const raw = await readFile(path.join(this.deps.store.dir(slug), 'tutorial.json'), 'utf8').catch(
      () => null,
    );
    return !!raw && ((JSON.parse(raw) as { takes?: unknown[] }).takes?.length ?? 0) > 0;
  }

  private launch(slug: string, from: PipelineStage, decision?: Decision) {
    const live: Live = { abort: new AbortController(), steers: [] };
    this.live.set(slug, live);
    void this.run(slug, live, from, decision)
      .catch(async (e: unknown) => {
        if (e instanceof Stopped || live.abort.signal.aborted)
          await this.set(slug, { status: 'stopped', gate: null, endedAt: Date.now() });
        else
          await this.set(slug, {
            status: 'failed',
            gate: null,
            endedAt: Date.now(),
            error: e instanceof Error ? e.message : String(e),
          });
      })
      .finally(() => {
        if (this.live.get(slug) === live) this.live.delete(slug);
      });
  }

  private async begin(slug: string, stage: PipelineStage) {
    const state = await this.get(slug);
    const status = STAGE_STATUS[stage];
    if (status) await this.deps.store.setStatus(slug, status).catch(() => {});
    await this.set(slug, {
      status: 'running',
      stage,
      gate: null,
      error: null,
      history: [...state.history, { stage, startedAt: Date.now(), endedAt: null, ok: null, summary: '' }],
    });
  }

  private async end(slug: string, ok: boolean, summary: string) {
    const state = await this.get(slug);
    const history = [...state.history];
    const last = history.at(-1);
    if (last && last.endedAt === null)
      history[history.length - 1] = { ...last, endedAt: Date.now(), ok, summary };
    await this.set(slug, { history });
  }

  /** Appends to the summary of the last finished stage. */
  private async annotate(slug: string, extra: string) {
    const state = await this.get(slug);
    const history = [...state.history];
    const last = history.at(-1);
    if (!last) return;
    history[history.length - 1] = { ...last, summary: last.summary ? `${last.summary} · ${extra}` : extra };
    await this.set(slug, { history });
  }

  /** Commits what the agent learned during a stage; reports the knowledge commits it made. */
  private async commitKnowledge(slug: string, summary: string, before: string | null) {
    const version = this.versions.get(slug) ?? null;
    const git = this.deps.git;
    if (!git) return;
    try {
      const own = await git.skillCommitsSince(before);
      const leftover = await git.commitSkills(summary, version);
      const commits = [...(leftover ? [leftover] : []), ...own];
      if (commits.length) {
        this.deps.onCommit?.();
        await this.annotate(slug, commits.map((c) => `${c.hash} ${c.subject}`).join('; '));
      }
    } catch (e) {
      await this.annotate(
        slug,
        `could not commit skill changes: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  /** Waits for the user at a gate. */
  private async gate(slug: string, live: Live, gate: Gate): Promise<Decision> {
    if (live.abort.signal.aborted) throw new Stopped();
    await this.set(slug, { status: 'waiting', stage: gate.stage, gate });
    const d = await new Promise<Decision>((resolve, reject) => {
      live.decide = resolve;
      live.abort.signal.addEventListener('abort', () => reject(new Stopped()), { once: true });
    });
    live.decide = undefined;
    await this.set(slug, { status: 'running', gate: null });
    return d;
  }

  /**
   * Sends an instruction and waits until the agent calls stage_done and its turn ends. A turn
   * that ends without stage_done gets one nudge; a second one counts as blocked.
   */
  private async agentStage(
    slug: string,
    live: Live,
    stage: PipelineStage,
    instruction: string,
  ): Promise<StageResult> {
    if (live.abort.signal.aborted) throw new Stopped();
    const session = this.deps.agents.get(slug);
    // The stage's model: by default the deep work on Opus, the writing on the faster Sonnet.
    const choice = (await this.deps.agentModel?.().catch(() => undefined)) ?? 'balanced';
    await session.setModel?.(modelFor(stage, choice));
    const name = await this.productName(slug);
    return new Promise((resolve, reject) => {
      let result: StageResult | null = null;
      let nudged = false;
      let turns = 0;
      const finish = (fn: () => void) => {
        off();
        live.stageDone = undefined;
        fn();
      };
      live.stageDone = { stage, resolve: (r) => (result = r) };
      live.steered = false;
      const off = session.subscribe((e: AgentEvent) => {
        const stopped = e.kind === 'error' && e.text.startsWith('The agent session stopped');
        const turnEnded = e.kind === 'result' || stopped;
        if (!turnEnded) return;
        const turn = ++turns;
        if (live.abort.signal.aborted) return finish(() => reject(new Stopped()));
        if (result) return finish(() => resolve(result!));
        // A steered turn that ended early isn't a strike: the steer may have started a turn of
        // its own (wait for it), or it was read in this one (carry on with the stage).
        if (live.steered && !stopped) {
          live.steered = false;
          setTimeout(() => {
            if (result || turns !== turn || live.abort.signal.aborted || !live.stageDone) return;
            void session.status().then(({ status }) => {
              if (status.state !== 'busy' && !result) void session.send(steerNudge(stage), 'pipeline');
            });
          }, STEER_SETTLE_MS);
          return;
        }
        if (!nudged) {
          nudged = true;
          void session.send(nudge(stage), 'pipeline');
          return;
        }
        finish(() =>
          resolve({ ok: false, summary: `The agent ended its turn twice without finishing "${stage}".` }),
        );
      });
      live.abort.signal.addEventListener('abort', () => finish(() => reject(new Stopped())), { once: true });
      const text = withSteers(instruction + productNote(name), live.steers.splice(0));
      void session.send(text, 'pipeline').catch((e: unknown) => finish(() => reject(e)));
    });
  }

  /** The project's product as the installed app names itself, or null when unknown. */
  private async productName(slug: string): Promise<string | null> {
    try {
      const { project } = await this.deps.store.open(slug);
      return getProduct(project.product).name;
    } catch {
      return null;
    }
  }

  /** An agent stage that may block: asks the user for help until it succeeds. */
  private async agentStageWithHelp(
    slug: string,
    live: Live,
    stage: PipelineStage,
    instruction: string,
    opts: { commit?: boolean } = {},
  ) {
    let text = instruction;
    for (;;) {
      await this.checkCost(slug, live, stage);
      await this.begin(slug, stage);
      const before = (await this.deps.git?.head()) ?? null;
      const r = await this.agentStage(slug, live, stage, text);
      await this.end(slug, r.ok, r.summary);
      if (opts.commit !== false) await this.commitKnowledge(slug, r.knowledge ?? r.summary, before);
      if (r.ok) return r;
      const d = await this.gate(slug, live, {
        stage,
        kind: 'help',
        title: `The agent needs help with "${stage}"`,
        text: r.summary,
      });
      text = d.kind === 'revise' ? `${instruction}\n\nThe user adds:\n\n${d.feedback}` : instruction;
    }
  }

  /**
   * Before an agent stage: once the run's agent cost passes the limit set in Settings, waits
   * at a help gate. Approving lets the run continue to the end without asking again.
   */
  private async checkCost(slug: string, live: Live, stage: PipelineStage) {
    const limit = await this.deps.costLimit?.().catch(() => null);
    if (!limit || live.costApproved) return;
    const { status } = await this.deps.agents.get(slug).status();
    const spent = status.costUsd - (await this.get(slug)).costAtStart;
    if (spent < limit) return;
    const d = await this.gate(slug, live, {
      stage,
      kind: 'help',
      title: 'This run reached its cost limit',
      text: `The agent has spent $${spent.toFixed(2)} on this run; the limit in Settings is $${limit.toFixed(2)}. Approve to finish the run anyway, or stop the pipeline.`,
    });
    if (d.kind === 'approve' || d.kind === 'revise') live.costApproved = true;
  }

  /**
   * The retrospective: the agent records lessons and product facts, then the user reviews the
   * knowledge diff. Approve commits it as one `lessons:` commit; revise asks the agent again.
   */
  private async retro(slug: string, live: Live) {
    const git = this.deps.git;
    let feedback: string | undefined;
    for (;;) {
      const history = (await this.get(slug)).history
        .filter((h) => h.stage !== 'retro' && h.stage !== 'storyboard_gate')
        .map((h) => ({ stage: h.stage, ok: h.ok, summary: h.summary }));
      const claudeMd = path.join(this.deps.store.workspace, 'CLAUDE.md');
      const claudeMdBytes = (await stat(claudeMd).catch(() => null))?.size ?? 0;
      const r = await this.agentStageWithHelp(
        slug,
        live,
        'retro',
        retroInstruction({ history, claudeMdBytes, ...(feedback ? { feedback } : {}) }),
        { commit: false },
      );
      const diff = (await git?.knowledgeDiff()) ?? '';
      if (!diff.trim()) {
        await this.annotate(slug, 'nothing new to record');
        return;
      }
      const d = await this.gate(slug, live, {
        stage: 'retro',
        kind: 'knowledge',
        title: 'Review what the agent learned',
        text: r.summary,
        diff,
      });
      if (d.kind === 'approve') {
        const version = this.versions.get(slug);
        const message = `lessons: ${knowledgeLine(r.knowledge ?? r.summary) || 'retrospective'}${version ? ` [${version}]` : ''}`;
        const c = await git!.commitKnowledge(message);
        if (c) {
          this.deps.onCommit?.();
          await this.annotate(slug, `${c.hash} ${c.subject}`);
        }
        return;
      }
      if (/^\s*(discard|reject|drop)\b/i.test(d.feedback)) {
        await git!.discardKnowledge();
        await this.annotate(slug, 'discarded by the user');
        return;
      }
      feedback = d.feedback;
    }
  }

  private async engineRun(
    slug: string,
    mode: 'dry' | 'record',
  ): Promise<ProjectRunResult | { error: string }> {
    try {
      const r = await this.deps.runProject(slug, mode);
      if (r.take) this.deps.onTake(slug);
      return r;
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }

  /**
   * The tutorial's estimated length on camera when it runs well past the brief's (more than a
   * quarter, and at least 30 s, over its upper bound); null when it fits or isn't known.
   */
  private async overBudget(slug: string) {
    const timing = (await readTimings(this.deps.store.dir(slug)))?.steps ?? [];
    const brief = await this.deps.store.readBrief(slug).catch(() => null);
    const length = BRIEF_LENGTHS.find((l) => l.value === brief?.length);
    if (!timing.length || !length) return null;
    const seconds = timing.reduce((n, s) => n + s.recorded, 0);
    const max = length.seconds[1];
    return seconds > max * 1.25 && seconds - max >= 30
      ? { seconds, target: length.text.toLowerCase(), timing }
      : null;
  }

  /**
   * Whether the script differs from the last one that passed a full dry run only in cues and
   * hold lengths, with every cue a word of its voiced line, so the product needn't run again.
   */
  private async cuesOnly(slug: string): Promise<boolean> {
    const dir = this.deps.store.dir(slug);
    const [text, passed, pace] = await Promise.all([
      readFile(path.join(dir, 'script.spec.ts'), 'utf8').catch(() => null),
      readFile(path.join(dir, DRY_SCRIPT), 'utf8').catch(() => null),
      this.deps.pace?.read?.(slug).catch(() => null) ?? null,
    ]);
    if (text === null || passed === null || !pace) return false;
    return normalizeScript(text) === passed && cueProblems(text, pace).length === 0;
  }

  /** After a passing dry run: record, or first narrate and voice for a paced take. */
  private async afterDryRun(slug: string): Promise<PipelineStage> {
    if ((await this.get(slug)).paced || !this.deps.pace) return 'record';
    const blocker = await this.deps.pace.blocker(slug);
    if (!blocker) return 'narrate';
    await this.annotate(slug, `${blocker} Recording without voice-first pacing.`);
    return 'record';
  }

  /**
   * After a paced recording with late actions: asks the user (unless the project has a saved
   * choice) whether to fix them in the edit (post-production, as usual) or fix the script and
   * record again (align, with the user's notes if they gave any).
   */
  private async lateCueChoice(slug: string, live: Live, cues: LateCueFix[]): Promise<LateCueNext> {
    const policy = (await this.get(slug)).gates.lateCues;
    const fixable = cues.filter((c) => c.cut !== null && c.left <= CUE_SLACK).length;
    const d: Decision =
      policy === 'edit'
        ? { kind: 'approve', choice: 'edit' }
        : policy === 'retake'
          ? { kind: 'approve', choice: 'retake' }
          : await this.gate(slug, live, {
              // Align: a decision restored after a restart continues from there.
              stage: 'align',
              kind: 'cues',
              title: `${lateCount(cues)} landed after ${cues.length === 1 ? 'its word' : 'their words'}`,
              text: [
                cues.map((c) => `- ${cueFixLine(c)}`).join('\n'),
                fixable === cues.length
                  ? 'The edit can put every one on its word by cutting dead time (waiting with nothing moving) before it; later actions in the step get a short freeze so they stay on theirs. Nothing is sped up.'
                  : `The edit can put ${fixable} of ${cues.length} on ${fixable === 1 ? 'its word' : 'their words'}; the rest stay late. Recording again fixes the script first so they land on time.`,
                'Fix in the edit to carry on to post-production, or record again. To change what is recorded again, ask the agent.',
              ].join('\n\n'),
              choices: [
                { id: 'edit', label: 'Fix in the edit' },
                { id: 'retake', label: 'Record again' },
              ],
              remember: true,
              cues,
            });
    return this.lateCueDecision(slug, d, cues);
  }

  /** Acts on the late-cue decision: post-production (fixed in the edit) or align (record again). */
  private async lateCueDecision(slug: string, d: Decision, cues: LateCueFix[]): Promise<LateCueNext> {
    if (d.kind === 'approve' && d.remember && (d.choice === 'edit' || d.choice === 'retake')) {
      const state = await this.get(slug);
      await this.set(slug, { gates: { ...state.gates, lateCues: d.choice } });
    }
    if (d.kind === 'approve' && (d.choice ?? 'edit') === 'edit') {
      await this.annotate(slug, `${lateCount(cues)} late: ${editSummary(cues)}`);
      return { stage: 'post' };
    }
    await this.annotate(
      slug,
      `${lateCount(cues)} late: fixing the script before recording again${d.kind === 'revise' ? ' (with your notes)' : ''}`,
    );
    return { stage: 'align', ...(d.kind === 'revise' ? { feedback: d.feedback } : {}) };
  }

  private async run(slug: string, live: Live, from: PipelineStage, decision?: Decision): Promise<void> {
    let stage: PipelineStage | 'done' = from;
    let pending = decision;
    let failure: {
      mode: 'dry' | 'record';
      stepId: string | null;
      error: string;
      errorDetail?: string;
      shot?: string | null;
    } | null = null;
    let helpFeedback: string | undefined;
    /**
     * A paced take with late cues: the user chooses (or has chosen for the project) between
     * fixing them in the edit and fixing the script to record again, once.
     */
    let retaken = false;
    let late: LateCueFix[] = [];
    let lateFeedback: string | undefined;
    /** A script well over the brief's length is sent back to be shortened, once. */
    let trimmed = false;

    // A help gate restored after an engine restart: the run that asked is gone, so the answer is
    // applied here, the way the waiting run would have used it.
    const restoredHelp = pending ? (await this.get(slug)).gate : null;
    if (pending && restoredHelp?.kind === 'help') {
      const d = pending;
      pending = undefined;
      const feedback = d.kind === 'revise' ? d.feedback : undefined;
      // Answering a help gate (a cost limit too) lets the run carry on to the end.
      live.costApproved = true;
      if (from === 'repair') {
        // Out of repairs: repair again, with the user's suggestion if they gave one.
        const st = await this.get(slug);
        const lastRun = st.history.filter((h) => h.stage === 'dry_run' || h.stage === 'record').at(-1);
        failure = {
          mode: lastRun?.stage === 'record' ? 'record' : 'dry',
          stepId: null,
          error: lastRun?.summary || 'the last run failed',
        };
        await this.set(slug, { repairAttempts: 0 });
        helpFeedback = feedback;
      } else if ((from === 'dry_run' || from === 'record') && feedback) {
        // "You stopped the dry run / recording" with a change: repair with it (Try again reruns it).
        const what = from === 'record' ? 'recording' : 'dry run';
        failure = {
          mode: from === 'record' ? 'record' : 'dry',
          stepId: null,
          error: `the user stopped the ${what} to ask for a change`,
        };
        helpFeedback = feedback;
        stage = 'repair';
      } else if (feedback) {
        // A stuck agent stage: its next turn starts from the user's answer.
        live.steers.push(feedback);
      }
    }

    while (stage !== 'done') {
      if (live.abort.signal.aborted) throw new Stopped();
      switch (stage) {
        case 'plan': {
          const brief = await this.deps.store.readBrief(slug).catch(() => null);
          await this.deps.beforePlan?.(slug).catch(() => undefined);
          await this.agentStageWithHelp(
            slug,
            live,
            'plan',
            planInstruction({
              explainers: (brief?.explainers ?? 'designed') !== 'off',
              series: await this.inSeries(slug),
            }),
          );
          if (!(await this.get(slug)).plan)
            await this.agentStageWithHelp(
              slug,
              live,
              'plan',
              'You finished planning without saving a plan. Save it with save_plan, then call stage_done.',
            );
          stage = 'storyboard_gate';
          break;
        }
        case 'from_capture': {
          const brief = await this.deps.store.readBrief(slug).catch(() => null);
          const actions = await this.capturedActions(slug);
          await this.set(slug, { paced: false });
          await this.deps.pace?.clear(slug);
          await this.agentStageWithHelp(
            slug,
            live,
            'from_capture',
            fromCaptureInstruction({
              actions,
              explainers: (brief?.explainers ?? 'designed') !== 'off',
              series: await this.inSeries(slug),
            }),
          );
          if (!(await this.get(slug)).plan)
            await this.agentStageWithHelp(
              slug,
              live,
              'from_capture',
              'You finished without saving the steps. Save them with save_plan, update script.spec.ts to match, then call stage_done.',
            );
          stage = 'storyboard_gate';
          break;
        }
        case 'storyboard_gate': {
          const state = await this.get(slug);
          // Feed mode has no script stage: the script came with the steps.
          const next = state.entry === 'from_capture' ? 'dry_run' : 'script';
          if (!state.gates.storyboard && !pending) {
            stage = next;
            break;
          }
          let revised = false;
          for (;;) {
            await this.begin(slug, 'storyboard_gate');
            const plan = (await this.get(slug)).plan;
            const d =
              pending ??
              (await this.gate(slug, live, {
                stage: 'storyboard_gate',
                kind: 'storyboard',
                title: revised ? 'Review the revised storyboard' : 'Review the storyboard',
                text: `${plan?.steps.length ?? 0} steps planned. Approve to write and record the script, or ask the agent for changes.`,
              }));
            pending = undefined;
            if (d.kind === 'approve') {
              await this.end(slug, true, 'Approved');
              break;
            }
            await this.end(slug, true, `Changes requested: ${d.feedback}`);
            if (state.entry === 'from_capture')
              await this.agentStageWithHelp(slug, live, 'from_capture', captureReviseInstruction(d.feedback));
            else await this.agentStageWithHelp(slug, live, 'plan', reviseInstruction(d.feedback));
            revised = true;
          }
          stage = next;
          break;
        }
        case 'script': {
          const plan = (await this.get(slug)).plan;
          if (!plan) throw new Error('there is no plan to script');
          await this.set(slug, { paced: false });
          await this.deps.pace?.clear(slug);
          await this.agentStageWithHelp(slug, live, 'script', scriptInstruction(plan));
          stage = 'dry_run';
          break;
        }
        case 'dry_run':
        case 'record': {
          const mode: 'dry' | 'record' = stage === 'dry_run' ? 'dry' : 'record';
          await this.begin(slug, stage);
          // The cue check after the voice-over: if only cues and holds changed since the last
          // passing dry run, check the cues against the voiced lines without running the product.
          if (mode === 'dry' && (await this.get(slug)).paced && (await this.cuesOnly(slug))) {
            await this.end(
              slug,
              true,
              'Cues checked against the voiced lines (the rest of the script passed its dry run)',
            );
            failure = null;
            stage = 'record';
            break;
          }
          live.engineRunning = true;
          const r = await this.engineRun(slug, mode).finally(() => (live.engineRunning = false));
          if (live.abort.signal.aborted) throw new Stopped();
          // A steer stopped the run: straight to the agent with what the user said.
          if (live.steerStopped) {
            live.steerStopped = false;
            const what = mode === 'dry' ? 'dry run' : 'recording';
            await this.end(slug, false, `Stopped to steer the agent`);
            failure = { mode, stepId: null, error: `the user stopped the ${what} to steer the agent` };
            helpFeedback = live.steers.splice(0).join('\n');
            stage = 'repair';
            break;
          }
          if (!('error' in r)) {
            const start = r.events.find((e) => e.kind === 'marker' && e.name === 'start');
            const v = start?.kind === 'marker' ? start.data?.version : undefined;
            if (typeof v === 'string') this.versions.set(slug, v);
          }
          if ('error' in r) failure = { mode, stepId: null, error: r.error };
          else if (!r.passed)
            failure = {
              mode,
              stepId: r.failure?.stepId ?? null,
              error: r.failure?.error ?? 'failed',
              ...(r.failure?.errorDetail ? { errorDetail: r.failure.errorDetail } : {}),
              shot: r.failureShot ?? null,
            };
          else {
            failure = null;
            const steps = r.events.filter((e) => e.kind === 'step-end').length;
            const paced = (await this.get(slug)).paced;
            const left = leftoversLine(r.events);
            await this.end(
              slug,
              true,
              mode === 'dry'
                ? `${steps} steps passed${paced ? ', cues checked' : ''}${left ? ` · ${left}` : ''}`
                : `Recorded ${r.take?.id ?? 'a take'}${r.take ? ` (${r.take.duration.toFixed(1)} s)` : ''}${paced ? ` · ${driftLine(cueDrift(r.events))}` : ''}${r.timingCheck ? ` · ${r.timingCheck}` : ''}${left ? ` · ${left}` : ''}`,
            );
            // Repairs count until a take is recorded: a passing dry run followed by a failing
            // recording of the same step mustn't start the count again (that loops).
            if (mode === 'record') await this.set(slug, { repairAttempts: 0 });
            if (mode === 'record' && paced) {
              const cues = planCueFixes(r.events, busyIntervals(r.events)).cues;
              if (cues.length && retaken) {
                // Recorded again already: the edit fixes what it can.
                await this.annotate(slug, `${lateCount(cues)} late again: ${editSummary(cues)}`);
              } else if (cues.length) {
                const next = await this.lateCueChoice(slug, live, cues);
                if (next.stage === 'align') {
                  late = cues;
                  lateFeedback = next.feedback;
                  stage = 'align';
                  break;
                }
              }
            }
            if (mode === 'dry' && !paced && !trimmed) {
              const over = await this.overBudget(slug);
              if (over) {
                trimmed = true;
                await this.annotate(
                  slug,
                  `about ${Math.round(over.seconds / 60)} min on camera, the brief asks for ${over.target}: shortening`,
                );
                await this.agentStageWithHelp(slug, live, 'script', trimInstruction(over));
                stage = 'dry_run';
                break;
              }
            }
            stage = mode === 'dry' ? await this.afterDryRun(slug) : 'post';
            break;
          }
          await this.end(slug, false, `${failure.stepId ? `${failure.stepId}: ` : ''}${failure.error}`);
          // The user stopped the run themselves: nothing to repair, ask them what next.
          if (/stopped by user/i.test(failure.error)) {
            const what = mode === 'dry' ? 'dry run' : 'recording';
            const d = await this.gate(slug, live, {
              stage,
              kind: 'help',
              title: `You stopped the ${what}`,
              text: `The ${what} was stopped${failure.stepId ? ` at ${failure.stepId}` : ''}. Choose Try again to run it again as it is, or tell the agent what to change first. Stop the pipeline to end here.`,
            });
            if (d.kind === 'approve') {
              stage = mode === 'dry' ? 'dry_run' : 'record';
              break;
            }
            failure = { ...failure, error: `the user stopped the ${what} to ask for a change` };
            helpFeedback = d.feedback;
            stage = 'repair';
            break;
          }
          stage = 'repair';
          break;
        }
        case 'repair': {
          // The limit comes from Settings each time, so changing it applies to a running run.
          const max = await this.deps.maxRepairs?.().catch(() => undefined);
          if (max !== undefined && max !== (await this.get(slug)).maxRepairs)
            await this.set(slug, { maxRepairs: max });
          const state = await this.get(slug);
          if (!helpFeedback && state.repairAttempts >= state.maxRepairs) {
            // Out of repairs: ask the user, with what failed and what the agent last said it needs.
            const lastRepair = state.history.filter((h) => h.stage === 'repair').at(-1)?.summary;
            const where = failure?.stepId ? ` at ${failure.stepId}` : '';
            const d = await this.gate(slug, live, {
              stage: 'repair',
              kind: 'help',
              title: `The agent needs your help${where}`,
              text: [
                `The ${failure?.mode === 'record' ? 'recording' : 'dry run'} failed${where}: ${failure?.error ?? 'unknown error'}.`,
                state.repairAttempts && lastRepair
                  ? `After ${state.repairAttempts} repair${state.repairAttempts === 1 ? '' : 's'}, the agent says: ${lastRepair}`
                  : "The agent hasn't tried to repair it yet.",
                'Reply with a suggestion and the agent tries again with it, or choose Try again to let it try once more on its own.',
              ].join('\n\n'),
              ...(failure?.shot ? { image: failure.shot } : {}),
            });
            await this.set(slug, { repairAttempts: 0 });
            helpFeedback = d.kind === 'revise' ? d.feedback : undefined;
          }
          const attempt = (await this.get(slug)).repairAttempts + 1;
          await this.set(slug, { repairAttempts: attempt });
          // The failure card: what failed, where, and which attempt this is.
          this.deps.progress?.({
            slug,
            stage: 'repair',
            message: `Repairing ${failure?.stepId ?? 'the script'}, attempt ${attempt} of ${Math.max(1, state.maxRepairs)}`,
            items: [
              {
                id: 'failure',
                label: `${failure?.mode === 'record' ? 'Recording' : 'Dry run'} failed${failure?.stepId ? ` at ${failure.stepId}` : ''}`,
                detail: failure?.error ?? 'unknown error',
                state: 'failed',
                ...(failure?.shot ? { image: failure.shot } : {}),
              },
            ],
            version: Date.now(),
          });
          await this.agentStageWithHelp(
            slug,
            live,
            'repair',
            repairInstruction({
              attempt,
              max: Math.max(1, state.maxRepairs),
              mode: failure?.mode ?? 'dry',
              stepId: failure?.stepId ?? null,
              error: failure?.error ?? 'unknown error',
              ...(failure?.errorDetail ? { errorDetail: failure.errorDetail } : {}),
              ...(helpFeedback ? { feedback: helpFeedback } : {}),
            }),
          );
          helpFeedback = undefined;
          stage = 'dry_run';
          break;
        }
        case 'narrate': {
          const first = (await this.get(slug)).plan;
          if (!first) throw new Error('there is no plan to narrate');
          // A gate restored after a restart comes back with its decision: don't narrate again.
          const timing = (await readTimings(this.deps.store.dir(slug)))?.steps ?? [];
          if (!pending)
            await this.agentStageWithHelp(
              slug,
              live,
              'narrate',
              narrateInstruction(first, timing, { series: await recapNarration(this.deps.store.dir(slug)) }),
            );
          const onCamera = timing.reduce((n, s) => n + s.recorded, 0);
          if ((await this.get(slug)).gates.narration) {
            for (;;) {
              const before = new Map(
                ((await this.get(slug)).plan?.steps ?? []).map((x) => [x.id, x.narration]),
              );
              const lines = [...before.values()].filter((n) => n.trim());
              const words = lines.join(' ').split(/\s+/).filter(Boolean).length;
              const d =
                pending ??
                (await this.gate(slug, live, {
                  stage: 'narrate',
                  kind: 'narration',
                  title: 'Review the narration before the voice-over',
                  text: `${lines.length} line${lines.length === 1 ? '' : 's'}, about ${Math.round(words / 2.5)} s of speech${onCamera ? ` for about ${Math.round(onCamera)} s on camera` : ''}. Edit them in place, or ask the agent to tune them. The voice-over is made from them when you approve.`,
                }));
              // Edits made at the gate (also before a restart) compare against what the agent wrote.
              const agentWrote = pending ? null : before;
              pending = undefined;
              if (d.kind === 'revise') {
                await this.agentStageWithHelp(slug, live, 'narrate', reviseNarrationInstruction(d.feedback));
                continue;
              }
              const plan = (await this.get(slug)).plan!;
              const edited = plan.steps.filter((x) => !agentWrote || agentWrote.get(x.id) !== x.narration);
              if (edited.length && agentWrote)
                await this.agentStageWithHelp(slug, live, 'narrate', syncCuesInstruction(edited));
              else if (!agentWrote)
                // After a restart the edits are unknown: check every step's cues.
                await this.agentStageWithHelp(slug, live, 'narrate', syncCuesInstruction(plan.steps));
              break;
            }
          }
          stage = 'voice';
          break;
        }
        case 'voice': {
          const plan = (await this.get(slug)).plan;
          if (!plan) throw new Error('there is no plan to voice');
          await this.begin(slug, 'voice');
          try {
            const line = await this.deps.pace!.voice(slug, plan, (p) =>
              this.deps.progress?.({ slug, stage: 'voice', ...p }),
            );
            await this.end(slug, true, line);
            await this.set(slug, { paced: true });
            // The agent fits the script to the real lines, then a dry run checks the cues.
            stage = 'align';
          } catch (e) {
            await this.deps.pace!.clear(slug).catch(() => {});
            await this.end(
              slug,
              false,
              `${e instanceof Error ? e.message : String(e)} · recording without pacing`,
            );
            stage = 'record';
          }
          break;
        }
        case 'align': {
          // A late-cue gate restored after a restart comes back here with its decision.
          const restored = (await this.get(slug)).gate;
          if (pending && restored?.kind === 'cues') {
            late = restored.cues ?? [];
            const d = pending;
            pending = undefined;
            const next = await this.lateCueDecision(slug, d, late);
            if (next.stage !== 'align') {
              stage = next.stage;
              break;
            }
            lateFeedback = next.feedback;
          }
          if (late.length) retaken = true;
          const plan = (await this.get(slug)).plan;
          const pace = (await this.deps.pace?.read?.(slug).catch(() => null)) ?? null;
          const timing = (await readTimings(this.deps.store.dir(slug)))?.steps ?? [];
          const script = path.join(this.deps.store.dir(slug), 'script.spec.ts');
          const before = scriptOutline(await readFile(script, 'utf8').catch(() => ''));
          if (plan && pace)
            await this.agentStageWithHelp(
              slug,
              live,
              'align',
              alignInstruction(plan, pace, timing, late, lateFeedback),
            );
          // What the agent changed, in the stage's summary.
          const changed = outlineChanges(
            before,
            scriptOutline(await readFile(script, 'utf8').catch(() => '')),
          );
          if (plan && pace) await this.annotate(slug, changed ?? 'no cue or hold changes');
          // Fixing late cues may lengthen lines: new narration is voiced (and aligned) again.
          const after = (await this.get(slug)).plan;
          const rewritten =
            late.length > 0 && plan && after?.steps.some((s, i) => s.narration !== plan.steps[i]?.narration);
          late = [];
          lateFeedback = undefined;
          stage = rewritten ? 'voice' : 'dry_run';
          break;
        }
        case 'post': {
          const { plan, paced, runId, entry } = await this.get(slug);
          const redo = entry === 'redo_post';
          // A checklist for the windows: narration, voice-over and timing fit, explainers.
          const n = plan?.explainers.length ?? 0;
          const items: ProgressItem[] = [
            ...(redo
              ? [
                  {
                    id: 'redo',
                    label: 'Explainers made again with the current rules (you approve each storyboard)',
                    detail: '',
                    state: 'pending' as const,
                  },
                ]
              : [
                  { id: 'narration', label: 'Narration on the steps', detail: '', state: 'pending' as const },
                ]),
            { id: 'voice', label: 'Voice-over and timing fit', detail: '', state: 'pending' },
            {
              id: 'polish',
              label: 'Silent stretches (narrate or cut)',
              detail: '',
              state: 'pending',
            },
            { id: 'sync', label: 'Voice and picture in sync (frame by frame)', detail: '', state: 'pending' },
            ...(n && !redo
              ? [
                  {
                    id: 'explainers',
                    label: `${n} explainer${n === 1 ? '' : 's'} (the agent builds them, you approve each storyboard)`,
                    detail: '',
                    state: 'pending' as const,
                  },
                ]
              : []),
          ];
          const report = (id: string, state: ProgressItem['state'], detail = '', message?: string) => {
            const item = items.find((x) => x.id === id);
            if (item) Object.assign(item, { state, detail });
            this.deps.progress?.({
              slug,
              stage: 'post',
              message: message ?? `Post-production: ${item?.label.toLowerCase() ?? id}`,
              items: items.map((x) => ({ ...x })),
            });
          };
          const voice = async () => {
            if (!this.deps.voiceover) return;
            report('voice', 'active', 'voicing and fitting…');
            let failed = false;
            const note = await this.deps
              .voiceover(slug, runId ?? 'pipeline', paced && plan ? plan : undefined)
              .catch((e: unknown) => {
                failed = true;
                return `Voice-over failed: ${e instanceof Error ? e.message : String(e)}`;
              });
            report('voice', failed ? 'failed' : 'done', note ?? '');
            if (note) await this.annotate(slug, note);
          };
          if (redo) {
            // Post-production again under the current rules, on the recorded take.
            await this.begin(slug, 'post');
            report('redo', 'active', 'the agent is storyboarding the explainers again');
            const jobs = (await this.deps.explainers?.reopenAll(slug, REDO_NOTE)) ?? [];
            const speeds = (await this.deps.speedPieces?.(slug).catch(() => [])) ?? [];
            const references = (await this.deps.styleReferences?.(slug).catch(() => [])) ?? [];
            // After a restart, storyboards already waiting for review need nothing from the agent.
            if (jobs.length || speeds.length)
              await this.agentStageWithHelp(
                slug,
                live,
                'post',
                redoPostInstruction({
                  explainers: jobs.map((j) => ({ sceneId: j.sceneId, brief: j.brief })),
                  speeds,
                  references,
                }),
              );
            // stage_done isn't enough: each reopened explainer needs a draft that passed
            // check_scene (the tokens lint and the brand check), or its card shows nothing new.
            const ids = jobs.map((j) => j.sceneId);
            for (let tries = 0; ids.length && this.deps.explainers?.undrafted; tries++) {
              const missing = await this.deps.explainers.undrafted(slug, ids);
              if (!missing.length) break;
              let extra = '';
              if (tries >= 2) {
                const d = await this.gate(slug, live, {
                  stage: 'post',
                  kind: 'help',
                  title: 'Some explainers have no passing draft',
                  text: `The agent saved storyboards for ${missing.map((m) => m.sceneId).join(', ')} but no draft of them passed check_scene. Tell it what to change, or continue to review them as they are.`,
                });
                if (d.kind !== 'revise') break;
                extra = d.feedback;
              }
              await this.agentStageWithHelp(slug, live, 'post', redoDraftsInstruction(missing, extra));
            }
            // The user approves each storyboard in the Studio; the agent builds it. Wait for all.
            for (;;) {
              const p = await this.deps.explainers?.pending(slug);
              const left = p ? p.storyboarding + p.review + p.building : 0;
              if (!left) break;
              const parts = [
                p!.review
                  ? `${p!.review} storyboard${p!.review === 1 ? '' : 's'} waiting for your approval`
                  : '',
                p!.storyboarding ? `${p!.storyboarding} being storyboarded` : '',
                p!.building ? `${p!.building} being built` : '',
              ].filter(Boolean);
              report('redo', 'active', parts.join(' · '));
              await this.pause(live, 3_000);
            }
            report(
              'redo',
              'done',
              jobs.length
                ? `${jobs.length} explainer${jobs.length === 1 ? '' : 's'} made again`
                : 'no explainers',
            );
            await voice();
          } else if (paced) {
            // The narration is final and already voiced: it goes on the timeline right away, and
            // the agent only has explainers to add (voiced once they are in).
            await this.begin(slug, 'post');
            await this.end(slug, true, 'Final narration on the steps');
            report('narration', 'done', 'the approved narration');
            await voice();
            if (plan?.explainers.length) {
              report('explainers', 'active', 'the agent is building them');
              await this.agentStageWithHelp(slug, live, 'post', postInstruction(plan, { narrated: true }));
              report('explainers', 'done');
              await voice();
            }
          } else {
            report('narration', 'active', 'the agent is writing it');
            await this.agentStageWithHelp(slug, live, 'post', postInstruction(plan));
            report('narration', 'done');
            if (n) report('explainers', 'done');
            await voice();
          }
          // Stretches still playing with no voice: the agent narrates or cuts each.
          const total = (l: Silence[]) => Math.round(l.reduce((n, x) => n + x.seconds, 0));
          if (items.find((x) => x.id === 'voice')!.state === 'failed')
            report('polish', 'failed', 'skipped: the voice-over or its timing fit failed');
          else if (this.deps.silences) {
            const gaps = await this.deps.silences(slug).catch(() => []);
            if (!gaps.length) report('polish', 'done', 'none');
            else {
              report(
                'polish',
                'active',
                `${gaps.length} stretch${gaps.length === 1 ? '' : 'es'}, ${total(gaps)} s`,
              );
              await this.agentStageWithHelp(slug, live, 'post', polishInstruction(gaps));
              const left = await this.deps.silences(slug).catch(() => []);
              report(
                'polish',
                'done',
                left.length
                  ? `${gaps.length - left.length} of ${gaps.length} handled; ${left.length} left (${total(left)} s)`
                  : `all ${gaps.length} handled`,
              );
            }
          }
          // Frame by frame: the agent lines the voice up with the picture (freezes, cuts, moves).
          const voiced = items.find((x) => x.id === 'voice')!.state;
          if (voiced === 'failed')
            report('sync', 'failed', 'skipped: the voice-over or its timing fit failed');
          else if (voiced !== 'done') report('sync', 'done', 'no voice-over');
          else {
            report('sync', 'active', 'the agent is checking every action against its words');
            await this.agentStageWithHelp(slug, live, 'post', syncInstruction());
            report('sync', 'done');
          }
          report(
            'voice',
            items.find((x) => x.id === 'voice')!.state,
            items.find((x) => x.id === 'voice')!.detail,
            'Post-production done',
          );
          stage = 'qa';
          break;
        }
        case 'qa': {
          await this.agentStageWithHelp(slug, live, 'qa', qaInstruction());
          stage = 'retro';
          break;
        }
        case 'retro': {
          await this.retro(slug, live);
          stage = 'done';
          break;
        }
      }
    }
    await this.deps.store.setStatus(slug, 'edit').catch(() => {});
    await this.set(slug, { status: 'done', stage: null, gate: null, endedAt: Date.now() });
  }
}
