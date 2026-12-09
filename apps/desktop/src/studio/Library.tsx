import { useCallback, useEffect, useState } from 'react';
import type { RpcResult } from '@studio/core';
import type { OverlayModule } from '@studio/overlay-sdk';
import { Button, Chip, Panel, Segmented, tokens } from '@studio/ui';
import { useEngine } from '../engine';

export const OVERLAY_DRAG_TYPE = 'application/x-studio-overlay';

/** The video's light ground: the built-ins' previews are drawn on it, in the identity's colours. */
const v = tokens.video.mist;
const card = { background: v.card, boxShadow: `0 2px 6px ${v.shadow}` };

/** Small icon-like previews for the built-ins; custom components get a generic tile. */
const glyphs: Record<string, React.CSSProperties> = {
  'core:Callout': { width: '62%', height: '44%', background: v.ink, borderRadius: 4 },
  'core:Zoom': { width: '44%', height: '50%', border: `2px solid ${v.accent}`, borderRadius: 4 },
  'core:Arrow': { width: '50%', height: 4, background: v.accent, borderRadius: 2 },
  'core:ClickRipple': {
    width: 22,
    height: 22,
    background: v.soft,
    border: `3px solid ${v.accent}`,
    borderRadius: '50%',
  },
  'core:TitleCard': { width: '60%', height: 10, background: v.ink, borderRadius: 2 },
  'core:Highlight': {
    width: 24,
    height: 24,
    borderRadius: 6,
    border: `2px solid ${v.accent}`,
    boxShadow: `0 0 0 40px ${v.shadow}`,
  },
  'core:Box': {
    width: '50%',
    height: '42%',
    border: `3px solid ${v.accent}`,
    background: v.soft,
    borderRadius: 6,
  },
  'core:Blur': { width: '56%', height: '34%', background: v.line, filter: 'blur(3px)', borderRadius: 4 },
  'core:Cursor': {
    width: 0,
    height: 0,
    borderLeft: '9px solid transparent',
    borderRight: '9px solid transparent',
    borderBottom: `16px solid ${v.ink}`,
    transform: 'rotate(-30deg)',
  },
  'core:Keystroke': { ...card, width: 26, height: 22, borderRadius: 5, borderBottom: `4px solid ${v.line}` },
  'core:Captions': { ...card, width: '70%', height: 10, borderRadius: 3, marginTop: 24 },
  'core:TextLabel': { ...card, width: '40%', height: 14, borderRadius: 4 },
  'core:StepPin': { width: 20, height: 20, background: v.accent, borderRadius: '50%' },
  'core:NameCard': {
    ...card,
    width: '46%',
    height: '30%',
    borderRadius: 4,
    marginLeft: '-30%',
    marginTop: '16%',
  },
  'core:ChatPanel': {
    width: '34%',
    height: '44%',
    marginLeft: '-40%',
    marginTop: '14%',
    borderRadius: 4,
    background:
      'linear-gradient(var(--ui-brand), var(--ui-brand)) 90% 20% / 60% 18% no-repeat, linear-gradient(var(--ui-f12), var(--ui-f12)) 15% 70% / 70% 14% no-repeat, var(--ui-surface)',
  },
  'core:ChatView': {
    width: '76%',
    height: '50%',
    background:
      'linear-gradient(var(--ui-f12), var(--ui-f12)) 0 50% / 46% 80% no-repeat, linear-gradient(var(--ui-brand), var(--ui-brand)) 100% 50% / 46% 100% no-repeat',
  },
  // The identity's explainer patterns: flat cards and thin cobalt lines, as in the video.
  'core:ShortExplainer': {
    width: '70%',
    height: '24%',
    background:
      'linear-gradient(var(--ui-surface), var(--ui-surface)) 0 0 / 34% 100% no-repeat, linear-gradient(var(--ui-brand), var(--ui-brand)) 50% 50% / 32% 2px no-repeat, linear-gradient(var(--ui-surface), var(--ui-surface)) 100% 0 / 34% 100% no-repeat',
  },
  'core:HowItFits': {
    width: '70%',
    height: '50%',
    background:
      'linear-gradient(var(--ui-brand), var(--ui-brand)) 30% 50% / 30% 2px no-repeat, linear-gradient(var(--ui-surface), var(--ui-surface)) 0 50% / 30% 30% no-repeat, linear-gradient(var(--ui-surface), var(--ui-surface)) 100% 0 / 30% 26% no-repeat, linear-gradient(var(--ui-surface), var(--ui-surface)) 100% 100% / 30% 26% no-repeat',
  },
  'core:PartSwitchesOn': {
    width: '70%',
    height: '26%',
    background:
      'linear-gradient(var(--ui-surface), var(--ui-surface)) 0 0 / 28% 100% no-repeat, linear-gradient(var(--ui-brand), var(--ui-brand)) 50% 0 / 28% 100% no-repeat, linear-gradient(var(--ui-surface), var(--ui-surface)) 100% 0 / 28% 100% no-repeat',
    opacity: 0.9,
  },
  'core:ChatMemory': {
    width: '56%',
    height: '56%',
    background:
      'linear-gradient(var(--ui-brand), var(--ui-brand)) 100% 10% / 60% 18% no-repeat, linear-gradient(var(--ui-f12), var(--ui-f12)) 0 85% / 70% 22% no-repeat, var(--ui-surface)',
    borderRadius: 5,
  },
  'core:ApiToTools': {
    width: '72%',
    height: '50%',
    background:
      'repeating-linear-gradient(180deg, var(--ui-surface) 0 22%, transparent 22% 34%) 0 0 / 28% 100% no-repeat, repeating-linear-gradient(180deg, var(--ui-surface) 0 22%, transparent 22% 34%) 50% 0 / 28% 100% no-repeat, repeating-linear-gradient(180deg, var(--ui-brand) 0 22%, transparent 22% 34%) 100% 0 / 28% 100% no-repeat',
  },
  'core:BeforeAfter': {
    width: '70%',
    height: '50%',
    background:
      'linear-gradient(var(--ui-surface), var(--ui-surface)) 50% 0 / 60% 30% no-repeat, linear-gradient(var(--ui-f12), var(--ui-f12)) 0 100% / 46% 50% no-repeat, linear-gradient(var(--ui-brand), var(--ui-brand)) 100% 100% / 46% 50% no-repeat',
  },
  'core:TableRows': {
    width: '70%',
    height: '52%',
    background:
      'linear-gradient(var(--ui-brand), var(--ui-brand)) 0 30% / 100% 20% no-repeat, repeating-linear-gradient(180deg, var(--ui-surface) 0 20%, transparent 20% 28%)',
  },
  'core:PickExplain': {
    width: '72%',
    height: '50%',
    background:
      'repeating-linear-gradient(180deg, var(--ui-surface) 0 24%, transparent 24% 34%) 0 0 / 34% 100% no-repeat, linear-gradient(var(--ui-fg), var(--ui-fg)) 100% 40% / 52% 10% no-repeat, linear-gradient(var(--ui-fg), var(--ui-fg)) 100% 60% / 40% 10% no-repeat',
  },
  'core:CodeCloseUp': {
    width: '66%',
    height: '50%',
    background:
      'linear-gradient(var(--ui-brand), var(--ui-brand)) 8% 50% / 70% 9% no-repeat, repeating-linear-gradient(180deg, var(--ui-f12) 0 9%, transparent 9% 20%) 8% 0 / 60% 100% no-repeat, var(--ui-surface)',
    borderRadius: 5,
  },
  'core:AgentAtWork': {
    width: '72%',
    height: '52%',
    background:
      'linear-gradient(var(--ui-surface), var(--ui-surface)) 0 20% / 28% 28% no-repeat, linear-gradient(var(--ui-brand), var(--ui-brand)) 50% 20% / 26% 28% no-repeat, linear-gradient(var(--ui-surface), var(--ui-surface)) 100% 0 / 26% 24% no-repeat, linear-gradient(var(--ui-surface), var(--ui-surface)) 100% 70% / 26% 24% no-repeat, linear-gradient(var(--ui-brand), var(--ui-brand)) 0 100% / 28% 22% no-repeat',
  },
};

/**
 * The overlay library: core, workspace and project components. Drag a tile onto the
 * timeline's Overlays lane (or click Add) to create an instance.
 */
export function Library({
  slug,
  registry,
  onAdd,
  onInsertScene,
}: {
  slug: string;
  registry: Record<string, OverlayModule>;
  onAdd: (id: string) => void;
  /** Explainers tab: insert the scene at the playhead. */
  onInsertScene?: (id: string) => void;
}) {
  const [tab, setTab] = useState<'Overlays' | 'Explainers'>('Overlays');
  const { client, info, state } = useEngine();
  const [index, setIndex] = useState<RpcResult<'library.index'>>([]);
  const [note, setNote] = useState<{ text: string; tone: 'ok' | 'error' | 'info' } | null>(null);
  const loadIndex = useCallback(async () => {
    if (client) setIndex(await client.call('library.index', {}).catch(() => []));
  }, [client]);
  useEffect(() => {
    if (!client || state !== 'open') return;
    void Promise.resolve().then(loadIndex);
    return client.on('workspace.changed', () => void loadIndex());
  }, [client, state, loadIndex]);
  const thumb = (id: string) => {
    const e = index.find((x) => x.id === id);
    return e?.thumbnail && info
      ? `http://127.0.0.1:${info.port}/library/thumb/${id.split(':')[1]}?token=${encodeURIComponent(info.token)}&kind=${e.kind}&v=${encodeURIComponent(e.promotedAt)}`
      : null;
  };
  const promote = async (id: string) => {
    if (!client) return;
    const name = registry[id]?.meta?.name ?? id;
    if (!window.confirm(`Move ${name} into the shared library so every tutorial can use it?`)) return;
    setNote({ text: `Checking and promoting ${name}…`, tone: 'info' });
    try {
      await client.call('library.promote', { slug, id });
      setNote({ text: `${name} is in the library`, tone: 'ok' });
    } catch (e) {
      setNote({ text: e instanceof Error ? e.message : String(e), tone: 'error' });
    }
  };
  const entries = Object.entries(registry).filter(
    ([, m]) => (m.meta?.kind ?? 'overlay') === (tab === 'Overlays' ? 'overlay' : 'scene'),
  );
  return (
    <Panel title="Library">
      <Segmented
        label="Library type"
        options={['Overlays', 'Explainers'] as const}
        value={tab}
        onChange={setTab}
        block
      />
      {entries.length === 0 && (
        <span style={{ color: 'var(--ui-gray-600)', fontSize: 12 }}>No explainer scenes yet.</span>
      )}
      {note && <Chip tone={note.tone}>{note.text}</Chip>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
        {entries.map(([id, m]) => (
          <div key={id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <button
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(OVERLAY_DRAG_TYPE, id);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => (tab === 'Explainers' && onInsertScene ? onInsertScene(id) : onAdd(id))}
              title={
                tab === 'Explainers'
                  ? `${m.meta?.description ?? id} (click to insert at the playhead)`
                  : `${m.meta?.description ?? id} (drag onto the timeline, or click to add at the playhead)`
              }
              style={{
                background: 'var(--ui-white)',
                border: '1px solid var(--ui-gray-300)',
                borderRadius: 10,
                overflow: 'hidden',
                padding: 0,
                cursor: 'grab',
                textAlign: 'left',
              }}
            >
              <span
                style={{
                  height: 50,
                  background: v.ground,
                  display: 'grid',
                  placeItems: 'center',
                  overflow: 'hidden',
                }}
              >
                {thumb(id) ? (
                  <img
                    src={thumb(id)!}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <span
                    style={
                      glyphs[id] ?? {
                        width: '50%',
                        height: '40%',
                        border: `2px dashed ${v.muted}`,
                        borderRadius: 6,
                      }
                    }
                  />
                )}
              </span>
              <span
                style={{
                  display: 'block',
                  padding: '6px 8px',
                  fontSize: 11,
                  color: 'var(--ui-navy)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {m.meta?.name ?? id}
                {!id.startsWith('core:') && (
                  <span style={{ color: 'var(--ui-gray-600)' }}> · {id.split(':')[0]}</span>
                )}
              </span>
            </button>
            {id.startsWith('project:') && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void promote(id)}
                title="Move into the shared library"
              >
                Promote
              </Button>
            )}
          </div>
        ))}
      </div>
    </Panel>
  );
}
