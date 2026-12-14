import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import Fastify, { type FastifyInstance } from 'fastify';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  BRAND_RULES,
  RpcError,
  partGoal,
  RpcRequest,
  rpcMethods,
  TOKEN_HEADER,
  TOKEN_QUERY,
  type RpcEvent,
  type RpcEventData,
  type ProductConfig,
  type Pronunciation,
  type StudioSettings,
  type Brief,
  type SeriesEdit,
  type PlanEdit,
  type PipelineEntry,
  type RpcMethod,
  type RpcParams,
  type RpcReply,
  type RpcResult,
  formatIssues,
  RecorderEvent,
  withTake,
  buildTimeMap,
  insertExplainerScene,
  CARD_LENGTH,
  refreshCards as refreshCardProps,
  withCards,
  withSeriesCard,
  CARD_SCENE,
  OPENER_CLOSER,
  withTransitionsAround,
  outputRemapper,
  remapOutputItems,
  removeExplainerScene,
  type Timeline,
  type ExportSettings,
  type ProgressItem,
  type PieceEdit,
} from '@studio/core';
import { ProjectStore } from './projects';
import { cardPlan } from './seriesOutputs';
import { SeriesStore } from './series';
import { findClaude } from './claudeCode';
import { registerMedia } from './media';
import { isUiPath, registerUi, resolveUiUrl } from './ui';
import { SEED_DIR, Workspace } from './workspace';
import { Runner } from './runner';
import { stepTimings } from './recording';
import { readTimings } from './stepTiming';
import { startOverlayServer, type OverlayServer } from './overlayServer';
import { HELLO_OVERLAY } from './overlayTemplates';
import { TimelineStore, type Author } from './timeline';
import { AgentManager } from './agent/session';
import { studioServer } from './agent/mcp';
import { loadCatalog } from './agent/catalog';
import { modelFor, PipelineManager } from './pipeline/machine';
import { SeriesPlanner } from './seriesPlanner';
import { BrandEyes } from './brandEyes';
import { SeriesContext } from './seriesContext';
import { SeriesStarts } from './seriesStarts';
import { WorkspaceGit } from './workspaceGit';
import { knowledgeSummary, skillCoverage } from './brief';
import { projectCard } from './cards';
import { secretStore } from './secrets';
import { TtsService } from './tts';
import { Voiceover } from './vo';
import { projectSilences, readEvents, RecordingEdits, TimingFit } from './timing';
import { clearPace, readPace, voicePace } from './pace';
import { withAutoOverlays } from './autoOverlays';
import { withCaptions } from './captions';
import { annotationMessage } from './agent/annotationContext';
import { HeadlessStage } from './render';
import { Exporter } from './export';
import { DocWriter } from './docs';
import { beforeBrowserLaunch, RenderHost } from '@studio/exporters/node';
import { ensureChromium } from './runtime';
import { ProductsRegistry } from './productsFile';
import { BrandCheck } from './brandCheck';
import { checkVideo } from './videoCheck';
import { syncFrames, syncReport, syncText } from './syncCheck';
import { productSkill, ScriptLibrary } from './scriptLibrary';
import { Pronunciations } from './pronunciations';
import { claudeSignIn, setupStatus } from './setup';
import { checkOverlay } from './overlayCheck';
import { RunManager } from './runs';
import { Library } from './library';
import { Explainers } from './explainers';
import { checkScene, sceneStamp } from './sceneCheck';
import { execFile } from 'node:child_process';
import { constants as fsConstants, existsSync } from 'node:fs';
import {
  access,
  stat,
  readdir,
  mkdir as mkdirp,
  readFile as readFileP,
  writeFile as writeFileP,
} from 'node:fs/promises';
import {
  getProduct,
  launchCheck,
  openSignIn,
  probe,
  runSample,
  signInStatus,
  signOut,
} from '@studio/recorder/node';
import os from 'node:os';
import path from 'node:path';

export const ENGINE_VERSION = '0.0.1';

export interface EngineOptions {
  workspace: string;
  /** An older workspace to start `workspace` from, once, when it doesn't exist yet. Only read. */
  importFrom?: string;
  /** 0 picks a free port. */
  port?: number;
  /** Generated when omitted. */
  token?: string;
  logger?: boolean;
  /** Replaces the ElevenLabs service (tests). */
  tts?: TtsService;
}

export interface Engine {
  port: number;
  token: string;
  url: string;
  app: FastifyInstance;
  broadcast<E extends RpcEvent>(event: E, data: RpcEventData<E>): void;
  /** A dev code reload is coming: running pipelines resume in the next engine. */
  prepareForReload(): void;
  close(): Promise<void>;
}

type Handlers = { [M in RpcMethod]: (params: never) => Promise<RpcResult<M>> };

/** `~/x` → the home folder. */
const expandHome = (p: string) => (p === '~' || p.startsWith('~/') ? path.join(os.homedir(), p.slice(1)) : p);

/** Settings → Claude: the executable must run, the config folder must exist (both made absolute). */
async function checkClaudePaths(patch: Partial<StudioSettings>): Promise<Partial<StudioSettings>> {
  const out = { ...patch };
  if (patch.claudeExecutable) {
    const file = path.resolve(expandHome(patch.claudeExecutable.trim()));
    try {
      await access(file, fsConstants.X_OK);
      if (!(await stat(file)).isFile()) throw new Error('not a file');
    } catch {
      throw new RpcError(`${file} isn't an executable file`, 'bad_request');
    }
    out.claudeExecutable = file;
  }
  if (patch.claudeConfigDir) {
    const dir = path.resolve(expandHome(patch.claudeConfigDir.trim()));
    if (!(await stat(dir).catch(() => null))?.isDirectory())
      throw new RpcError(`${dir} isn't a folder`, 'bad_request');
    out.claudeConfigDir = dir;
  }
  return out;
}

const dataUrl = (png: Buffer) => `data:image/png;base64,${png.toString('base64')}`;

export async function startEngine(opts: EngineOptions): Promise<Engine> {
  const token = opts.token ?? randomBytes(24).toString('hex');
  if (opts.importFrom) await new Workspace(opts.workspace).importFrom(opts.importFrom);
  await mkdir(opts.workspace, { recursive: true });
  // The recorder launches what the workspace's products.json says.
  const products = new ProductsRegistry(opts.workspace);
  await products.load();
  const pronunciations = new Pronunciations(opts.workspace);
  const store = new ProjectStore(opts.workspace);
  const seriesStore = new SeriesStore(opts.workspace);
  const seriesStarts = new SeriesStarts({ projects: store, series: seriesStore });
  const workspace = new Workspace(opts.workspace);
  const timelines = new TimelineStore(store, (e) => broadcast('timeline.changed', e));
  // Composited frames for check_overlay (and later export); it needs the engine's own address.
  let listening = { port: 0, token };
  const headless = new HeadlessStage(() => listening);
  const brand = new BrandCheck({
    dir: (slug) => store.dir(slug),
    timeline: async (slug) => (await timelines.get(slug)).timeline,
    stage: {
      audit: (slug, times, opts) => headless.audit(slug, times, opts),
      render: (slug, times) => headless.render(slug, times),
    },
    progress: (p) => broadcast('brand.progress', p),
    changed: (slug) => broadcast('brand.changed', { slug }),
    eyes: new BrandEyes({
      workspace: opts.workspace,
      dir: (slug) => store.dir(slug),
      render: (slug, times) => headless.render(slug, times),
      claude: async () => {
        const s = await store.readSettings();
        return { executable: s.claudeExecutable ?? (await findClaude()), configDir: s.claudeConfigDir };
      },
      model: async () => {
        const s = await store.readSettings();
        return modelFor('qa', s.agentModel === 'custom' ? s.customModels : s.agentModel);
      },
      skills: async () =>
        (await readdir(path.join(opts.workspace, '.claude', 'skills'), { withFileTypes: true }))
          .filter((d) => d.isDirectory())
          .map((d) => d.name),
      kit: ((f) => (existsSync(f) ? f : null))(
        path.resolve(SEED_DIR, '../../../../docs/video-identity/demo-video-kit.html'),
      ),
      activity: () => {},
    }),
  });
  const runner = new Runner(
    store,
    workspace,
    (event, data) => broadcast(event, data),
    seriesStarts,
    (slug) =>
      void store.open(slug).then(
        ({ project }) => project.series && broadcast('series.changed', { slug: project.series.slug }),
        () => undefined,
      ),
  );
  let overlayServer: Promise<OverlayServer> | null = null;
  let overlayVersion = 0;
  const overlays = () =>
    (overlayServer ??= startOverlayServer(opts.workspace, (c) =>
      broadcast('overlays.changed', { ...c, version: ++overlayVersion }),
    ));
  const agents: AgentManager = new AgentManager({
    projectDir: (slug) => store.dir(slug),
    permissionMode: async (slug) => ((await store.readBrief(slug)).autoMode ? 'auto' : 'default'),
    claude: async () => {
      const s = await store.readSettings();
      // The Claude Code the user installed: the one named in Settings, else the one on this Mac.
      return { executable: s.claudeExecutable ?? (await findClaude()), configDir: s.claudeConfigDir };
    },
    workspaceDir: opts.workspace,
    mcpServers: (slug) =>
      studioServer({
        slug,
        store,
        timelines,
        runner,
        pipeline,
        voiceover,
        edits,
        fit: timing,
        explainers,
        docs,
        seriesCard: async (card, on) => {
          const plan = await cardPlan(store.dir(slug), (await store.open(slug)).project.title);
          // Outside a series the part title is the video's title alone (no series line or numeral).
          const component = card === 'part_title' ? CARD_SCENE.partTitle : CARD_SCENE.soFar;
          const props = !on ? null : card === 'part_title' ? plan.partTitle : (plan.soFar ?? null);
          if (on && !props)
            throw new RpcError(
              'no So far here: it is the first part, or the series has the So far card turned off',
              'bad_request',
            );
          const name = card === 'part_title' ? 'part title' : 'So far recap';
          await sceneEdit(
            slug,
            on ? `Add the ${name}` : `Remove the ${name}`,
            (tl) => withSeriesCard(tl, component, props),
            'agent',
          );
          return on
            ? `The ${name} is in, right after the intro (${CARD_LENGTH[component]} s). Everything after it moved later.`
            : `The ${name} is out.`;
        },
        checkScene: async (sceneId) =>
          checkScene({
            workspace: opts.workspace,
            slug,
            sceneId,
            timeline: (await timelines.get(slug)).timeline,
            overlays: await overlays(),
            stage: headless,
            brand: (range) => brand.measureOpen(slug, range),
          }),
        sceneStamp: async (sceneId) =>
          sceneStamp({
            workspace: opts.workspace,
            slug,
            sceneId,
            timeline: (await timelines.get(slug)).timeline,
            overlays: await overlays(),
          }),
        checkSync: async (steps) => {
          const { timeline } = await timelines.get(slug);
          const take = timeline.takes.at(-1);
          const events = take ? await readEvents(store.dir(slug), take.events).catch(() => []) : [];
          const report = syncReport(timeline, events);
          const frames = await syncFrames(headless, slug, report, steps);
          return { text: syncText(report, steps), issues: report.issues.length, ...frames };
        },
        checkVideo: async () => {
          const { timeline } = await timelines.get(slug);
          const take = timeline.takes.at(-1);
          const events = take ? await readEvents(store.dir(slug), take.events).catch(() => []) : [];
          // The brand check on every frame (saved, so the editor and export see it too).
          const brandReport = await brand.checkNow(slug).catch(() => null);
          const r = await checkVideo({
            slug,
            timeline,
            events,
            stage: headless,
            ...(brandReport ? { brand: brandReport.items } : {}),
          });
          // The contact sheets and issues on Live, as the agent sees them.
          const qa = path.join(store.dir(slug), '.studio', 'qa');
          await mkdir(qa, { recursive: true });
          await Promise.all(r.sheets.map((s, i) => writeFileP(path.join(qa, `sheet-${i + 1}.jpg`), s)));
          broadcast('pipeline.progress', {
            slug,
            stage: 'qa',
            message: r.issues.length
              ? `QA: ${r.issues.length} problem${r.issues.length === 1 ? '' : 's'} found`
              : 'QA: nothing found from the timeline and the take',
            items: [
              ...r.issues.map((issue, i) => ({
                id: `issue-${i}`,
                label: issue,
                detail: '',
                state: 'failed' as const,
              })),
              ...r.sheets.map((_, i) => ({
                id: `sheet-${i}`,
                label: `Contact sheet ${i + 1} of ${r.sheets.length}`,
                detail: '',
                state: 'done' as const,
                image: `.studio/qa/sheet-${i + 1}.jpg`,
              })),
            ],
            version: Date.now(),
          });
          return r;
        },
        checkOverlay: async (file, o) =>
          checkOverlay({
            workspace: opts.workspace,
            slug,
            file,
            timeline: (await timelines.get(slug)).timeline,
            overlays: await overlays(),
            stage: headless,
            ...o,
          }),
        onTake: () => {
          timelines.invalidate(slug);
          broadcast('project.changed', { slug });
        },
        catalog: async () => loadCatalog(await overlays(), slug),
        runId: (): string => agents.get(slug).runId,
      }),
    skills: async () =>
      (await readdir(path.join(opts.workspace, '.claude', 'skills'), { withFileTypes: true }))
        .filter((d) => d.isDirectory())
        .map((d) => d.name),
    emit: (e) => broadcast('agent.event', e),
    state: (s) => broadcast('agent.state', s),
  });
  const seriesPlanner = new SeriesPlanner({
    workspace: opts.workspace,
    series: seriesStore,
    product: (id) => {
      // A removed product still serves the series made with it.
      const p = products.list({ all: true }).find((x) => x.id === id);
      return p ? { name: p.name, skill: p.skill } : undefined;
    },
    claude: async () => {
      const s = await store.readSettings();
      return { executable: s.claudeExecutable ?? (await findClaude()), configDir: s.claudeConfigDir };
    },
    model: async () => {
      const s = await store.readSettings();
      return modelFor('plan', s.agentModel === 'custom' ? s.customModels : s.agentModel);
    },
    skills: async () =>
      (await readdir(path.join(opts.workspace, '.claude', 'skills'), { withFileTypes: true }))
        .filter((d) => d.isDirectory())
        .map((d) => d.name),
    changed: (slug) => broadcast('series.changed', { slug }),
    activity: (slug, text) => broadcast('series.activity', { slug, text }),
  });
  const seriesContext = new SeriesContext({
    projects: store,
    series: seriesStore,
    planSummary: async (project) => (await pipeline.get(project)).plan?.summary ?? null,
  });
  /** A part's opening and closing cards follow its series (titles, order, numbers, link). */
  const refreshCards = async (seriesSlug: string) => {
    for (const part of (await seriesStore.get(seriesSlug)).parts) {
      if (!part.project) continue;
      const { timeline } = await timelines.get(part.project).catch(() => ({ timeline: null }));
      if (!timeline) continue;
      const plan = await cardPlan(store.dir(part.project), (await store.open(part.project)).project.title);
      const next = refreshCardProps(timeline, plan);
      if (next === timeline) continue;
      await timelines.patch(part.project, [{ op: 'replace', path: '/scenes', value: next.scenes }], {
        author: 'auto',
        label: 'Series cards',
      });
    }
  };
  /** Series changes reach every part's CLAUDE.md and cards (never fails the change itself). */
  const syncSeries = async (slug: string) => {
    await seriesContext.syncSeries(slug).catch((e: unknown) => console.error(`series ${slug}: ${String(e)}`));
    await refreshCards(slug).catch((e: unknown) => console.error(`series ${slug} cards: ${String(e)}`));
  };
  void seriesPlanner.recover().catch((e: unknown) => console.error(`series: ${String(e)}`));
  const knowledge = new WorkspaceGit(opts.workspace);
  const tts = opts.tts ?? new TtsService(secretStore(), (slug) => store.dir(slug));
  // The packaged app downloads Chromium on first run (in the background, and before a render
  // host needs it).
  const chromiumLog = (line: string) => process.stderr.write(`[chromium] ${line}\n`);
  beforeBrowserLaunch(() => ensureChromium(chromiumLog));
  if (process.env.PLAYWRIGHT_BROWSERS_PATH) void ensureChromium(chromiumLog).catch(() => {});
  const timing = new TimingFit({ store, timelines });
  const edits = new RecordingEdits(timing, { store, timelines });
  const runs = new RunManager({
    workspace: opts.workspace,
    store,
    timelines,
    agents,
    render: (slug, times) => headless.render(slug, times),
    emit: (slug) => broadcast('runs.changed', { slug }),
  });
  /**
   * Applies a scene edit as one patch, then rebuilds what lives in output time and is derived
   * (captions from the voice-over, automatic overlays from the recording).
   */
  const sceneEdit = async (
    slug: string,
    label: string,
    edit: (tl: Timeline) => Timeline,
    author: 'user' | 'agent' = 'user',
  ) => {
    const { timeline } = await timelines.get(slug);
    let next = withCaptions(edit(timeline));
    const take = next.takes.at(-1);
    if (take) next = withAutoOverlays(next, await readEvents(store.dir(slug), take.events));
    const keys = ['scenes', 'transitions', 'overlays', 'captions', 'annotations', 'voice'] as const;
    const patch = keys
      .filter((k) => JSON.stringify(next[k]) !== JSON.stringify(timeline[k]))
      .map((k) => ({ op: 'replace' as const, path: `/${k}`, value: next[k] }));
    return timelines.patch(slug, patch, { author, label });
  };
  /** Inserts an explainer (with the default transitions next to the recording); returns the new state and its id. */
  const insertScene = async (
    slug: string,
    at: number,
    component: string,
    props: Record<string, unknown>,
    duration?: number,
    transitions = true,
  ) => {
    let sceneId = '';
    const state = await sceneEdit(slug, 'Insert explainer', (tl) => {
      const inserted = insertExplainerScene(tl, at, {
        kind: 'explainer',
        component,
        props,
        narration: [],
        beats: [],
        // Cards have the kit's fixed length; other explainers follow their voice-over.
        duration: duration ?? CARD_LENGTH[component] ?? 'auto',
        estimatedDuration: duration ?? CARD_LENGTH[component] ?? 6,
      });
      sceneId = inserted.sceneId;
      // The identity's transition for each side, by its job (core pickTransition).
      return transitions ? withTransitionsAround(inserted.timeline, sceneId) : inserted.timeline;
    });
    return { state, sceneId };
  };
  const explainers = new Explainers({
    store,
    timelines,
    catalog: async (slug) => loadCatalog(await overlays(), slug),
    insertScene: async (slug, at, component, props) =>
      (await insertScene(slug, at, component, props)).sceneId,
    // A scene whose length changes moves what follows it, and the automatic overlays are rebuilt.
    editScene: (slug, label, edit) =>
      sceneEdit(
        slug,
        label,
        (tl) => {
          const next = edit(tl);
          return remapOutputItems(next, outputRemapper(tl, next));
        },
        'agent',
      ),
    removeScene: async (slug, sceneId) => {
      await sceneEdit(slug, 'Remove explainer', (tl) => removeExplainerScene(tl, sceneId));
    },
    send: async (slug, text) => {
      await workspace.ensure();
      await runs.begin(slug, { prompt: text.split('\n')[0]!.slice(0, 200) });
      await agents.get(slug).send(text);
    },
    emit: (slug) => broadcast('explainers.changed', { slug }),
  });
  // Stills for the Markdown doc: exact frames from an export-mode host (software WebGL is fine).
  const stills = new RenderHost({
    engine: () => listening,
    uiUrl: () => resolveUiUrl(`http://127.0.0.1:${listening.port}`),
    exportMode: true,
  });
  const docs = new DocWriter({
    store,
    timelines,
    send: async (slug, text) => {
      await workspace.ensure();
      await runs.begin(slug, { prompt: text.split('\n')[0]!.slice(0, 200) });
      await agents.get(slug).send(text);
    },
    render: async (slug, t, timeline) => (await stills.render(slug, [t], timeline))[0]!.png,
  });
  const exporter = new Exporter({
    store,
    timelines,
    docs,
    workspace: opts.workspace,
    engine: () => listening,
    emit: (state) => broadcast('export.progress', state),
    frame: (f) => broadcast('export.frame', f),
  });
  const library = new Library({
    workspace: opts.workspace,
    timelines,
    overlays: () => overlays(),
    check: async (slug, file) =>
      checkOverlay({
        workspace: opts.workspace,
        slug,
        file,
        timeline: (await timelines.get(slug)).timeline,
        overlays: await overlays(),
        stage: headless,
      }),
    checkScene: async (slug, sceneId) =>
      checkScene({
        workspace: opts.workspace,
        slug,
        sceneId,
        timeline: (await timelines.get(slug)).timeline,
        overlays: await overlays(),
        stage: headless,
        brand: (range) => brand.measureOpen(slug, range),
      }),
    commit: async (message, paths) => {
      const head = await workspace.commit(message, paths);
      broadcast('workspace.changed', { head });
      return head;
    },
  });
  const voiceover = new Voiceover({
    store,
    timelines,
    tts,
    pronunciations: () => pronunciations.list(),
    after: (slug, o) => timing.fit(slug, o),
  });
  const pipeline: PipelineManager = new PipelineManager({
    store,
    beforePlan: (slug) => seriesContext.syncProject(slug),
    agents,
    runProject: (slug, mode) => runner.runProject(slug, mode),
    stopRun: () => runner.stop(),
    onTake: (slug) => {
      timelines.invalidate(slug);
      broadcast('project.changed', { slug });
    },
    emit: (s) => broadcast('pipeline.changed', s),
    progress: (p) => broadcast('pipeline.progress', p),
    silences: (slug) => projectSilences({ store, timelines }, slug),
    explainers: {
      reopenAll: (slug, note, review) => explainers.reopenAll(slug, note, review),
      pending: (slug) => explainers.pending(slug),
      undrafted: (slug, ids) => explainers.undrafted(slug, ids),
    },
    styleReferences: async (slug) => {
      // Other parts of the series that have the opening and closing cards (made in the identity).
      const series = (await store.open(slug)).project.series?.slug;
      if (!series) return [];
      const out: string[] = [];
      for (const p of await store.list()) {
        if (p.slug === slug || p.series?.slug !== series) continue;
        const { timeline } = await timelines.get(p.slug).catch(() => ({ timeline: null }));
        if (!timeline?.scenes.some((sc) => sc.kind === 'explainer' && OPENER_CLOSER.has(sc.component)))
          continue;
        for (const sc of timeline.scenes)
          if (sc.kind === 'explainer' && sc.component.startsWith('project:'))
            out.push(`projects/${p.slug}/scenes/${sc.component.slice('project:'.length)}.tsx`);
      }
      return [...new Set(out)];
    },
    speedPieces: async (slug) => {
      const { timeline } = await timelines.get(slug);
      return buildTimeMap(timeline)
        .segments.filter((x) => x.segment.kind === 'speed' && Math.abs(x.segment.rate - 1) > 0.01)
        .map((x) => {
          const seg = x.segment as Extract<typeof x.segment, { kind: 'speed' }>;
          return { from: x.start, to: x.end, rate: seg.rate, manual: !!seg.manual };
        });
    },
    voiceover: async (slug, group, narration) => {
      if (!(await store.voiceFor(slug))) return 'No voice chosen in the brief, so no voice-over yet.';
      if (!(await tts.status()).configured) return 'ElevenLabs has no key yet, so no voice-over.';
      if (narration) {
        // A paced take: its steps get the narration it was recorded against.
        const { timeline } = await timelines.get(slug);
        const ops = timeline.steps.flatMap((s, i) => {
          const text = narration.steps.find((p) => p.id === s.id)?.narration.trim();
          return text !== undefined && text !== s.narration
            ? [{ op: 'replace' as const, path: `/steps/${i}/narration`, value: text }]
            : [];
        });
        if (ops.length) await timelines.patch(slug, ops, { author: 'auto', group, label: 'Final narration' });
      }
      const r = await voiceover.generate(slug, { author: 'auto', group });
      // Live shows the item as failed, with why.
      if (r.fitError)
        throw new Error(
          `the ${r.lines.length} lines are saved, but the timing fit failed, so picture and voice are out of sync: ${r.fitError}`,
        );
      return `Voice-over: ${r.lines.length} lines, ${r.seconds.toFixed(1)} s.`;
    },
    pace: {
      blocker: async (slug) =>
        !(await store.voiceFor(slug))
          ? 'No voice chosen in the brief.'
          : !(await tts.status()).configured
            ? 'ElevenLabs has no key yet.'
            : null,
      voice: async (slug, plan, progress) => {
        // One row per narrated step: pending, voicing, then its length (and whether it was cached).
        const items: ProgressItem[] = plan.steps
          .filter((s) => s.narration.trim())
          .map((s) => ({ id: s.id, label: `${s.id} · ${s.title}`, detail: '', state: 'pending' }));
        const r = await voicePace(
          { store, tts, pronunciations: () => pronunciations.list() },
          slug,
          plan.steps,
          ({ stepId, total, done }) => {
            const item = items.find((x) => x.id === stepId);
            if (item) {
              item.state = done ? 'done' : 'active';
              item.detail = done
                ? `${done.seconds.toFixed(1)} s${done.cached ? ' · cached' : ''}`
                : 'voicing…';
              if (done) item.audio = done.audio;
            }
            // Lines are voiced together, so count what is finished rather than "line n of N".
            const finished = items.filter((x) => x.state === 'done').length;
            progress?.({
              message:
                finished === total
                  ? `Voiced all ${total} lines`
                  : `Voicing ${total} lines together · ${finished} done`,
              items: items.map((x) => ({ ...x })),
            });
          },
        );
        return `Voiced ${r.lines} line${r.lines === 1 ? '' : 's'} (${r.seconds.toFixed(1)} s) to pace the take`;
      },
      clear: (slug) => clearPace(store.dir(slug)),
      read: (slug) => readPace(store.dir(slug)),
    },
    costLimit: async () => (await store.readSettings()).maxCostPerRun,
    maxRepairs: async () => (await store.readSettings()).maxRepairs,
    agentModel: async () => {
      const s = await store.readSettings();
      return s.agentModel === 'custom' ? s.customModels : s.agentModel;
    },
    git: knowledge,
    onCommit: () => void workspace.status().then((st) => broadcast('workspace.changed', { head: st.head })),
  });
  const app = Fastify({ logger: opts.logger ?? false });

  const tokenOk = (candidate: unknown) => {
    if (typeof candidate !== 'string') return false;
    const a = Buffer.from(candidate);
    const b = Buffer.from(token);
    return a.length === b.length && timingSafeEqual(a, b);
  };

  // Everything except /health needs the session token (header, or query for <video>/WS).
  // The UI runs on another origin (tauri://localhost, or Vite in dev) and reads media with
  // fetch and as WebGL video textures, which both need CORS. Access stays token-protected.
  app.addHook('onRequest', async (req, reply) => {
    reply.header('access-control-allow-origin', '*');
    reply.header('access-control-allow-headers', `range, content-type, ${TOKEN_HEADER}`);
    reply.header('access-control-expose-headers', 'content-range, accept-ranges, content-length');
    if (req.method === 'OPTIONS') {
      reply.header('access-control-allow-methods', 'GET, HEAD, OPTIONS');
      return reply.code(204).send();
    }
    if (req.url === '/health' || isUiPath(req.url)) return;
    const q = (req.query as Record<string, unknown> | undefined)?.[TOKEN_QUERY];
    if (!tokenOk(req.headers[TOKEN_HEADER]) && !tokenOk(q))
      return reply.code(401).send({ error: 'unauthorized' });
  });
  app.get('/health', async () => ({ ok: true, version: ENGINE_VERSION }));
  // Library thumbnails (workspace overlays/thumbs/<Name>.jpg); token-checked like media.
  app.get<{ Params: { name: string }; Querystring: { kind?: string } }>(
    '/library/thumb/:name',
    async (req, reply) => {
      const file = library.thumbPath(req.params.name, req.query.kind === 'scene' ? 'scene' : 'overlay');
      if (!file) return reply.code(404).send({ error: 'not found' });
      reply.header('content-type', 'image/jpeg');
      reply.header('cache-control', 'no-cache');
      return reply.send(await readFileP(file));
    },
  );
  registerMedia(app, store);
  registerUi(app);

  const handlers: Handlers = {
    'pipeline.get': async ({ slug }: { slug: string }) => {
      await store.open(slug);
      return pipeline.get(slug);
    },
    'pipeline.start': async ({
      slug,
      gates,
      entry,
    }: {
      slug: string;
      gates?: { storyboard?: boolean; narration?: boolean };
      entry?: PipelineEntry;
    }) => {
      await workspace.ensure();
      // A series part waits for the part it starts from to be recorded.
      await seriesStarts.forRun(slug);
      // Restart from the storyboard or the Studio keeps a feed-mode tutorial on its demo.
      const from =
        entry ??
        ((await store.readBrief(slug).catch(() => null))?.mode === 'feed' &&
        (await runner.captureStatus(slug)).actions.length > 0
          ? 'from_capture'
          : 'plan');
      return pipeline.start(slug, gates ?? {}, from);
    },
    'pipeline.approve': async ({
      slug,
      choice,
      remember,
    }: {
      slug: string;
      choice?: string;
      remember?: boolean;
    }) =>
      pipeline.approve(slug, {
        ...(choice !== undefined ? { choice } : {}),
        ...(remember ? { remember } : {}),
      }),
    'pipeline.revise': async ({ slug, feedback }: { slug: string; feedback: string }) =>
      pipeline.revise(slug, feedback),
    'pipeline.stop': async ({ slug }: { slug: string }) => pipeline.stop(slug),
    'pipeline.steer': async ({ slug, text }: { slug: string; text: string }) => pipeline.steer(slug, text),
    'pipeline.resume': async ({ slug }: { slug: string }) => pipeline.resume(slug),
    'project.timing': async ({ slug }: { slug: string }) => readTimings(store.dir(slug)),
    'pipeline.editPlan': async ({ slug, edits }: { slug: string; edits: PlanEdit[] }) =>
      pipeline.editPlan(slug, edits),
    'brief.get': async ({ slug }: { slug: string }) => store.readBrief(slug),
    'brief.save': async ({ slug, brief }: { slug: string; brief: Brief }) => {
      const saved = await store.saveBrief(slug, brief);
      await agents
        .get(slug)
        .setPermissionMode(saved.autoMode ? 'auto' : 'default')
        .catch((e: unknown) =>
          console.error(`[agent ${slug}] could not change the permission mode: ${String(e)}`),
        );
      broadcast('project.changed', { slug });
      return saved;
    },
    'brief.addReference': async ({
      slug,
      source,
    }: {
      slug: string;
      source: RpcParams<'brief.addReference'>['source'];
    }) => store.addReference(slug, source),
    'brief.removeReference': async ({ slug, index }: { slug: string; index: number }) =>
      store.removeReference(slug, index),
    'skills.coverage': async ({ product, goal }: { product: string; goal: string }) =>
      skillCoverage(opts.workspace, product, goal),
    'knowledge.summary': async () => knowledgeSummary(opts.workspace),
    'vo.generate': async ({ slug, stepIds }: { slug: string; stepIds?: string[] }) =>
      voiceover.generate(slug, {
        ...(stepIds ? { stepIds } : {}),
        author: 'user',
        group: `vo-${Date.now()}`,
      }),
    'overlays.auto': async ({ slug }: { slug: string }) => {
      const { timeline } = await timelines.get(slug);
      const take = timeline.takes.at(-1);
      if (!take) throw new RpcError('this project has no take yet', 'bad_request');
      const events = await readEvents(store.dir(slug), take.events);
      const next = withAutoOverlays(timeline, events);
      const r = await timelines.patch(slug, [{ op: 'replace', path: '/overlays', value: next.overlays }], {
        author: 'auto',
        label: 'Automatic overlays',
      });
      return { ...r, count: next.overlays.filter((o) => o.author === 'auto').length };
    },
    'annotations.send': async ({ slug, ids }: { slug: string; ids?: string[] }) => sendNotes(slug, ids),
    'brand.send': async ({ slug, ids }: { slug: string; ids: string[] }) => {
      const report = await brand.get(slug);
      const items = (report?.items ?? []).filter((i) => ids.includes(i.id) && i.status === 'open');
      if (!items.length) throw new RpcError('none of these items is open', 'bad_request');
      const stamp = Date.now().toString(36);
      const notes = items.map((i, k) => ({
        id: `an-${stamp}${k}`,
        t: Math.round(i.from * 1000) / 1000,
        shape: i.box
          ? {
              kind: 'rect' as const,
              x: i.box.x,
              y: i.box.y,
              w: Math.max(1, i.box.w),
              h: Math.max(1, i.box.h),
            }
          : { kind: 'point' as const, x: 960, y: 540 },
        comment: `Brand check: ${BRAND_RULES[i.rule].title}. ${i.message}`,
        status: 'open' as const,
        brand: { item: i.id, rule: i.rule, target: i.target, image: i.image },
      }));
      await timelines.patch(
        slug,
        notes.map((n) => ({ op: 'add' as const, path: '/annotations/-', value: n })),
        { author: 'user', label: 'Send brand check items to the agent' },
      );
      await sendNotes(
        slug,
        notes.map((n) => n.id),
      );
      await brand.setStatus(
        slug,
        items.map((i) => i.id),
        'sent',
        Object.fromEntries(items.map((i, k) => [i.id, notes[k]!.id])),
      );
      return { sent: notes.length };
    },
    'scenes.insert': async (p: {
      slug: string;
      at: number;
      component: string;
      props?: Record<string, unknown>;
      duration?: number;
      transitions?: boolean;
    }) =>
      (await insertScene(p.slug, p.at, p.component, p.props ?? {}, p.duration, p.transitions !== false))
        .state,
    'cards.apply': async ({ slug }: { slug: string }) => {
      const plan = await cardPlan(store.dir(slug), (await store.open(slug)).project.title);
      return sceneEdit(slug, 'Add opening and closing', (tl) => withCards(tl, plan));
    },
    'brand.get': async ({ slug }: { slug: string }) => ({
      report: await brand.get(slug),
      running: brand.running(slug),
    }),
    'brand.check': async ({
      slug,
      range,
      visual,
    }: {
      slug: string;
      range: { from: number; to: number } | null;
      visual?: boolean;
    }) => {
      await store.open(slug);
      brand.start(slug, range, visual ?? false);
      return { started: true };
    },
    'brand.stop': async ({ slug }: { slug: string }) => {
      brand.stop(slug);
      return { ok: true };
    },
    'brand.ignore': async ({ slug, ids, ignore }: { slug: string; ids: string[]; ignore: boolean }) =>
      brand.ignore(slug, ids, ignore),
    'explainers.list': async ({ slug }: { slug: string }) => explainers.list(slug),
    'explainers.start': async ({ slug, at, brief }: { slug: string; at: number; brief: string }) =>
      explainers.start(slug, at, brief, true),
    'explainers.editBeat': async (p: { slug: string; sceneId: string; beatId: string; narration: string }) =>
      explainers.editBeat(p.slug, p.sceneId, p.beatId, p.narration),
    'explainers.approve': async ({ slug, sceneId }: { slug: string; sceneId: string }) =>
      explainers.approve(slug, sceneId),
    'explainers.revise': async ({
      slug,
      sceneId,
      feedback,
    }: {
      slug: string;
      sceneId: string;
      feedback: string;
    }) => explainers.revise(slug, sceneId, feedback),
    'explainers.cancel': async ({ slug, sceneId }: { slug: string; sceneId: string }) =>
      explainers.cancel(slug, sceneId),
    'scenes.remove': async ({ slug, sceneId }: { slug: string; sceneId: string }) =>
      sceneEdit(slug, 'Remove explainer', (tl) => {
        try {
          return removeExplainerScene(tl, sceneId);
        } catch (e) {
          throw new RpcError(e instanceof Error ? e.message : String(e), 'not_found');
        }
      }),
    'library.index': async () => library.index(),
    'library.promote': async ({ slug, id }: { slug: string; id: string }) => library.promote(slug, id),
    'runs.list': async ({ slug }: { slug: string }) =>
      (await runs.list(slug)).filter((r) => r.status !== 'empty'),
    'runs.get': async ({ slug, n }: { slug: string; n: number }) => ({
      run: await runs.get(slug, n),
      diff: await runs.diff(slug, n),
    }),
    'runs.accept': async ({ slug, n }: { slug: string; n: number }) => {
      const r = await runs.accept(slug, n);
      // Brand check items fixed by this run: measure them again (in the background).
      void runNotes(slug, n)
        .then((ids) => brand.recheck(slug, ids))
        .catch(() => {});
      return r;
    },
    'runs.reopen': async ({ slug, n }: { slug: string; n: number }) => {
      const r = await runs.reopen(slug, n);
      await brand.reopen(slug, await runNotes(slug, n)).catch(() => {});
      return r;
    },
    'runs.revert': async ({ slug, n }: { slug: string; n: number }) => {
      const r = await runs.revert(slug, n);
      await brand.reopen(slug, await runNotes(slug, n)).catch(() => {});
      return r;
    },
    'runs.followUp': async ({ slug, n, text }: { slug: string; n: number; text: string }) => {
      const r = await runs.get(slug, n);
      const message = `Follow-up on run #${n}${r.annotationIds.length ? ' (the same annotations)' : ''}: ${text}`;
      await runs.begin(slug, { prompt: text, annotationIds: r.annotationIds });
      await agents.get(slug).send(message);
      return { queued: true };
    },
    'captions.build': async ({ slug }: { slug: string }) => {
      const { timeline } = await timelines.get(slug);
      if (!timeline.voice.length) throw new RpcError('There is no voice-over to caption yet.', 'bad_request');
      const next = withCaptions(timeline);
      const take = timeline.takes.at(-1);
      const overlays = take
        ? withAutoOverlays(next, await readEvents(store.dir(slug), take.events)).overlays
        : next.overlays;
      return timelines.patch(
        slug,
        [
          { op: 'replace', path: '/captions', value: next.captions },
          { op: 'replace', path: '/overlays', value: overlays },
        ],
        { author: 'user', group: `captions-${Date.now()}`, label: 'Build captions' },
      );
    },
    'timing.fit': async ({ slug }: { slug: string }) =>
      timing.fit(slug, { author: 'user', group: `fit-${Date.now()}` }),
    'timeline.editPiece': async (p: {
      slug: string;
      sceneId: string;
      index: number;
      edit: PieceEdit;
      author: 'user' | 'agent';
    }) => timing.editPiece(p.slug, p, { author: p.author, group: `piece-${Date.now()}` }),
    'timeline.editRange': async (p: {
      slug: string;
      from: number;
      to: number;
      edit: { op: 'speed'; rate: number } | { op: 'remove' } | { op: 'auto' };
      author: 'user' | 'agent';
      label?: string;
    }) =>
      edits.editRange(
        p.slug,
        { from: p.from, to: p.to, edit: p.edit },
        {
          author: p.author,
          group: `range-${Date.now()}`,
          label: p.label,
        },
      ),
    'vo.peaks': async ({ slug, audio }: { slug: string; audio: string }) => voiceover.peaks(slug, audio),
    'vo.addLine': async (p: { slug: string; text: string; at: number; author: 'user' | 'agent' }) =>
      voiceover.addLine(p.slug, p, { author: p.author }),
    'vo.editLine': async (p: {
      slug: string;
      id: string;
      text?: string;
      at?: number;
      author: 'user' | 'agent';
    }) => voiceover.editLine(p.slug, p, { author: p.author }),
    'vo.removeLine': async (p: { slug: string; id: string; author: 'user' | 'agent' }) => {
      await voiceover.removeLine(p.slug, p, { author: p.author });
      return {};
    },
    'tts.status': async () => tts.status(),
    'tts.setKey': async ({ apiKey }: { apiKey: string }) => tts.setKey(apiKey),
    'tts.clearKey': async () => tts.clearKey(),
    'voices.list': async ({ refresh }: { refresh: boolean }) => tts.listVoices(refresh),
    'tts.synthesize': async (p: { slug: string; text: string; voiceId: string; modelId?: string }) => {
      await store.open(p.slug);
      const r = await tts.synthesize(p.slug, {
        text: p.text,
        voiceId: p.voiceId,
        ...(p.modelId ? { modelId: p.modelId } : {}),
      });
      return { hash: r.hash, audio: r.audio, duration: r.duration, cached: r.cached, alignment: r.alignment };
    },
    'agent.status': async ({ slug, history }: { slug: string; history: number }) => {
      await store.open(slug);
      return agents.get(slug).status(history);
    },
    'agent.send': async ({ slug, text }: { slug: string; text: string }) => {
      await store.open(slug);
      await workspace.ensure();
      await runs.begin(slug, { prompt: text });
      await agents.get(slug).send(text);
      return { queued: true };
    },
    'agent.interrupt': async ({ slug }: { slug: string }) => ({
      interrupted: await agents.get(slug).interrupt(),
    }),
    'agent.reset': async ({ slug }: { slug: string }) => agents.get(slug).reset(),
    'export.start': async ({ slug, settings }: { slug: string; settings: ExportSettings }) => {
      if ((await store.readSettings()).requireBrandCheck) {
        const block = await brand.exportBlock(slug);
        if (block) throw new RpcError(block, 'bad_request');
      }
      return exporter.start(slug, settings);
    },
    'export.plan': async ({ slug, settings }: { slug: string; settings: ExportSettings }) =>
      exporter.plan(slug, settings),
    'export.cancel': async ({ slug }: { slug: string }) => ({ cancelled: await exporter.cancel(slug) }),
    'export.status': async ({ slug }: { slug: string }) => exporter.status(slug),
    'product.signInStatus': async ({ product }: { product: string }) => signInStatus(getProduct(product).id),
    'product.signIn': async ({ product }: { product: string }) => {
      const id = getProduct(product).id;
      if (runner.busy) throw new RpcError('Wait for the current run to finish first.', 'bad_request');
      const { closed } = await openSignIn(id, {
        onProgress: (message) => broadcast('recorder.progress', { message, at: Date.now() }),
      }).catch((e: unknown) => {
        throw new RpcError(e instanceof Error ? e.message : String(e), 'bad_request');
      });
      void closed.then(async () => broadcast('product.signInChanged', await signInStatus(id)));
      const st = await signInStatus(id);
      broadcast('product.signInChanged', st);
      return st;
    },
    'product.signOut': async ({ product }: { product: string }) => {
      const id = getProduct(product).id;
      await signOut(id).catch((e: unknown) => {
        throw new RpcError(e instanceof Error ? e.message : String(e), 'bad_request');
      });
      const st = await signInStatus(id);
      broadcast('product.signInChanged', st);
      return st;
    },
    'project.reveal': async ({ slug, path: rel }: { slug: string; path: string }) => {
      const dir = store.dir(slug);
      const file = path.resolve(dir, rel);
      // The project's folder, or (for its series' shared scenes) its series' folder.
      const series = (await store.open(slug)).project.series;
      const roots = [dir, ...(series ? [seriesStore.dir(series.slug)] : [])];
      if (!roots.some((r) => file.startsWith(r + path.sep)) || !existsSync(file))
        throw new RpcError(`no ${rel} in this project`, 'not_found');
      if (process.platform !== 'darwin') return { ok: false };
      await new Promise<void>((resolve, reject) =>
        execFile('open', ['-R', file], (err) => (err ? reject(err) : resolve())),
      );
      return { ok: true };
    },
    'agent.permission': async (p: { slug: string; requestId: string; allow: boolean; message?: string }) => ({
      resolved: agents.get(p.slug).answerPermission(p.requestId, p.allow, p.message),
    }),
    'timeline.get': async ({ slug }: { slug: string }) => timelines.get(slug),
    'timeline.patch': async (p: {
      slug: string;
      patch: unknown;
      author: Author;
      group: string | null;
      label?: string;
    }) =>
      timelines.patch(p.slug, p.patch, {
        author: p.author,
        group: p.group,
        ...(p.label ? { label: p.label } : {}),
      }),
    'timeline.undo': async ({ slug }: { slug: string }) => timelines.undo(slug),
    'timeline.redo': async ({ slug }: { slug: string }) => timelines.redo(slug),
    'timeline.history': async ({ slug }: { slug: string }) => timelines.history(slug),
    'timeline.rebuildFromTake': async ({ slug }: { slug: string }) => {
      const { timeline } = await timelines.get(slug);
      const take = timeline.takes.at(-1);
      if (!take) throw new RpcError('this project has no take yet', 'bad_request');
      const text = await readFileP(path.join(store.dir(slug), take.events), 'utf8');
      const events = text
        .split('\n')
        .filter(Boolean)
        .map((l) => RecorderEvent.parse(JSON.parse(l)));
      const next = withAutoOverlays(withTake(timeline, take, events), events);
      return timelines.patch(
        slug,
        [
          { op: 'replace', path: '/scenes', value: next.scenes },
          { op: 'replace', path: '/transitions', value: next.transitions },
          { op: 'replace', path: '/steps', value: next.steps },
          { op: 'replace', path: '/overlays', value: next.overlays },
        ],
        { author: 'auto', label: 'Rebuild from take' },
      );
    },
    'overlays.info': async () => ({ url: (await overlays()).url }),
    'overlays.list': async ({ slug }: { slug?: string }) => (await overlays()).list(slug),
    'overlays.writeSample': async ({ slug }: { slug: string }) => {
      const rel = `projects/${slug}/overlays/HelloOverlay.tsx`;
      const abs = path.join(store.dir(slug), 'overlays', 'HelloOverlay.tsx');
      await mkdirp(path.dirname(abs), { recursive: true });
      const exists = await access(abs).then(
        () => true,
        () => false,
      );
      if (!exists) await writeFileP(abs, HELLO_OVERLAY);
      await overlays();
      return { id: 'project:HelloOverlay', path: rel, absolutePath: abs };
    },
    'workspace.show': async ({ hash }: { hash: string }) => knowledge.show(hash),
    // Opens the workspace folder in Finder (Settings → What the agent learned).
    'workspace.reveal': async () => {
      if (process.platform !== 'darwin') return { ok: false };
      await new Promise<void>((resolve, reject) =>
        execFile('open', [opts.workspace], (err) => (err ? reject(err) : resolve())),
      );
      return { ok: true };
    },
    'workspace.openInEditor': async ({ path: rel }: { path: string }) => {
      const abs = path.resolve(opts.workspace, rel);
      if (!abs.startsWith(path.resolve(opts.workspace) + path.sep))
        throw new RpcError('path is outside the workspace', 'bad_request');
      const opened = await new Promise<boolean>((resolve) =>
        execFile('code', ['--reuse-window', abs], (err) => resolve(!err)),
      );
      return { opened };
    },
    'recorder.stop': async () => ({ stopping: runner.stop() || (await runner.closeInspector()) }),
    'capture.start': async ({ slug }: { slug: string }) => runner.startCapture(slug),
    'capture.get': async ({ slug }: { slug: string }) => runner.captureStatus(slug),
    'capture.remove': async ({ slug, ids }: { slug: string; ids: string[] }) =>
      runner.removeCaptured(slug, ids),
    'capture.finish': async ({ slug }: { slug: string }) => runner.finishCapture(slug),
    'capture.discard': async ({ slug }: { slug: string }) => runner.discardCapture(slug),
    ping: async ({ sentAt }: { sentAt: number }) => ({
      sentAt,
      engineVersion: ENGINE_VERSION,
      workspace: opts.workspace,
    }),
    'project.list': async () =>
      Promise.all(
        (await store.list()).map(async (p) =>
          projectCard(
            p,
            store.dir(p.slug),
            await timelines.get(p.slug).then(
              (t) => t.timeline,
              () => null,
            ),
            await pipeline.get(p.slug),
            runner.capturing(p.slug),
          ),
        ),
      ),
    'project.create': async (p: { title: string; product: string; brief?: Partial<Brief> }) => {
      await workspace.ensure();
      const project = await store.create(p);
      const head = await workspace.commit(`project: create ${project.slug}`, [`projects/${project.slug}`]);
      broadcast('project.changed', { slug: project.slug });
      broadcast('workspace.changed', { head });
      return project;
    },
    'project.open': async ({ slug }: { slug: string }) => store.open(slug),
    'project.delete': async ({ slug }: { slug: string }) => {
      const { project: deleting } = await store.open(slug);
      // Nothing may still be writing into the folder.
      if (runner.session?.slug === slug)
        throw new RpcError('A run of this project is streaming to Live. Stop it first.', 'bad_request');
      if (exporter.status(slug)?.state === 'running')
        throw new RpcError('This project is exporting. Cancel the export first.', 'bad_request');
      const pipe = await pipeline.get(slug);
      if (pipe.status === 'running')
        throw new RpcError("This project's pipeline is running. Stop it first.", 'bad_request');
      if (pipe.status === 'waiting') await pipeline.stop(slug);
      pipeline.forget(slug);
      await agents.remove(slug);
      await store.remove(slug);
      timelines.invalidate(slug);
      // A series part whose project is deleted goes back to being an outline entry.
      const link = deleting.series;
      const unlinked = link
        ? await seriesStore.get(link.slug).then(
            (s) =>
              seriesStore.save({
                ...s,
                parts: s.parts.map((p) => (p.project === slug ? { ...p, project: null } : p)),
              }),
            () => null,
          )
        : null;
      if (unlinked) await syncSeries(unlinked.slug);
      const head = await workspace.commit(`project: delete ${slug}`, [
        `projects/${slug}`,
        ...(unlinked ? [`series/${unlinked.slug}`] : []),
      ]);
      broadcast('project.changed', { slug });
      if (unlinked) broadcast('series.changed', { slug: unlinked.slug });
      broadcast('workspace.changed', { head });
      return { deleted: true, commit: head };
    },
    'series.list': async () => seriesStore.list(),
    'series.get': async ({ slug }: { slug: string }) => seriesStore.get(slug),
    'series.create': async (p: { topic: string; product: string; notes?: string }) => {
      await workspace.ensure();
      const settings = await store.readSettings();
      const series = await seriesStore.create({
        ...p,
        brief: { voice: settings.defaultVoice, autoMode: settings.autoMode },
      });
      const head = await workspace.commit(`series: create ${series.slug}`, [`series/${series.slug}`]);
      broadcast('series.changed', { slug: series.slug });
      broadcast('workspace.changed', { head });
      return series;
    },
    'series.edit': async ({ slug, edit }: { slug: string; edit: SeriesEdit }) => {
      const series = await seriesStore.edit(slug, edit);
      await syncSeries(slug);
      broadcast('series.changed', { slug });
      return series;
    },
    'series.plan': async ({ slug, feedback }: { slug: string; feedback?: string }) =>
      seriesPlanner.plan(slug, feedback),
    'series.starts': async ({ slug }: { slug: string }) => seriesStarts.status(slug),
    'series.keep': async ({ slug, part }: { slug: string; part: string }) => {
      await seriesStarts.keep(slug, part);
      broadcast('series.changed', { slug });
      return seriesStarts.status(slug);
    },
    'series.cancelPlan': async ({ slug }: { slug: string }) => seriesPlanner.cancel(slug),
    'series.addProject': async ({ slug, project }: { slug: string; project: string }) => {
      const { project: p } = await store.open(project);
      if (p.series) throw new RpcError('This tutorial is already in a series.', 'bad_request');
      const brief = await store.readBrief(project).catch(() => null);
      const { series, part } = await seriesStore.addProject(slug, {
        slug: project,
        title: p.title,
        goal: brief?.goal ?? '',
      });
      await store.setSeries(project, { slug, part });
      await syncSeries(slug);
      const head = await workspace.commit(`series: add ${project} to ${slug}`, [
        `series/${slug}`,
        `projects/${project}`,
      ]);
      broadcast('series.changed', { slug });
      broadcast('project.changed', { slug: project });
      broadcast('workspace.changed', { head });
      return series;
    },
    'series.approve': async ({ slug }: { slug: string }) => {
      if (seriesPlanner.isRunning(slug))
        throw new RpcError('The agent is still writing the outline.', 'bad_request');
      const series = await seriesStore.get(slug);
      if (!series.parts.length) throw new RpcError('Add at least one part first.', 'bad_request');
      await workspace.ensure();
      const parts = [];
      const created: string[] = [];
      for (const part of series.parts) {
        if (part.project) {
          parts.push(part);
          continue;
        }
        const project = await store.create({
          title: part.title,
          product: series.product,
          brief: { ...series.brief, goal: partGoal(part) },
          series: { slug, part: part.id },
        });
        created.push(project.slug);
        parts.push({ ...part, project: project.slug });
      }
      const approved = await seriesStore.save({ ...series, parts, outline: 'approved', planError: null });
      await syncSeries(slug);
      const head = await workspace.commit(`series: approve ${slug} (${created.length} parts)`, [
        `series/${slug}`,
        ...created.map((c) => `projects/${c}`),
      ]);
      broadcast('series.changed', { slug });
      for (const c of created) broadcast('project.changed', { slug: c });
      broadcast('workspace.changed', { head });
      return approved;
    },
    'series.delete': async ({ slug }: { slug: string }) => {
      if (seriesPlanner.isRunning(slug)) await seriesPlanner.cancel(slug);
      const series = await seriesStore.remove(slug);
      const parts = series.parts.flatMap((p) => (p.project ? [p.project] : []));
      for (const project of parts) {
        await store.setSeries(project, null).catch(() => undefined);
        await seriesContext.clear(project).catch(() => undefined);
      }
      const head = await workspace.commit(`series: delete ${slug}`, [
        `series/${slug}`,
        ...parts.map((p) => `projects/${p}`),
      ]);
      broadcast('series.changed', { slug });
      for (const project of parts) broadcast('project.changed', { slug: project });
      broadcast('workspace.changed', { head });
      return { deleted: true, commit: head };
    },
    'workspace.status': async () => workspace.status(),
    'workspace.init': async () => {
      const status = await workspace.init();
      broadcast('workspace.changed', { head: status.head });
      return status;
    },
    'workspace.tree': async () => workspace.tree(),
    'workspace.read': async ({ path: rel }: { path: string }) => ({
      path: rel,
      text: await workspace.read(rel),
    }),
    'workspace.log': async ({ limit }: { limit: number }) => workspace.log(limit),
    'scripts.list': async () => {
      const out = [];
      for (const p of await products.list()) {
        const lib = new ScriptLibrary(opts.workspace, await productSkill(opts.workspace, p.id));
        const portions = (await lib.list(store.root).catch(() => [])).map((x) => ({
          name: x.name,
          module: x.module,
          kind: x.kind,
          summary: x.summary,
          signature: x.signature,
          status: x.status,
          state: x.state,
          ...(x.note ? { note: x.note } : {}),
          usedBy: x.usedBy,
        }));
        if (portions.length) out.push({ product: p.id, name: p.name, portions });
      }
      return out;
    },
    'recorder.launchCheck': async ({ product }: { product: string }) => {
      const r = await runner.withLock('launch check', () =>
        launchCheck(product, (message) => broadcast('recorder.progress', { message, at: Date.now() })),
      );
      const { png, ...size } = r.screenshot;
      return { ...r, screenshot: { ...size, dataUrl: dataUrl(png) } };
    },
    'live.status': async () => ({ session: runner.session }),
    'settings.get': async () => ({
      ...(await store.readSettings()),
      workspace: opts.workspace,
      packaged: process.env.STUDIO_PACKAGED === '1',
    }),
    'settings.update': async (patch: Partial<StudioSettings>) => ({
      ...(await store.updateSettings(await checkClaudePaths(patch))),
      workspace: opts.workspace,
      packaged: process.env.STUDIO_PACKAGED === '1',
    }),
    'products.list': async ({ all }: { all?: boolean }) => products.list({ all }),
    'products.save': async ({
      products: list,
      removed,
    }: {
      products: ProductConfig[];
      removed?: string[];
    }) => {
      const r = await products.save(list, removed);
      await workspace.commit('settings: products.json', ['products.json']).catch(() => null);
      return r;
    },
    'setup.status': async () => setupStatus({ store, workspace, tts, products }),
    'pronunciations.get': async () => pronunciations.list(),
    'pronunciations.save': async ({ pronunciations: list }: { pronunciations: Pronunciation[] }) => {
      const r = await pronunciations.save(list);
      await workspace.commit('settings: pronunciations.json', ['pronunciations.json']).catch(() => null);
      return r;
    },
    'agent.signInStatus': async () => {
      const s = await store.readSettings();
      return claudeSignIn({ executable: s.claudeExecutable, configDir: s.claudeConfigDir });
    },
    'project.record': async ({ slug, mode }: { slug: string; mode: 'dry' | 'record' }) => {
      const r = await runner.runProject(slug, mode);
      if (r.take) {
        timelines.invalidate(slug);
        broadcast('project.changed', { slug });
      }
      return {
        passed: r.passed,
        slug,
        takePath: r.takePath,
        take: r.take,
        codec: r.codec,
        steps: stepTimings(r.events),
        failure: r.failure && {
          stepId: r.failure.stepId,
          title: r.failure.title,
          error: r.failure.error,
          dataUrl: r.failure.screenshot.length ? dataUrl(r.failure.screenshot) : '',
        },
        durationMs: r.durationMs,
      };
    },
    'recorder.recordSampleTake': async () => {
      const slug = 'recorder-samples';
      const title = 'Sample: Greeting Service overview';
      return runner.exclusive(title, 'record', async (cb) => {
        await workspace.ensure();
        await store.ensure(slug, 'Recorder samples', 'wso2-integrator');
        const takeId = await store.nextTakeId(slug);
        const takePath = `recordings/${takeId}`;
        const takeDir = path.join(store.dir(slug), takePath);
        const r = await runSample({ mode: 'record', takeDir, takeId, ...cb });
        if (!r.take)
          throw new RpcError(
            r.failure ? `step ${r.failure.stepId} failed: ${r.failure.error}` : 'no take was recorded',
          );
        const info = await probe(path.join(takeDir, 'video.mp4'));
        await workspace.commit(`take: ${slug}/${takeId}`, [`projects/${slug}`]);
        return { slug, takePath, take: r.take, codec: info.codec, frames: info.frames, events: r.events };
      });
    },
    'recorder.runSample': async ({ mode, broken }: { mode: 'dry' | 'record'; broken: boolean }) => {
      const title = 'Sample: Greeting Service overview';
      const eventsFile = path.join(os.tmpdir(), 'tutorial-studio', `sample-${mode}.jsonl`);
      return runner.exclusive(title, mode, async (cb) => {
        const r = await runSample({ mode, broken, eventsFile, ...cb });
        return {
          passed: r.passed,
          mode: r.mode,
          viewport: r.viewport,
          eventsFile,
          events: r.events,
          targetFrames: r.targetFrames.map(({ png, ...f }) => ({ ...f, dataUrl: dataUrl(png) })),
          failure: r.failure && {
            stepId: r.failure.stepId,
            title: r.failure.title,
            error: r.failure.error,
            dataUrl: r.failure.screenshot.length ? dataUrl(r.failure.screenshot) : '',
            ariaSnapshot: r.failure.ariaSnapshot,
            webviewAriaSnapshot: r.failure.webviewAriaSnapshot,
          },
          durationMs: r.durationMs,
        };
      });
    },
  };

  const sockets = new Set<WebSocket>();
  const wss = new WebSocketServer({ noServer: true });

  app.server.on('upgrade', (req, socket, head) => {
    const u = new URL(req.url ?? '/', 'http://localhost');
    if (u.pathname !== '/rpc' || !tokenOk(u.searchParams.get(TOKEN_QUERY))) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws));
  });

  wss.on('connection', (ws: WebSocket) => {
    sockets.add(ws);
    ws.on('close', () => sockets.delete(ws));
    ws.on('message', async (raw) => {
      let id = -1;
      try {
        const req = RpcRequest.parse(JSON.parse(String(raw)));
        id = req.id;
        const method = req.method as RpcMethod;
        const def = rpcMethods[method];
        if (!def) throw new RpcError(`unknown method "${req.method}"`, 'unknown_method');
        const params = def.params.safeParse(req.params ?? {});
        if (!params.success) throw new RpcError(formatIssues(params.error), 'bad_request');
        const result = await (handlers[method] as (p: unknown) => Promise<unknown>)(params.data);
        send(ws, { id, result });
      } catch (e) {
        const err =
          e instanceof RpcError ? e : new RpcError(e instanceof Error ? e.message : String(e), 'internal');
        send(ws, { id, error: { message: err.message, code: err.code } });
      }
    });
  });

  function send(ws: WebSocket, msg: RpcReply) {
    ws.send(JSON.stringify(msg));
  }

  /** Sends notes to the agent as one message and marks them sent with its run. */
  async function sendNotes(slug: string, ids?: string[]) {
    const { timeline } = await timelines.get(slug);
    const take = timeline.takes.at(-1);
    const events = take ? await readEvents(store.dir(slug), take.events) : [];
    const msg = await annotationMessage({
      timeline,
      projectDir: store.dir(slug),
      events,
      ...(ids ? { ids } : {}),
    });
    await workspace.ensure();
    await runs.begin(slug, {
      prompt: msg.ids
        .map((id) => timeline.annotations.find((a) => a.id === id)?.comment ?? '')
        .filter(Boolean)
        .join(' · '),
      annotationIds: msg.ids,
    });
    await agents.get(slug).send(msg.text, 'user', msg.images);
    const session = agents.get(slug);
    await timelines.patch(
      slug,
      msg.ids.flatMap((id) => {
        const i = timeline.annotations.findIndex((a) => a.id === id);
        return [
          { op: 'replace' as const, path: `/annotations/${i}/status`, value: 'sent' },
          { op: 'add' as const, path: `/annotations/${i}/runId`, value: session.runId },
        ];
      }),
      { author: 'user', label: 'Send annotations to the agent' },
    );
    return { sent: msg.ids.length, images: msg.images.length };
  }

  /** The notes a run worked on. */
  async function runNotes(slug: string, n: number): Promise<string[]> {
    return (await runs.list(slug)).find((r) => r.n === n)?.annotationIds ?? [];
  }

  function broadcast<E extends RpcEvent>(event: E, data: RpcEventData<E>) {
    const text = JSON.stringify({ event, data });
    for (const ws of sockets) ws.send(text);
  }

  await app.listen({ host: '127.0.0.1', port: opts.port ?? 0 });
  const addr = app.server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  listening = { port, token };
  // Runs that a dev reload interrupted continue in this engine.
  void pipeline.restore();

  return {
    port,
    token,
    url: `http://127.0.0.1:${port}`,
    app,
    broadcast,
    prepareForReload: () => pipeline.prepareForReload(),
    async close() {
      await agents.closeAll().catch(() => {});
      await runner.close();
      await exporter.close();
      await stills.close();
      await headless.close();
      if (overlayServer) await (await overlayServer).close().catch(() => {});
      for (const ws of sockets) ws.terminate();
      wss.close();
      await app.close();
    },
  };
}
