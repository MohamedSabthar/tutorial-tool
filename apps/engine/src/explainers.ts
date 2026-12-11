import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  buildTimeMap,
  ExplainerJob,
  RpcError,
  Storyboard,
  type Beat,
  type ExplainerScene,
  type Timeline,
  type TimelinePatch,
} from '@studio/core';
import type { ProjectStore } from './projects';
import type { TimelineStore } from './timeline';
import type { Catalog } from './agent/catalog';

interface Deps {
  store: ProjectStore;
  timelines: TimelineStore;
  catalog(slug: string): Promise<Catalog>;
  /** Inserts an explainer scene at output time `at` (with transitions in and out); returns its id. */
  insertScene(slug: string, at: number, component: string, props: Record<string, unknown>): Promise<string>;
  removeScene(slug: string, sceneId: string): Promise<void>;
  /**
   * Applies a scene change so what follows in output time moves with it and derived overlays are
   * rebuilt (optional: without it the patch is applied as is).
   */
  editScene?(slug: string, label: string, edit: (tl: Timeline) => Timeline): Promise<unknown>;
  /** Sends a user-side message to the project's agent as a new run. */
  send(slug: string, text: string): Promise<void>;
  emit(slug: string): void;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Explainers made with the agent. `start` inserts a placeholder scene and asks for a storyboard;
 * the storyboard (beats with narration, visuals and rough frames from check_scene) waits for the
 * user; `approve` asks the agent to build it; the agent ends with `explainer_done`.
 */
export class Explainers {
  private jobs = new Map<string, ExplainerJob[]>();

  constructor(private deps: Deps) {}

  private file(slug: string) {
    return path.join(this.deps.store.dir(slug), '.studio', 'explainers.json');
  }

  async list(slug: string): Promise<ExplainerJob[]> {
    const cached = this.jobs.get(slug);
    if (cached) return cached;
    let list: ExplainerJob[] = [];
    try {
      list = ExplainerJob.array().parse(JSON.parse(await readFile(this.file(slug), 'utf8')));
    } catch {
      // None yet.
    }
    this.jobs.set(slug, list);
    return list;
  }

  private async save(slug: string, list: ExplainerJob[]) {
    this.jobs.set(slug, list);
    const f = this.file(slug);
    await mkdir(path.dirname(f), { recursive: true });
    await writeFile(`${f}.tmp`, JSON.stringify(list, null, 2));
    await rename(`${f}.tmp`, f);
    this.deps.emit(slug);
  }

  async get(slug: string, sceneId: string): Promise<ExplainerJob> {
    const job = (await this.list(slug)).find((j) => j.sceneId === sceneId);
    if (!job) throw new RpcError(`no explainer job for scene "${sceneId}"`, 'not_found');
    return job;
  }

  private async update(slug: string, sceneId: string, patch: Partial<ExplainerJob>) {
    const list = await this.list(slug);
    await this.save(
      slug,
      list.map((j) => (j.sceneId === sceneId ? ExplainerJob.parse({ ...j, ...patch }) : j)),
    );
    return this.get(slug, sceneId);
  }

  /** Where the scene sits, in words, for the agent. */
  private async where(slug: string, sceneId: string): Promise<string> {
    const { timeline } = await this.deps.timelines.get(slug);
    const tm = buildTimeMap(timeline);
    const span = tm.scenes.find((s) => s.sceneId === sceneId);
    if (!span) return '';
    const steps = timeline.steps.map((s) => ({ s, at: tm.toOutput(s.take, s.from)[0] ?? Infinity }));
    const before = [...steps].reverse().find((x) => x.at < span.start);
    const after = steps.find((x) => x.at >= span.end - 1.5);
    return ` It is scene ${sceneId} at ${r2(span.start)}–${r2(span.end)} s${before ? `, after step "${before.s.title}"` : ''}${after ? ` and before "${after.s.title}"` : ''}.`;
  }

  /** The storyboard request (sent as a message, or returned by insert_explainer). */
  /**
   * How this project makes explainers: designed (a scene coded for the idea; series parts keep
   * shared scenes in the series folder) or built-in (a built-in scene's props).
   */
  private async approach(slug: string): Promise<{ designed: boolean; where: string }> {
    const mode = (await this.deps.store.readBrief(slug).catch(() => null))?.explainers ?? 'designed';
    const series = (await this.deps.store.open(slug).catch(() => null))?.project.series?.slug;
    const where = series
      ? `series/${series}/scenes/<Name>.tsx (shared by every part of the series: later parts reuse and extend it) or projects/${slug}/scenes/<Name>.tsx (this part only)`
      : `projects/${slug}/scenes/<Name>.tsx`;
    return { designed: mode !== 'builtin', where };
  }

  async storyboardInstruction(slug: string, job: ExplainerJob): Promise<string> {
    const { designed, where } = await this.approach(slug);
    return [
      `[Explainer · storyboard] Make an explainer scene for: "${job.brief}".${await this.where(slug, job.sceneId)} A placeholder is in the timeline, with transitions in and out.`,
      job.feedback ? `The user asked for these changes to the last storyboard:\n\n${job.feedback}` : '',
      [
        'Follow the explainer-authoring skill, and plan each beat against the choreo-labs-demo-video-identity skill (which of its ten scene patterns it is closest to, which text motion, what lights up). Storyboard first, nothing detailed yet:',
        designed
          ? `1. Design a new scene for this idea (the brief asks for designed explainers; "Designed scenes" in the explainer-authoring skill): decide what the viewer sees change on each beat, drawn for this tutorial (its names, its flow, its real request and response), not a template with new labels. It is always a new file, ${where}. Built-in scenes (@studio/scenes-core) and RecordingFrame may be parts inside it, never the explainer itself. Name the file in the approach.`
          : '1. Pick the approach: reuse a built-in or library scene where you can (list_scenes).',
        'Make it a good motion graphic, relevant and relatable ("Motion graphics" in the explainer-authoring skill): the idea shown happening with this tutorial\'s own names, real request and response, in a picture the viewer already knows; each beat a move that carries the meaning, never a slide of text.',
        `2. save_storyboard({"sceneId": "${job.sceneId}", title, approach, beats: [{id, narration, visual}]}): 3–6 beats, one spoken narration line per beat (about 2.5 words per second). Each visual says what moves on that beat and what it stands for.`,
        designed
          ? `3. Write a rough draft of the file (enough to show each beat), set_explainer({"sceneId": "${job.sceneId}", component: "project:<Name>" or "series:<Name>", props, narration, beats}) with it, then check_scene({"sceneId": "${job.sceneId}"}) for a rough frame per beat.`
          : `3. set_explainer({"sceneId": "${job.sceneId}", component, props, narration, beats}) to a rough draft, then check_scene({"sceneId": "${job.sceneId}"}) for a rough frame per beat.`,
        'Stop there and end your turn: the user reviews the storyboard in the Studio before you build it.',
      ].join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  private async buildInstruction(slug: string, job: ExplainerJob): Promise<string> {
    const { designed, where } = await this.approach(slug);
    return [
      `[Explainer · build] The user approved the storyboard for scene ${job.sceneId} ("${job.brief}").${await this.where(slug, job.sceneId)}`,
      '```json\n' + JSON.stringify(job.storyboard, null, 2) + '\n```',
      [
        'Build it, following the explainer-authoring skill:',
        designed
          ? `1. Finish the scene file (${where}) from the approved storyboard, following "Designed scenes" in the skill, then set_explainer with it, its props, the narration (the storyboard's lines, as edited) and beats. Don't swap it for a built-in scene.`
          : `1. set_explainer with the final component, props, narration (the storyboard's lines, as edited) and beats. Write scenes/<Name>.tsx only if no built-in or library scene can show it.`,
        `2. check_scene({"sceneId": "${job.sceneId}"}) until it passes (including its guideline problems: text under 24 px, orange text, outside the 7% margins, in the caption zone) and each beat's frame matches the storyboard.`,
        `3. generate_voiceover({"stepIds": ["${job.sceneId}"]}), then check_scene again (the beats now follow the voice). If the voice-over can't be generated (no voice chosen in the brief, or no ElevenLabs key), skip it: the beats follow the narration text until it is voiced. Say so in the summary.`,
        `4. Review before you finish: check_scene({"sceneId": "${job.sceneId}", "frames": "all"}) sends every frame at full size. Look at each one against the demo-video identity checklist: overflowing, cut-off or overlapping text, text touching a border, boxes and lines that don't line up (edges, centres, equal gaps and padding), lines that miss a box, the margins and caption zone, and whether each beat shows what the storyboard says as a motion graphic (relevant names, a relatable picture, the motion carrying the idea), not a slide. Repair only what you find (don't redesign what works), then review again. Repeat until it passes and every frame looks right; explainer_done refuses until the scene as it is now has passed a full review.`,
        `Keep the transitions. Finish with explainer_done({"sceneId": "${job.sceneId}", "summary": "<one or two sentences>"}).`,
      ].join('\n'),
    ].join('\n\n');
  }

  /**
   * Inserts a placeholder scene at `at` and opens a job. With `ask`, also sends the storyboard
   * request to the agent (from the timeline); without it the caller (insert_explainer) passes the
   * instruction on itself.
   */
  async start(slug: string, at: number, brief: string, ask: boolean): Promise<ExplainerJob> {
    const sceneId = await this.deps.insertScene(slug, at, 'core:ShortExplainer', {
      headline: brief.length > 60 ? `${brief.slice(0, 57)}…` : brief,
      parts: ['Storyboard', 'In progress'],
      arrow: false,
    });
    const job = ExplainerJob.parse({ sceneId, brief, status: 'storyboarding', createdAt: Date.now() });
    await this.save(slug, [...(await this.list(slug)), job]);
    if (ask) await this.deps.send(slug, await this.storyboardInstruction(slug, job));
    return job;
  }

  /** save_storyboard: stores it, puts its narration and beats on the scene, and opens the review. */
  async saveStoryboard(slug: string, sceneId: string, input: unknown): Promise<ExplainerJob> {
    const storyboard = Storyboard.parse(input);
    await this.get(slug, sceneId);
    await this.patchScene(slug, sceneId, {
      narration: storyboard.beats.map((b) => b.narration),
      beats: storyboard.beats.map((b, i) => ({ id: b.id, at: `vo:${i}` as const })),
    });
    return this.update(slug, sceneId, { storyboard, status: 'review', feedback: '', draft: null });
  }

  private async patchScene(slug: string, sceneId: string, fields: Partial<ExplainerScene>) {
    const { timeline } = await this.deps.timelines.get(slug);
    const i = timeline.scenes.findIndex((s) => s.id === sceneId && s.kind === 'explainer');
    if (i < 0) throw new RpcError(`no explainer scene "${sceneId}"`, 'not_found');
    if (this.deps.editScene) {
      await this.deps.editScene(slug, 'Edit explainer', (tl) => ({
        ...tl,
        scenes: tl.scenes.map((sc, j) => (j === i ? ({ ...sc, ...fields } as typeof sc) : sc)),
      }));
      return;
    }
    const patch: TimelinePatch = Object.entries(fields).map(([k, value]) => ({
      op: 'replace' as const,
      path: `/scenes/${i}/${k}`,
      value,
    }));
    if (patch.length)
      await this.deps.timelines.patch(slug, patch, { author: 'agent', label: 'Edit explainer' });
  }

  /** set_explainer: the scene's component, props, narration and beats, validated. */
  async setScene(
    slug: string,
    sceneId: string,
    input: { component?: string; props?: Record<string, unknown>; narration?: string[]; beats?: Beat[] },
  ): Promise<string> {
    const { timeline } = await this.deps.timelines.get(slug);
    const scene = timeline.scenes.find(
      (s): s is ExplainerScene => s.id === sceneId && s.kind === 'explainer',
    );
    if (!scene) throw new RpcError(`no explainer scene "${sceneId}"`, 'not_found');
    const component = input.component ?? scene.component;
    const catalog = await this.deps.catalog(slug);
    const entry = catalog.entries.find((e) => e.id === component);
    if (!entry || entry.kind !== 'scene')
      throw new RpcError(
        `no scene component ${component}. Available: ${catalog.entries
          .filter((e) => e.kind === 'scene')
          .map((e) => e.id)
          .join(', ')}`,
        'bad_request',
      );
    if (entry.error) throw new RpcError(`${component} does not load: ${entry.error}`, 'bad_request');
    const props = input.props ?? (input.component && input.component !== scene.component ? {} : scene.props);
    const schema = catalog.schemas.get(component);
    const parsed = schema?.safeParse(props);
    if (parsed && !parsed.success)
      throw new RpcError(
        `props don't match ${component}: ${parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ')}`,
        'bad_request',
      );
    await this.patchScene(slug, sceneId, {
      component,
      props,
      ...(input.narration ? { narration: input.narration } : {}),
      ...(input.beats ? { beats: input.beats } : {}),
    });
    // A new component or props needs a new check_scene before the draft counts.
    const job = (await this.list(slug)).find((j) => j.sceneId === sceneId);
    if (job && (job.status === 'storyboarding' || job.status === 'review'))
      await this.update(slug, sceneId, { draft: null });
    const beatsNote = entry.beats?.length
      ? ` It animates on the beats ${entry.beats.join(', ')}${input.beats ? '' : ' (one per narration line)'}.`
      : '';
    return `Scene ${sceneId} now uses ${component}.${beatsNote} Check it with check_scene.`;
  }

  /** check_scene results during the storyboard: keep one frame per beat for the review cards. */
  async attachFrames(
    slug: string,
    sceneId: string,
    frames: { beat: string | null; png: Buffer }[],
    ok?: boolean,
  ) {
    const job = (await this.list(slug)).find((j) => j.sceneId === sceneId);
    if (!job || (job.status !== 'storyboarding' && job.status !== 'review')) return;
    const dir = path.join(this.deps.store.dir(slug), '.studio', 'explainers', sceneId);
    await mkdir(dir, { recursive: true });
    const out: Record<string, string> = {};
    for (const f of frames) {
      if (!f.beat) continue;
      const rel = `.studio/explainers/${sceneId}/${f.beat}-${Date.now().toString(36)}.png`;
      await writeFile(path.join(this.deps.store.dir(slug), rel), f.png);
      out[f.beat] = rel;
    }
    await this.update(slug, sceneId, {
      ...(Object.keys(out).length ? { frames: out } : {}),
      ...(ok === undefined ? {} : { draft: { ok, at: Date.now() } }),
    });
  }

  /** The user edits a beat's narration on a storyboard card. */
  async editBeat(slug: string, sceneId: string, beatId: string, narration: string) {
    const job = await this.get(slug, sceneId);
    if (!job.storyboard) throw new RpcError('there is no storyboard yet', 'bad_request');
    const storyboard = Storyboard.parse({
      ...job.storyboard,
      beats: job.storyboard.beats.map((b) => (b.id === beatId ? { ...b, narration } : b)),
    });
    await this.patchScene(slug, sceneId, { narration: storyboard.beats.map((b) => b.narration) });
    return this.update(slug, sceneId, { storyboard });
  }

  async approve(slug: string, sceneId: string) {
    const job = await this.get(slug, sceneId);
    if (job.status !== 'review' || !job.storyboard)
      throw new RpcError('this storyboard is not waiting for review', 'bad_request');
    const next = await this.update(slug, sceneId, { status: 'building' });
    await this.deps.send(slug, await this.buildInstruction(slug, next));
    return next;
  }

  async revise(slug: string, sceneId: string, feedback: string) {
    await this.get(slug, sceneId);
    const next = await this.update(slug, sceneId, { status: 'storyboarding', feedback });
    await this.deps.send(slug, await this.storyboardInstruction(slug, next));
    return next;
  }

  async cancel(slug: string, sceneId: string) {
    await this.get(slug, sceneId);
    await this.deps.removeScene(slug, sceneId).catch(() => {});
    return this.update(slug, sceneId, { status: 'cancelled' });
  }

  /**
   * Reopens the project's finished explainers to be made again under the current rules: each goes
   * back to storyboarding, keeping its brief and last storyboard as the starting point. Returns
   * the jobs that need a storyboard from the agent: those reopened and those still storyboarding.
   * Jobs being built are left as they are. Jobs waiting for review are reopened only on a new redo
   * (`review`), so a run that restarts (a resume, an engine reload) doesn't throw away storyboards
   * the user has yet to see, but starting the redo again replaces them.
   */
  async reopenAll(slug: string, note: string, review = false): Promise<ExplainerJob[]> {
    const open: ExplainerJob[] = [];
    for (const job of await this.list(slug)) {
      // The old frames go: the review cards show only the new draft.
      if (job.status === 'done' || (review && job.status === 'review'))
        open.push(
          await this.update(slug, job.sceneId, {
            status: 'storyboarding',
            feedback: note,
            frames: {},
            draft: null,
          }),
        );
      else if (job.status === 'storyboarding') open.push(job);
    }
    return open;
  }

  /**
   * Of these scenes, the storyboards waiting for review without a draft that passed check_scene
   * (none run since the storyboard or component changed, or the last one failed).
   */
  async undrafted(slug: string, sceneIds: string[]): Promise<{ sceneId: string; failed: boolean }[]> {
    return (await this.list(slug))
      .filter((j) => sceneIds.includes(j.sceneId) && j.status === 'review' && !j.draft?.ok)
      .map((j) => ({ sceneId: j.sceneId, failed: !!j.draft }));
  }

  /** How many explainers are still being made, by status (storyboarding, review, building). */
  async pending(slug: string): Promise<{ storyboarding: number; review: number; building: number }> {
    const list = await this.list(slug);
    const n = (s: ExplainerJob['status']) => list.filter((j) => j.status === s).length;
    return { storyboarding: n('storyboarding'), review: n('review'), building: n('building') };
  }

  async done(slug: string, sceneId: string, summary: string) {
    await this.get(slug, sceneId);
    return this.update(slug, sceneId, { status: 'done', summary });
  }
}
