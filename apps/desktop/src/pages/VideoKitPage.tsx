import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  fitTitle,
  groundColors,
  layout,
  MotionText,
  TEXT_MOTION,
  TITLE_LINE_HEIGHT,
  VIDEO_FRAME,
  videoTheme,
  type Ground,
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

      <TitleTester ground={ground} t={t} />
    </Page>
  );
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
