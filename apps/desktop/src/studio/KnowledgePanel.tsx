import { useEffect, useState } from 'react';
import type { RpcResult } from '@studio/core';
import { Chip, Panel, StatusPill, type Tone } from '@studio/ui';
import { useEngine } from '../engine';
import { DiffView } from './DiffView';

type Commit = RpcResult<'workspace.log'>[number];
type Library = RpcResult<'scripts.list'>[number];

const KNOWLEDGE = /^(skills|lessons)[(:]/;

/** What the agent has learned: skill fixes and retrospective lessons, newest first, with their diffs. */
export function KnowledgePanel() {
  const { client, state } = useEngine();
  const [commits, setCommits] = useState<Commit[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [diff, setDiff] = useState<string>('');
  const [libraries, setLibraries] = useState<Library[]>([]);

  useEffect(() => {
    if (!client || state !== 'open') return;
    const load = async () => {
      const log = await client.call('workspace.log', { limit: 100 }).catch(() => []);
      setCommits(log.filter((c) => KNOWLEDGE.test(c.subject)).slice(0, 15));
      setLibraries(await client.call('scripts.list', {}).catch(() => []));
    };
    void Promise.resolve().then(load);
    return client.on('workspace.changed', () => void load());
  }, [client, state]);

  async function toggle(hash: string) {
    if (open === hash) return setOpen(null);
    setOpen(hash);
    setDiff('');
    const r = await client?.call('workspace.show', { hash }).catch(() => null);
    setDiff(r?.diff ?? 'Could not load this commit.');
  }

  return (
    <Panel title="Knowledge" action={<Chip mono>{commits.length}</Chip>}>
      {commits.length === 0 && (
        <span style={{ color: 'var(--ui-gray-600)', fontSize: 12 }}>
          Skill fixes and lessons the agent commits appear here.
        </span>
      )}
      <ul
        style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}
      >
        {commits.map((c) => (
          <li key={c.hash} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <button
              type="button"
              aria-expanded={open === c.hash}
              onClick={() => void toggle(c.hash)}
              style={{
                textAlign: 'left',
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
              }}
            >
              <span style={{ fontSize: 12, color: 'var(--ui-navy)', lineHeight: 1.4 }}>{c.subject}</span>
              <span className="ui-mono" style={{ fontSize: 10, color: 'var(--ui-gray-600)' }}>
                {c.hash} · {new Date(c.date).toLocaleString()}
              </span>
            </button>
            {open === c.hash && (diff ? <DiffView diff={diff} maxHeight={260} /> : <span>Loading…</span>)}
          </li>
        ))}
      </ul>
      <ScriptLibraries libraries={libraries} />
    </Panel>
  );
}

/** How a portion's state reads at a glance. */
function stateTone(p: Library['portions'][number]): { tone: Tone; label: string } {
  if (p.status === 'retired') return { tone: 'neutral', label: 'Retired' };
  if (p.state === 'published') return { tone: 'positive', label: 'Published' };
  if (p.status === 'published') return { tone: 'warning', label: 'Changed' };
  if (p.state.startsWith('verified')) return { tone: 'brand', label: 'Verified' };
  return { tone: 'neutral', label: 'Draft' };
}

/**
 * Each product's script library: the reusable portions of recording scripts the agent keeps
 * (published once a passing run proved them), with what each does and where it is used.
 */
function ScriptLibraries({ libraries }: { libraries: Library[] }) {
  return (
    <section
      aria-labelledby="script-library-h"
      style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}
    >
      <h3 id="script-library-h" style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--ui-fg)' }}>
        Script library
      </h3>
      {libraries.length === 0 && (
        <span style={{ color: 'var(--ui-muted)', fontSize: 12 }}>
          Reusable script portions the agent saves for each product appear here.
        </span>
      )}
      {libraries.map((lib) => {
        const published = lib.portions.filter((p) => p.state === 'published').length;
        return (
          <div key={lib.product} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 12, color: 'var(--ui-muted)' }}>
              {lib.name} · {published} of {lib.portions.length} published
            </span>
            <ul
              style={{
                listStyle: 'none',
                margin: 0,
                padding: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              {lib.portions.map((p) => {
                const st = stateTone(p);
                return (
                  <li key={`${p.module}#${p.name}`}>
                    <details>
                      <summary
                        style={{
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          listStyle: 'none',
                        }}
                      >
                        <span className="ui-mono" style={{ fontSize: 12, color: 'var(--ui-fg)' }}>
                          {p.name}
                        </span>
                        <StatusPill size="sm" tone={st.tone} title={p.state}>
                          {st.label}
                        </StatusPill>
                        <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--ui-muted)' }}>
                          {p.usedBy.length ? `used by ${p.usedBy.length}` : 'unused'}
                        </span>
                      </summary>
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                          padding: '6px 0 2px',
                          fontSize: 12,
                        }}
                      >
                        <span style={{ color: 'var(--ui-fg)', lineHeight: 1.4 }}>{p.summary}</span>
                        {p.note && <span style={{ color: 'var(--ui-muted)' }}>Retired: {p.note}</span>}
                        <span style={{ color: 'var(--ui-muted)' }}>
                          {p.kind} · {p.state}
                        </span>
                        <span
                          className="ui-mono"
                          style={{ fontSize: 11, color: 'var(--ui-muted)', wordBreak: 'break-all' }}
                        >
                          scripts/{p.module}.ts · {p.signature}
                        </span>
                        {p.usedBy.length > 0 && (
                          <span style={{ color: 'var(--ui-muted)' }}>Used by {p.usedBy.join(', ')}</span>
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
