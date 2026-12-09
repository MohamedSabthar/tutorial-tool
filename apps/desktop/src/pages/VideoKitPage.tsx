import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { coreScenes, coreTransitions, DEFAULT_MORPH_TARGET, transitionLooks } from '@studio/scenes-core';
import { CameraProvider, RECORDING_CARD, restCamera, StageTimeProvider } from '@studio/stage';
import { coreOverlays } from '@studio/overlays-core';
import { afterLayout } from '../studio/StageHost';
import {
  ChatLayoutContext,
  chatLayoutAt,
  fitTitle,
  pipAt,
  pipPlan,
  pipSlots,
  productTransform,
  type ChatView,
  GroundContext,
  groundColors,
  OverlayContext,
  layout,
  MotionText,
  TEXT_MOTION,
  TITLE_LINE_HEIGHT,
  VIDEO_FRAME,
  videoTheme,
  type Ground,
  type OverlayModule,
  type TextMode,
} from '@studio/overlay-sdk';
import { Button, Field, Input, Panel, Segmented } from '@studio/ui';
import { Page } from '../shell';

/**
 * The demo-video identity, tile by tile, like marketing's kit (`docs/video-identity/`). Each
 * Phase 14 step adds the tiles for what it built. The page owns a looping clock; what's on the
 * stages is a pure function of that time, as in the video.
 */
export function VideoKitPage() {
  const [ground, setGround] = useState<Ground>('mist');
  const [playing, setPlaying] = useState(true);
  const t = useClock(playing);

  return (
    <Page
      title="Step 14 · Video kit"
      intro="The demo-video identity from marketing's guideline: the grounds, then each animation as the video draws it, at 1920 × 1080 scaled to fit. Compare each tile with the same tile in docs/video-identity/demo-video-kit.html."
    >
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Segmented<Ground>
          label="Ground"
          options={[
            { value: 'mist', label: 'Mist' },
            { value: 'blackout', label: 'Blackout' },
          ]}
          value={ground}
          onChange={setGround}
        />
        <Button variant="secondary" onClick={() => setPlaying((p) => !p)} aria-pressed={!playing}>
          {playing ? 'Pause' : 'Play'}
        </Button>
      </div>

      <Panel title="Grounds">
        <TileGrid>
          {(['mist', 'blackout'] as const).map((g) => (
            <Tile
              key={g}
              ground={g}
              name={g === 'mist' ? 'Mist (default)' : 'Blackout'}
              tokens={['plain', 'no pattern', 'one per video']}
            >
              <Swatches ground={g} />
            </Tile>
          ))}
        </TileGrid>
      </Panel>

      <Panel title="Text motion">
        <TileGrid>
          {TEXT_TILES.map((tile) => (
            <Tile key={tile.mode} ground={ground} name={tile.name} note={tile.note} tokens={tile.tokens}>
              <TitleBlock
                t={t % 4.4}
                mode={tile.mode}
                tag="AGENT BUILDER TRAINING"
                title="Adding tools via connectors"
                outAt={3.5}
              />
            </Tile>
          ))}
        </TileGrid>
      </Panel>

      <ScenePanel title="Openers and closers" tiles={CARD_TILES} ground={ground} t={t} />

      <ScenePanel title="Explainers" tiles={EXPLAINER_TILES} ground={ground} t={t} />

      <Transitions ground={ground} t={t} />

      <ChatViews ground={ground} t={t} />

      <TitleTester ground={ground} t={t} />
    </Page>
  );
}

/** The openers and closers, as the video plays them (step 14.5). */
const CARD_TILES: SceneTile[] = [
  { id: 'core:Intro', props: {}, tokens: ['4.2 s', 'logo only', 'once, at the start'] },
  {
    id: 'core:PartTitle',
    props: { series: 'Agent builder training', title: 'Adding memory to your agent', part: 4 },
    tokens: ['6.5 s', 'word by word 0.3 s', 'dot wave 0.5 s', 'settle ease'],
  },
  {
    id: 'core:SoFar',
    props: {
      done: ['Set up the project', 'Build the first agent', 'Add tools'],
      current: 'Adding memory',
      line: 'Remember past chats',
      part: 4,
    },
    tokens: ['8 s', 'rows 0.13 s apart', 'lights up 2.7 s'],
  },
  {
    id: 'core:SoFar',
    props: {
      done: ['Set up the project', 'Build the first agent', 'Add tools', 'Adding memory', 'Debugging'],
      current: 'Going live',
      line: 'Deploy and watch it',
      part: 6,
    },
    tokens: ['8 s', 'part 5 on: scroll 2.2 s', 'fades 100/55/25%'],
  },
  {
    id: 'core:SectionCard',
    props: { text: 'Where tools live' },
    tokens: ['4.5 s', 'centred', 'word by word'],
  },
  {
    id: 'core:EndCard',
    props: { title: 'Debugging your agent', part: 5, link: 'choreolabs.com/learn' },
    tokens: ['6 s', 'NEXT · PART', 'link pill 0.9 s', 'logo 1.2 s'],
  },
  { id: 'core:Outro', props: {}, tokens: ['4.4 s', 'last part only', 'nothing after it'] },
];

/** The chat views on the sample recording (step 14.8): a cue from 1.5 s to 6.5 s of an 8 s loop. */
const VIEW_TILES: { view: ChatView | null; name: string; tokens: string[] }[] = [
  { view: null, name: 'Picture in picture', tokens: ['default', 'MOVE 18 f', 'moves only when covered'] },
  { view: 'split', name: 'A · Expand to split', tokens: ['grow 0.9 s MOVE', '50 / 50', 'reply 1.75 cqw'] },
  {
    view: 'swap',
    name: 'B · Swap places',
    tokens: ['swap 0.9 s MOVE', 'reply 2.5 cqw', 'product stays live'],
  },
  { view: 'front', name: 'C · Bring to front', tokens: ['front 0.8 s', 'product 22%', 'reply 2.6 cqw'] },
  { view: 'side', name: 'D · Side by side', tokens: ['fixed split 60 / 40', 'reply 1.85 cqw'] },
  {
    view: 'copy',
    name: 'E · Copy from source',
    tokens: ['travel 1 s MOVE', 'product 70%', 'blurred on landing'],
  },
  { view: 'systems', name: 'F · Two systems', tokens: ['request 0.45 s', 'reply 1.9 cqw', 'no product UI'] },
];

function ChatViews({ ground, t }: { ground: Ground; t: number }) {
  const [at, setAt] = useState('');
  const c = groundColors(ground);
  const local = at === '' ? t % 8 : Number(at);
  const card = {
    x: RECORDING_CARD.x,
    y: RECORDING_CARD.y,
    w: RECORDING_CARD.width,
    h: RECORDING_CARD.height,
  };
  // PiP: a highlight lands under the chat at 4 s, so it glides to the next free corner first.
  const slot = pipSlots(card)[0]!;
  const target = { x: slot.x + 60, y: slot.y + 120, w: 260, h: 64 };
  const plan = pipPlan([{ rect: target, start: 4, end: 7 }], card);
  // E's field: on the product's right, where the value lands.
  const field = { x: card.x + card.w - 520, y: card.y + 300, w: 420, h: 60 };
  const Panel_ = coreOverlays['core:ChatPanel']!.default;
  const View = coreOverlays['core:ChatView']!.default;
  return (
    <Panel title="Chat views">
      <Field label="Hold at second" hint="0 to 8. Empty plays each view on a loop.">
        {(id) => (
          <Input
            id={id}
            type="number"
            min={0}
            max={8}
            step={0.1}
            value={at}
            style={{ maxWidth: 140 }}
            onChange={(e) => setAt(e.target.value)}
          />
        )}
      </Field>
      <TileGrid>
        {VIEW_TILES.map((tile) => {
          const cues = tile.view ? [{ view: tile.view, start: 1.5, end: 6.5 }] : [];
          const layout = chatLayoutAt(local, cues, pipAt(local, plan, card), card);
          const l = productTransform(layout.product, card);
          const camera = afterLayout(restCamera(VIDEO_FRAME), l);
          const time = { t: local, fps: 30, width: 1920, height: 1080, mode: 'preview' as const };
          return (
            <Tile key={tile.name} ground={ground} name={tile.name} tokens={tile.tokens}>
              <StageTimeProvider value={time}>
                <GroundContext.Provider value={ground}>
                  <ChatLayoutContext.Provider value={layout}>
                    <CameraProvider camera={camera} source={{ width: 16, height: 9 }}>
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          transformOrigin: '0 0',
                          transform: `translate(${l.dx}px, ${l.dy}px) scale(${l.s})`,
                          opacity: layout.productOpacity,
                        }}
                      >
                        <SampleRecording ground={ground} />
                        {!tile.view && local >= 4 && local <= 7 && (
                          <div
                            style={{
                              position: 'absolute',
                              left: target.x,
                              top: target.y,
                              width: target.w,
                              height: target.h,
                              border: `3px solid ${c.accent}`,
                              borderRadius: 12,
                            }}
                          />
                        )}
                      </div>
                      <OverlayContext.Provider value={{ id: 'kit-chat', start: 0, end: 8, anchor: null }}>
                        <Panel_
                          props={
                            coreOverlays['core:ChatPanel']!.meta.props!.parse({}) as Record<string, unknown>
                          }
                          duration={8}
                        />
                      </OverlayContext.Provider>
                      {tile.view && (
                        <OverlayContext.Provider
                          value={{
                            id: 'kit-view',
                            start: 1.5,
                            end: 6.5,
                            anchor: tile.view === 'copy' ? field : null,
                          }}
                        >
                          <View
                            props={
                              coreOverlays['core:ChatView']!.meta.props!.parse({ view: tile.view }) as Record<
                                string,
                                unknown
                              >
                            }
                            duration={5}
                          />
                        </OverlayContext.Provider>
                      )}
                    </CameraProvider>
                  </ChatLayoutContext.Provider>
                </GroundContext.Provider>
              </StageTimeProvider>
            </Tile>
          );
        })}
      </TileGrid>
    </Panel>
  );
}

/** Each transition from a sample explainer into a sample recording, as in the kit's tiles (step 14.6). */
function Transitions({ ground, t }: { ground: Ground; t: number }) {
  const [at, setAt] = useState('');
  const c = groundColors(ground);
  const stage = { width: VIDEO_FRAME.width, height: VIDEO_FRAME.height };
  return (
    <Panel title="Transitions">
      <Field label="Hold at progress" hint="0 to 1 through each transition. Empty plays them on a loop.">
        {(id) => (
          <Input
            id={id}
            type="number"
            min={0}
            max={1}
            step={0.05}
            value={at}
            style={{ maxWidth: 140 }}
            onChange={(e) => setAt(e.target.value)}
          />
        )}
      </Field>
      <TileGrid>
        {transitionLooks.map((look) => {
          const mod = coreTransitions[look.id]!;
          // 1 s of the explainer, the transition, then 1.4 s of the recording.
          const loop = (t % (look.duration + 2.4)) - 1;
          const u =
            at === '' ? Math.min(1, Math.max(0, loop / look.duration)) : Math.min(1, Math.max(0, Number(at)));
          const f = mod.frame(u, {
            from: 'explainer',
            to: 'recording',
            target: DEFAULT_MORPH_TARGET(stage),
            stage,
          });
          const explainer = (
            <div key="x" style={{ position: 'absolute', inset: 0, background: c.ground, ...f.from }}>
              <SampleExplainer ground={ground} />
            </div>
          );
          const recording = (
            <div key="r" style={{ position: 'absolute', inset: 0, ...f.to }}>
              <SampleRecording ground={ground} />
            </div>
          );
          return (
            <Tile
              key={look.id}
              ground={ground}
              name={look.name}
              note={look.hint}
              tokens={[`${look.duration} s`, ...(mod.meta.freezes ? ['holds the frame'] : [])]}
            >
              {f.top === 'to' ? [explainer, recording] : [recording, explainer]}
              {u > 0 && u < 1 && mod.Overlay && <mod.Overlay u={u} stage={stage} />}
            </Tile>
          );
        })}
      </TileGrid>
    </Panel>
  );
}

/** The kit's sample explainer: a headline and three boxes on the margin. */
function SampleExplainer({ ground }: { ground: Ground }) {
  const c = groundColors(ground);
  const box: CSSProperties = {
    width: 330,
    padding: layout.pad,
    borderRadius: 23,
    background: c.card,
    border: `2px solid ${c.line}`,
    fontSize: 38,
    fontWeight: 600,
  };
  return (
    <div style={{ position: 'absolute', left: layout.margin, top: 300, color: c.ink }}>
      <div style={{ fontSize: 104, fontWeight: 600, letterSpacing: videoTheme.tracking.title }}>
        One API, four tools
      </div>
      <div style={{ display: 'flex', gap: 96, marginTop: 96 }}>
        <div style={{ ...box, borderColor: c.accent }}>hrAgent</div>
        <div style={box}>HR API</div>
        <div style={box}>Tools</div>
      </div>
    </div>
  );
}

/** A stand-in recording on its card: a window bar, a sidebar and a canvas. */
function SampleRecording({ ground }: { ground: Ground }) {
  const c = groundColors(ground);
  const r = RECORDING_CARD;
  // The product UI is light on either ground.
  const ui = groundColors('mist');
  return (
    <div
      style={{
        position: 'absolute',
        left: r.x,
        top: r.y,
        width: r.width,
        height: r.height,
        borderRadius: 23,
        overflow: 'hidden',
        border: `2px solid ${c.line}`,
        boxShadow: `0 27px 77px ${c.shadow}`,
        background: ui.card,
        display: 'grid',
        gridTemplateRows: '64px 1fr',
        gridTemplateColumns: '360px 1fr',
        fontSize: 30,
        color: ui.ink,
      }}
    >
      <div
        style={{
          gridColumn: '1 / 3',
          background: ui.soft,
          borderBottom: `2px solid ${ui.line}`,
          padding: '14px 28px',
          fontWeight: 600,
        }}
      >
        Agent Builder
      </div>
      <div style={{ background: ui.ground, borderRight: `2px solid ${ui.line}`, padding: 28, lineHeight: 2 }}>
        Agents
        <br />
        Connections
        <br />
        Functions
      </div>
      <div style={{ position: 'relative' }}>
        <div
          style={{
            position: 'absolute',
            left: 420,
            top: 300,
            width: 400,
            padding: 28,
            borderRadius: 16,
            border: `2px solid ${ui.accent}`,
            fontWeight: 600,
          }}
        >
          AI Agent · hrAgent
        </div>
      </div>
    </div>
  );
}

/**
 * The ten explainer patterns with their default content (step 14.7). With no voice-over, each
 * scene's beats spread evenly over its length.
 */
const EXPLAINER_TILES: SceneTile[] = [
  { id: 'core:ShortExplainer', props: {}, tokens: ['8 s', 'headline line + blur', 'line 12 f'] },
  { id: 'core:HowItFits', props: {}, tokens: ['9 s', 'line 12 f', 'node 12 f', 'pulse'] },
  { id: 'core:PartSwitchesOn', props: {}, tokens: ['7 s', 'swap 6 f', 'dim others 40%'] },
  {
    id: 'core:ChatMemory',
    props: { tool: 'get_leave_balance' },
    tokens: ['9 s', 'type 2 f/char', 'stream by word'],
  },
  { id: 'core:ApiToTools', props: {}, tokens: ['11 s', 'rows 3 f apart', 'match 12 f per column'] },
  { id: 'core:BeforeAfter', props: {}, tokens: ['9 s', 'camera 0.8 s MOVE', 'swap by dimming'] },
  { id: 'core:TableRows', props: {}, tokens: ['8 s', 'row 4 f apart'] },
  { id: 'core:PickExplain', props: {}, tokens: ['11.5 s', 'answer: line + blur'] },
  { id: 'core:CodeCloseUp', props: {}, tokens: ['7 s', 'line 2 f apart', 'focus 12 f'] },
  { id: 'core:AgentAtWork', props: {}, tokens: ['9 s', 'box 0.55 s', '30 ms stagger', 'live dashes'] },
];

type SceneTile = { id: string; props: Record<string, unknown>; tokens: string[] };

function ScenePanel({
  title,
  tiles,
  ground,
  t,
}: {
  title: string;
  tiles: SceneTile[];
  ground: Ground;
  t: number;
}) {
  // Empty: every scene loops at its own length. A number holds every scene at that second.
  const [at, setAt] = useState('');
  const held = at === '' ? null : Number(at);
  return (
    <Panel title={title}>
      <Field label="Hold at second" hint="Empty plays each scene on a loop.">
        {(id) => (
          <Input
            id={id}
            type="number"
            min={0}
            step={0.1}
            value={at}
            style={{ maxWidth: 140 }}
            onChange={(e) => setAt(e.target.value)}
          />
        )}
      </Field>
      <TileGrid>
        {tiles.map((tile, i) => {
          const mod = coreScenes[tile.id];
          const Scene = mod?.default;
          const duration = mod?.meta.defaultDuration ?? 5;
          if (!Scene) return null;
          const local = held ?? t % (duration + 0.6);
          return (
            <Tile
              key={i}
              ground={ground}
              name={mod.meta.name}
              note={(mod.meta.description ?? '').split(/(?<=\.)\s/)[0]}
              tokens={tile.tokens}
            >
              <StageTimeProvider
                value={{ t: Math.min(local, duration), fps: 30, width: 1920, height: 1080, mode: 'preview' }}
              >
                <OverlayContext.Provider value={{ id: `kit-${i}`, start: 0, end: duration, anchor: null }}>
                  <GroundContext.Provider value={ground}>
                    <Scene props={parseProps(mod, tile.props)} duration={duration} />
                  </GroundContext.Provider>
                </OverlayContext.Provider>
              </StageTimeProvider>
            </Tile>
          );
        })}
      </TileGrid>
    </Panel>
  );
}

/** A scene's props with its schema's defaults filled in, as the stage host does. */
function parseProps(mod: OverlayModule, props: Record<string, unknown>): Record<string, unknown> {
  const parsed = mod.meta?.props?.safeParse(props);
  return parsed?.success ? (parsed.data as Record<string, unknown>) : props;
}

const TEXT_TILES: { mode: TextMode; name: string; note: string; tokens: string[] }[] = [
  {
    mode: 'line',
    name: 'A · Line push',
    note: 'Small text: tags and chips.',
    tokens: [`${TEXT_MOTION.line} s enter`, 'line 0.06 s'],
  },
  {
    mode: 'blur',
    name: 'B · Line push + blur',
    note: 'Headlines and answers in scenes.',
    tokens: [`${TEXT_MOTION.blur} s`, 'blur 0.22 em → 0'],
  },
  {
    mode: 'word',
    name: 'C · Word by word',
    note: 'Big moments: part title, section card, end card.',
    tokens: [`${TEXT_MOTION.word} s per word`, '0.05 s apart', 'blur 0.14 em'],
  },
  {
    mode: 'soft',
    name: 'D · Soft rise',
    note: 'End card or slow pauses. Never over the product.',
    tokens: [`${TEXT_MOTION.soft} s per word`, 'rise 0.32 em', 'blur 0.32 em'],
  },
];

/** A tag and a title on the 7% margin, re-centred on the middle line, sized by the ladder. */
function TitleBlock({
  t,
  mode,
  tag,
  title,
  outAt = Infinity,
}: {
  t: number;
  mode: TextMode;
  tag: string;
  title: string;
  outAt?: number;
}) {
  const fitted = fitTitle(title);
  return (
    <div
      style={{
        position: 'absolute',
        left: layout.margin,
        right: layout.margin,
        top: layout.safeY,
        bottom: layout.safeY,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        gap: layout.gap.line,
      }}
    >
      {tag && (
        <MotionText
          t={t}
          lines={[tag]}
          mode="line"
          at={0.15}
          outAt={outAt}
          style={{ fontSize: 38, fontWeight: 600, letterSpacing: '0.16em', color: 'var(--v-accent)' }}
        />
      )}
      <MotionText
        t={t}
        lines={fitted.lines}
        mode={mode}
        at={0.25}
        outAt={outAt + 0.04}
        style={{
          fontSize: fitted.size,
          fontWeight: 600,
          letterSpacing: videoTheme.tracking.title,
          lineHeight: TITLE_LINE_HEIGHT,
        }}
      />
    </div>
  );
}

function TitleTester({ ground, t }: { ground: Ground; t: number }) {
  const [tag, setTag] = useState('AGENT BUILDER TRAINING');
  const [title, setTitle] = useState('Adding tools via connectors');
  const fitted = fitTitle(title);
  // Replays the title each time the text changes.
  const [start, setStart] = useState(0);
  const guide: CSSProperties = { position: 'absolute', background: 'var(--v-accent)', opacity: 0.35 };
  return (
    <Panel title="Test a title">
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(220px, 320px) 1fr',
          gap: 20,
          alignItems: 'start',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Field label="Tag">
            {(id) => (
              <Input
                id={id}
                value={tag}
                onChange={(e) => {
                  setTag(e.target.value);
                  setStart(t);
                }}
              />
            )}
          </Field>
          <Field label="Title">
            {(id) => (
              <Input
                id={id}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setStart(t);
                }}
              />
            )}
          </Field>
          <p style={{ margin: 0, color: 'var(--ui-muted)', lineHeight: 1.5 }} aria-live="polite">
            Title <b>{fitted.size} px</b> · {fitted.lines.length} line{fitted.lines.length === 1 ? '' : 's'} ·
            gap 50 px · block re-centred
            {!fitted.fits && (
              <span style={{ color: 'var(--ui-negative)' }}> · too long: shorten the title</span>
            )}
          </p>
        </div>
        <Stage ground={ground} label={`Title "${title}" at ${fitted.size} px`}>
          <TitleBlock t={Math.max(0, t - start)} mode="word" tag={tag} title={title} />
          <i style={{ ...guide, left: layout.margin, top: 0, bottom: 0, width: 2 }} />
          <i style={{ ...guide, right: layout.margin, top: 0, bottom: 0, width: 2 }} />
          <i
            style={{
              ...guide,
              left: layout.margin + layout.measure,
              top: 0,
              bottom: 0,
              width: 2,
              opacity: 0.15,
            }}
          />
          <i style={{ ...guide, left: 0, right: 0, top: VIDEO_FRAME.height / 2, height: 2 }} />
        </Stage>
      </div>
    </Panel>
  );
}

function Swatches({ ground }: { ground: Ground }) {
  const c = groundColors(ground);
  const items: [string, string][] = [
    ['Ground', c.ground],
    ['Card', c.card],
    ['Ink', c.ink],
    ['Muted', c.muted],
    ['Line', c.line],
    ['Cobalt', c.accent],
    ['Soft', c.soft],
  ];
  return (
    <div
      style={{
        position: 'absolute',
        inset: `${layout.safeY * 2}px ${layout.margin}px`,
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: layout.gap.box,
      }}
    >
      {items.map(([name, value]) => (
        <div
          key={name}
          style={{
            background: value,
            border: `2px solid ${c.line}`,
            borderRadius: 23,
            padding: layout.pad,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            color: isDark(value) ? videoTheme.onAccent : groundColors('mist').ink,
          }}
        >
          <b style={{ fontSize: 34, fontWeight: 600 }}>{name}</b>
          <small style={{ fontSize: 26, fontFamily: videoTheme.font.mono }}>{value}</small>
        </div>
      ))}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16, padding: layout.pad, color: c.ink }}>
        <span
          style={{
            width: 20,
            height: 20,
            borderRadius: '50%',
            background: videoTheme.signal,
            flex: 'none',
            marginBottom: 10,
          }}
        />
        <span style={{ fontSize: 26 }}>Signal: one small dot</span>
      </div>
    </div>
  );
}

/** Whether a #RRGGBB colour is dark enough to need light text on it. */
function isDark(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 140;
}

function TileGrid({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        display: 'grid',
        gap: 18,
        gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 400px), 1fr))',
      }}
    >
      {children}
    </div>
  );
}

function Tile({
  ground,
  name,
  note,
  tokens,
  children,
}: {
  ground: Ground;
  name: string;
  note?: string;
  tokens: string[];
  children: ReactNode;
}) {
  return (
    <figure style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
      <Stage ground={ground} label={`${name} animation`}>
        {children}
      </Stage>
      <figcaption style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <b>{name}</b>
        {note && <span style={{ color: 'var(--ui-muted)' }}>{note}</span>}
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {tokens.map((tok) => (
            <span
              key={tok}
              style={{
                font: '500 11px var(--ui-mono)',
                padding: '3px 7px',
                borderRadius: 5,
                background: 'var(--ui-f06)',
                color: 'var(--ui-muted)',
              }}
            >
              {tok}
            </span>
          ))}
        </span>
      </figcaption>
    </figure>
  );
}

/** A 1920 × 1080 video frame on its ground, scaled to the width it is given. */
function Stage({ ground, label, children }: { ground: Ground; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setScale(e.contentRect.width / VIDEO_FRAME.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const c = groundColors(ground);
  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      data-theme="light"
      style={{
        position: 'relative',
        aspectRatio: '16 / 9',
        borderRadius: 9,
        overflow: 'hidden',
        background: c.ground,
      }}
    >
      <div
        style={
          {
            position: 'absolute',
            left: 0,
            top: 0,
            width: VIDEO_FRAME.width,
            height: VIDEO_FRAME.height,
            transform: `scale(${scale})`,
            transformOrigin: '0 0',
            color: c.ink,
            fontFamily: videoTheme.font.sans,
            '--v-accent': c.accent,
          } as CSSProperties
        }
      >
        {children}
      </div>
    </div>
  );
}

/** Seconds since the page opened, while playing. */
function useClock(playing: boolean): number {
  const [t, setT] = useState(0);
  const base = useRef<{ wall: number; t: number } | null>(null);
  const tRef = useRef(0);
  useEffect(() => {
    if (!playing) {
      base.current = null;
      return;
    }
    let raf = 0;
    const tick = (now: number) => {
      base.current ??= { wall: now, t: tRef.current };
      tRef.current = base.current.t + (now - base.current.wall) / 1000;
      setT(tRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  return t;
}
