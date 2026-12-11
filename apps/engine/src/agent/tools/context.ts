import type { VideoCheckResult } from '../../videoCheck';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import type { ProjectStore } from '../../projects';
import type { TimelineStore } from '../../timeline';
import type { Catalog } from '../catalog';
import type { Runner } from '../../runner';
import type { PipelineManager } from '../../pipeline/machine';
import type { Voiceover } from '../../vo';
import type { RecordingEdits, TimingFit } from '../../timing';
import type { CheckResult } from '../../overlayCheck';
import type { SceneCheckResult } from '../../sceneCheck';
import type { Explainers } from '../../explainers';
import type { DocWriter } from '../../docs';

/** What the studio tools of one project can reach. */
export interface ToolContext {
  slug: string;
  store: ProjectStore;
  timelines: TimelineStore;
  catalog(): Promise<Catalog>;
  runner: Runner;
  pipeline: Pick<PipelineManager, 'savePlan' | 'stageDone'>;
  voiceover: Pick<Voiceover, 'generate' | 'addLine' | 'editLine' | 'removeLine'>;
  /** Hand edits to the recording in output time (speed, cut, freeze, restore). */
  edits: Pick<RecordingEdits, 'editRange' | 'freezeAt' | 'restoreCutAt'>;
  /** The timing fit (freezes and cuts of dead time around the voice-over; never speeds up). */
  fit: Pick<TimingFit, 'fit'>;
  checkOverlay(file: string, opts: { times?: number[]; instanceId?: string }): Promise<CheckResult>;
  checkScene(sceneId: string): Promise<SceneCheckResult>;
  /** The current version of an explainer scene (sceneCheck's sceneStamp). */
  sceneStamp(sceneId: string): Promise<string>;
  /**
   * The voice-over against the picture, action by action (syncCheck.ts), with frames at the
   * actions of the steps asked for (or the out-of-sync ones first).
   */
  checkSync(steps?: string[]): Promise<{
    text: string;
    issues: number;
    sheet: Buffer | null;
    labels: string[];
    total: number;
  }>;
  /** Final QA of the rendered video (see videoCheck.ts). */
  checkVideo(): Promise<VideoCheckResult>;
  explainers: Explainers;
  /**
   * Puts the series' part title or So far card right after the intro, with its props from the
   * series (or takes it out); returns what happened.
   */
  seriesCard(card: 'part_title' | 'so_far', on: boolean): Promise<string>;
  docs: Pick<DocWriter, 'save'>;
  /** Called after a run registered a new take (reload the timeline everywhere). */
  onTake(): void;
  /** Undo group of the agent's current turn: its patches undo as one step. */
  runId(): string;
}

export const json = (value: unknown): CallToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
});

export const fail = (text: string): CallToolResult => ({ content: [{ type: 'text', text }], isError: true });

export const round = (n: number) => Math.round(n * 1000) / 1000;

/** Long snapshots are cut so one tool result stays a reasonable size. */
export const cap = (s: string, n = 12000) =>
  s.length > n ? `${s.slice(0, n)}\n… (${s.length - n} more characters)` : s;
