import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseTimeline, RecorderEvent, RpcError, withCards, withTake, type Take } from '@studio/core';
import { cardPlan } from './seriesOutputs';
import { withAutoOverlays } from './autoOverlays';
import {
  loadScript,
  probe,
  runTutorial,
  type LiveAction,
  type RunResult,
  type RunStage,
  type ScreencastFrame,
} from '@studio/recorder/node';
import { readPace } from './pace';
import { productSkill, ScriptLibrary } from './scriptLibrary';
import { DRY_SCRIPT, normalizeScript } from './pipeline/cueCheck';
import {
  checkLine,
  checkTimings,
  estimateTimings,
  readCalibration,
  readTimings,
  recordCalibration,
  saveTimings,
} from './stepTiming';
import type { ProjectStore } from './projects';
import type { Workspace } from './workspace';

export interface RecordCallbacks {
  signal?: AbortSignal;
  onStage?: (stage: RunStage) => void;
  onEvent?: (e: RecorderEvent) => void;
  onAction?: (a: LiveAction) => void;
  onPointer?: (p: { x: number; y: number; click: boolean }) => void;
  onFrame?: (f: ScreencastFrame) => void;
  onProgress?: (message: string) => void;
}

export interface ProjectRunResult extends RunResult {
  slug: string;
  takePath: string | null;
  codec: string | null;
  /** A recording compared with its dry-run estimate, e.g. "timing estimate 12% short". */
  timingCheck?: string | null;
  /** A failed run's screenshot, project-relative. */
  failureShot?: string | null;
  /** The run stopped after an earlier step, as asked (`until`). */
  partial?: boolean;
  /** Script-library portions this passing full run verified (see scriptLibrary.ts). */
  verifiedPortions?: string[];
}

/**
 * How to run a script: `dry` checks it quickly (no pacing), `record` records a take, and
 * `rehearse` runs at recording pace (pointer moves, typing, cues) without recording, for
 * failures that only happen at that pace.
 */
export type RunMode = 'dry' | 'record' | 'rehearse';

/**
 * Runs a project's script.spec.ts. Record mode saves recordings/take-N (video.mp4,
 * events.jsonl, poster.jpg), registers the take in tutorial.json and commits. With a pace.json
 * (voice-first recording), the take is paced to it and dry runs check the script's cues. A passing
 * dry run saves each step's estimated recorded length (.studio/timing.json).
 */
export async function runProjectScript(
  store: ProjectStore,
  workspace: Workspace,
  slug: string,
  mode: RunMode,
  cb: RecordCallbacks = {},
  opts: { until?: string; startFrom?: string | null; saveEndState?: string | null } = {},
): Promise<ProjectRunResult> {
  await workspace.ensure();
  const dir = store.dir(slug);
  const scriptFile = path.join(dir, 'script.spec.ts');
  const mod = await loadScript(scriptFile).catch((e: unknown) => {
    throw new RpcError(
      `could not load ${slug}/script.spec.ts: ${e instanceof Error ? e.message : String(e)}`,
      'bad_request',
    );
  });

  const { project } = await store.open(slug);
  const takeId = mode === 'record' ? await store.nextTakeId(slug) : null;
  const takePath = takeId ? `recordings/${takeId}` : null;
  const pace = await readPace(dir);
  // Full dry runs keep a still of each step for the storyboard review.
  const full = !opts.until;
  const shots = path.join(dir, '.studio', 'shots');
  if (mode === 'dry' && full) {
    await rm(shots, { recursive: true, force: true });
    await mkdir(shots, { recursive: true });
  }
  // The script as it ran: a passing full run verifies the library portions it imports.
  const ranScript = await readFile(scriptFile, 'utf8').catch(() => null);
  const result = await runTutorial(mod, {
    mode: mode === 'rehearse' ? 'record' : mode,
    product: project.product,
    ...(pace ? { pace } : {}),
    ...(mode === 'dry' && full ? { stepShotsDir: shots } : {}),
    ...(opts.until ? { until: opts.until } : {}),
    ...(opts.startFrom ? { startFrom: opts.startFrom } : {}),
    ...(takePath ? { takeDir: path.join(dir, takePath), takeId: takeId! } : {}),
    ...(takePath && opts.saveEndState ? { saveEndState: opts.saveEndState } : {}),
    captureTargets: false,
    ...cb,
  });

  // A passing dry run measures the product: the narration is planned from these step timings.
  // The workspace's calibration corrects the estimate by what earlier recordings took.
  if (mode === 'dry' && full && result.passed) {
    await saveTimings(dir, estimateTimings(result.events, (await readCalibration(workspace.root)).factor));
    // What passed, so a later change to cues and holds alone needn't run the product again.
    const text = await readFile(scriptFile, 'utf8').catch(() => null);
    if (text !== null) await writeFile(path.join(dir, DRY_SCRIPT), normalizeScript(text));
  }

  // A recording checks the estimate it was planned with, and refines the calibration.
  let timingCheck: string | null = null;
  if (mode === 'record' && result.passed) {
    const estimates = (await readTimings(dir))?.steps ?? [];
    const lines = Object.fromEntries(
      Object.entries(pace?.steps ?? {}).map(([id, l]) => [
        id,
        (pace?.leadIn ?? 0) + l.duration + (pace?.tail ?? 0),
      ]),
    );
    const checks = checkTimings(estimates, result.events, lines);
    if (checks.length) {
      await recordCalibration(workspace.root, checks).catch(() => {});
      timingCheck = checkLine(checks);
    }
  }

  let codec: string | null = null;
  if (result.take && takePath) {
    codec = (await probe(path.join(dir, takePath, 'video.mp4'))).codec;
    await registerTake(dir, result.take, takePath);
    await workspace.commit(`take: ${slug}/${takeId}`, [`projects/${slug}`]);
  }
  // A failed run keeps its screenshot for the repair card.
  let failureShot: string | null = null;
  if (!result.passed && result.failure?.screenshot.length) {
    failureShot = '.studio/shots/failure.png';
    await mkdir(path.join(dir, '.studio', 'shots'), { recursive: true });
    await writeFile(path.join(dir, failureShot), result.failure.screenshot);
  }

  let verifiedPortions: string[] = [];
  if (result.passed && full && ranScript !== null && mode !== 'rehearse')
    verifiedPortions = await new ScriptLibrary(
      workspace.root,
      await productSkill(workspace.root, project.product),
    )
      .verify(ranScript, { slug, mode })
      .catch(() => []);

  return { ...result, slug, takePath, codec, timingCheck, failureShot, partial: !full, verifiedPortions };
}

/**
 * Registers the take in tutorial.json (paths relative to the project) and derives the
 * recording scene and steps from its events. Existing overlays are kept.
 */
export async function registerTake(dir: string, take: Take, takePath: string): Promise<void> {
  const file = path.join(dir, 'tutorial.json');
  const tl = parseTimeline(JSON.parse(await readFile(file, 'utf8')));
  const entry: Take = { ...take, video: `${takePath}/video.mp4`, events: `${takePath}/events.jsonl` };
  const events = (await readFile(path.join(dir, entry.events), 'utf8'))
    .split('\n')
    .filter(Boolean)
    .map((l) => RecorderEvent.parse(JSON.parse(l)));
  const title = await readFile(path.join(dir, 'project.json'), 'utf8').then(
    (t) => (JSON.parse(t) as { title?: string }).title ?? '',
    () => '',
  );
  // The opening and closing cards go in with the first take; later takes keep them in place.
  const taken = withAutoOverlays(withTake(tl, entry, events), events);
  const next = tl.takes.length ? taken : withCards(taken, await cardPlan(dir, title));
  await writeFile(file, JSON.stringify(parseTimeline(next), null, 2) + '\n');
}

/** Step start/end times (take seconds) from a run's events. */
export function stepTimings(events: RecorderEvent[]) {
  return events
    .filter((e): e is Extract<RecorderEvent, { kind: 'step-start' }> => e.kind === 'step-start')
    .map((s) => ({
      id: s.stepId,
      title: s.title,
      start: s.t,
      end: events.find((e) => e.kind === 'step-end' && e.stepId === s.stepId)?.t ?? null,
    }));
}
