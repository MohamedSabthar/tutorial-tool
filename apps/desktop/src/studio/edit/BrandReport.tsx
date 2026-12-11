import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BRAND_RULES,
  brandTimelineHash,
  type BrandItem,
  type BrandProgress,
  type BrandReport as Report,
  type BrandRule,
  type Timeline,
} from '@studio/core';
import {
  Button,
  Glyph,
  IconButton,
  Segmented,
  Shell,
  ShellHeader,
  ShellPanel,
  StatusPill,
  StripeProgress,
  Switch,
} from '@studio/ui';
import { useEngine } from '../../engine';
import { mmss } from './model';

/** `m:ss.f`, `ss.f` or `m:ss` → seconds; null when it doesn't read as a time. */
export function parseClock(v: string): number | null {
  const m = /^\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*$/.exec(v);
  if (!m) return null;
  const t = Number(m[1] ?? 0) * 60 + Number(m[2]);
  return Number.isFinite(t) ? t : null;
}

const STATUS: Record<
  BrandItem['status'],
  { label: string; tone: 'neutral' | 'brand' | 'positive' | 'warning' }
> = {
  open: { label: 'To fix', tone: 'warning' },
  sent: { label: 'With the agent', tone: 'brand' },
  fixed: { label: 'Fixed', tone: 'positive' },
  ignored: { label: 'Ignored', tone: 'neutral' },
};

/**
 * The brand check in the editor: runs the check on the whole video or a range the user gives,
 * and lists what breaks the demo-video identity, grouped by rule. Each item seeks the preview to
 * where it shows; items can be ignored, or picked and sent to the agent to fix.
 */
export function BrandReport({
  slug,
  timeline,
  duration,
  now,
  range,
  onRange,
  onSeek,
  onSend,
  onClose,
}: {
  slug: string;
  timeline: Timeline;
  duration: number;
  /** The playhead. */
  now: () => number;
  /** The range to check (drawn on the timeline), or null for the whole video. */
  range: { from: number; to: number | null } | null;
  onRange: (r: { from: number; to: number | null } | null) => void;
  onSeek: (t: number) => void;
  /** Sends the picked items to the agent; left out until the agent can take them. */
  onSend?: (ids: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const { client, state, info } = useEngine();
  const [report, setReport] = useState<Report | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<BrandProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [showIgnored, setShowIgnored] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fromText, setFromText] = useState('');
  const [toText, setToText] = useState('');

  const load = useCallback(async () => {
    if (!client) return;
    const r = await client.call('brand.get', { slug }).catch(() => null);
    if (!r) return;
    setReport(r.report);
    setRunning(r.running);
  }, [client, slug]);

  useEffect(() => {
    if (!client || state !== 'open') return;
    void Promise.resolve().then(load);
    const offChanged = client.on('brand.changed', (e) => e.slug === slug && void load());
    const offProgress = client.on('brand.progress', (p) => {
      if (p.slug !== slug) return;
      setProgress(p);
      const end = p.state === 'done' || p.state === 'failed' || p.state === 'stopped';
      setRunning(!end);
      if (p.state === 'failed') setError(p.message);
    });
    return () => {
      offChanged();
      offProgress();
    };
  }, [client, state, slug, load]);

  // The range fields follow the band on the timeline.
  useEffect(() => {
    if (!range) return;
    void Promise.resolve().then(() => {
      setFromText(mmss(range.from, true));
      setToText(range.to === null ? '' : mmss(range.to, true));
    });
  }, [range]);

  const media = (rel: string) =>
    info
      ? `http://127.0.0.1:${info.port}/media/${slug}/${rel}?token=${encodeURIComponent(info.token)}&v=${report?.runAt ?? 0}`
      : '';
  const stale = useMemo(
    () => !!report && report.timelineHash !== brandTimelineHash(timeline),
    [report, timeline],
  );
  const span =
    range && range.to !== null
      ? { from: Math.min(range.from, range.to), to: Math.max(range.from, range.to) }
      : null;

  // The review by eye costs an agent run, so it's off unless the user turns it on.
  const [eyes, setEyes] = useState(false);

  const run = async () => {
    if (!client) return;
    setError(null);
    if (range && (!span || span.to - span.from < 0.1)) {
      setError('Set where the range ends: drag on the timeline, type the end, or use the playhead.');
      return;
    }
    try {
      await client.call('brand.check', { slug, range: span, visual: eyes });
      setRunning(true);
      setProgress({ slug, state: 'measuring', done: 0, total: 1, message: 'Starting' });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const typed = (which: 'from' | 'to', v: string) => {
    const t = parseClock(v);
    if (t === null || !range) return;
    const c = Math.max(0, Math.min(duration, t));
    onRange(which === 'from' ? { ...range, from: c } : { ...range, to: c });
  };

  const items = (report?.items ?? []).filter((i) => showIgnored || i.status !== 'ignored');
  const groups = useMemo(() => {
    const by = new Map<BrandRule, BrandItem[]>();
    for (const i of items) by.set(i.rule, [...(by.get(i.rule) ?? []), i]);
    return [...by.entries()].sort(
      (a, b) =>
        (BRAND_RULES[a[0]].severity === 'error' ? 0 : 1) - (BRAND_RULES[b[0]].severity === 'error' ? 0 : 1) ||
        a[1][0]!.from - b[1][0]!.from,
    );
  }, [items]);
  const open = (report?.items ?? []).filter((i) => i.status === 'open').length;
  const ignoredCount = (report?.items ?? []).filter((i) => i.status === 'ignored').length;
  const pickable = (i: BrandItem) => i.status === 'open';
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const ignore = async (ids: string[], on: boolean) => {
    if (!client) return;
    setBusy(true);
    try {
      setReport(await client.call('brand.ignore', { slug, ids, ignore: on }));
      setPicked((s) => new Set([...s].filter((x) => !ids.includes(x))));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (!onSend || !picked.size) return;
    setBusy(true);
    try {
      await onSend([...picked]);
      setPicked(new Set());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const pct = progress && progress.total ? progress.done / progress.total : 0;

  return (
    <Shell className="ed-side" aria-label="Brand check">
      <ShellHeader
        icon="check"
        title="Brand check"
        subtitle="Every frame against the Choreo Labs video identity"
        aside={
          <IconButton variant="quiet" label="Close the brand check" onClick={onClose}>
            <Glyph name="x" size={14} />
          </IconButton>
        }
      />
      <ShellPanel className="ed-sp">
        <div className="ed-sec">
          <Segmented<'all' | 'range'>
            label="What to check"
            options={[
              { value: 'all', label: 'Whole video' },
              { value: 'range', label: 'A range' },
            ]}
            value={range ? 'range' : 'all'}
            onChange={(v) =>
              onRange(v === 'all' ? null : { from: Math.min(now(), Math.max(0, duration - 1)), to: null })
            }
          />
          {range && (
            <div className="ed-brand-range">
              <label className="ed-brand-field">
                <span className="ed-s12 ed-muted">From</span>
                <input
                  className="ed-input ed-tab"
                  value={fromText}
                  onChange={(e) => setFromText(e.target.value)}
                  onBlur={(e) => typed('from', e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && typed('from', (e.target as HTMLInputElement).value)}
                  aria-label="Range start (m:ss.f)"
                  placeholder="0:00.0"
                />
              </label>
              <label className="ed-brand-field">
                <span className="ed-s12 ed-muted">To</span>
                <input
                  className="ed-input ed-tab"
                  value={toText}
                  onChange={(e) => setToText(e.target.value)}
                  onBlur={(e) => typed('to', e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && typed('to', (e.target as HTMLInputElement).value)}
                  aria-label="Range end (m:ss.f)"
                  placeholder="drag on the timeline"
                />
              </label>
              <div className="ed-brand-row">
                <Button size="sm" variant="quiet" onClick={() => onRange({ from: now(), to: range.to })}>
                  Start at the playhead
                </Button>
                <Button size="sm" variant="quiet" onClick={() => onRange({ ...range, to: now() })}>
                  End at the playhead
                </Button>
              </div>
              <p className="ed-s12 ed-muted">Or click or drag on the timeline to set where it ends.</p>
            </div>
          )}
          <Switch label="Also review by eye (agent)" checked={eyes} onChange={setEyes} />
          {eyes && (
            <p className="ed-s12 ed-muted">
              The agent looks at the key moments next to the identity guide and adds what it sees to the list.
              It uses one agent run and a few minutes; it changes nothing.
            </p>
          )}
          <div className="ed-brand-row">
            {running ? (
              <Button size="sm" variant="danger" onClick={() => void client?.call('brand.stop', { slug })}>
                Stop
              </Button>
            ) : (
              <Button size="sm" variant="primary" onClick={() => void run()} disabled={!client}>
                {report ? 'Check again' : 'Check'} {range ? 'the range' : 'the whole video'}
              </Button>
            )}
          </div>
          {running && progress && (
            <StripeProgress value={progress.state === 'measuring' ? pct : 1} label={progress.message} />
          )}
          {!running && progress && progress.state !== 'measuring' && (
            <p className="ed-s12 ed-muted" role="status">
              {progress.message}
            </p>
          )}
          {error && (
            <p className="ed-s12 ed-neg" role="alert">
              {error}
            </p>
          )}
        </div>

        {report && (
          <div className="ed-sec">
            {report.note && (
              <p className="ed-brand-stale ed-s12" role="status">
                <Glyph name="warn" size={13} /> {report.note}
              </p>
            )}
            {stale && (
              <p className="ed-brand-stale ed-s12" role="status">
                <Glyph name="warn" size={13} /> The video changed after this check. Check again to see it as
                it is now.
              </p>
            )}
            <div className="ed-sec-h">
              <span>
                {open ? `${open} to fix` : 'Nothing to fix'}
                {report.range ? ` · ${mmss(report.range.from)}–${mmss(report.range.to)} last checked` : ''}
              </span>
              <span className="ed-grow" />
              {ignoredCount > 0 && (
                <Button size="sm" variant="quiet" onClick={() => setShowIgnored(!showIgnored)}>
                  {showIgnored ? 'Hide ignored' : `Show ignored (${ignoredCount})`}
                </Button>
              )}
            </div>
            {onSend && (
              <div className="ed-brand-row">
                <Button size="sm" variant="brand" disabled={!picked.size || busy} onClick={() => void send()}>
                  <Glyph name="send" size={13} /> Send to the agent ({picked.size})
                </Button>
                {picked.size > 0 && (
                  <Button
                    size="sm"
                    variant="quiet"
                    disabled={busy}
                    onClick={() => void ignore([...picked], true)}
                  >
                    Ignore
                  </Button>
                )}
              </div>
            )}
            {groups.map(([rule, list]) => {
              const info = BRAND_RULES[rule];
              const ids = list.filter(pickable).map((i) => i.id);
              const all = ids.length > 0 && ids.every((id) => picked.has(id));
              return (
                <section key={rule} className="ed-brand-group" aria-label={info.title}>
                  <header className="ed-brand-gh">
                    <input
                      type="checkbox"
                      checked={all}
                      disabled={!ids.length}
                      onChange={() =>
                        setPicked((s) => {
                          const n = new Set(s);
                          for (const id of ids)
                            if (all) n.delete(id);
                            else n.add(id);
                          return n;
                        })
                      }
                      aria-label={`Pick every "${info.title}" item`}
                    />
                    <b className="ed-s13">{info.title}</b>
                    <StatusPill tone={info.severity === 'error' ? 'negative' : 'warning'}>
                      {list.length}
                    </StatusPill>
                  </header>
                  <p className="ed-s12 ed-muted">{info.guideline}</p>
                  <ol className="ed-brand-list">
                    {list.map((i) => (
                      <li key={i.id} className="ed-brand-item" data-status={i.status}>
                        <input
                          type="checkbox"
                          checked={picked.has(i.id)}
                          disabled={!pickable(i)}
                          onChange={() => toggle(i.id)}
                          aria-label={`Pick: ${i.message}`}
                        />
                        <button type="button" className="ed-brand-open" onClick={() => onSeek(i.from)}>
                          {i.image ? (
                            <img src={media(i.image)} alt="" className="ed-brand-thumb" loading="lazy" />
                          ) : (
                            <span className="ed-brand-thumb ed-brand-nothumb" aria-hidden="true">
                              <Glyph name="timeline" size={16} />
                            </span>
                          )}
                          <span className="ed-brand-text">
                            <span className="ed-tab ed-s12 ed-muted">
                              {mmss(i.from)}
                              {i.to - i.from >= 0.1 ? `–${mmss(i.to)}` : ''}
                              {i.source === 'visual' ? ' · By eye' : ''}
                            </span>
                            <span className="ed-s13">{i.message}</span>
                          </span>
                        </button>
                        <span className="ed-brand-side">
                          <StatusPill tone={STATUS[i.status].tone}>{STATUS[i.status].label}</StatusPill>
                          {(i.status === 'open' || i.status === 'ignored') && (
                            <Button
                              size="sm"
                              variant="quiet"
                              disabled={busy}
                              onClick={() => void ignore([i.id], i.status !== 'ignored')}
                            >
                              {i.status === 'ignored' ? 'Bring back' : 'Ignore'}
                            </Button>
                          )}
                        </span>
                        <details className="ed-brand-details">
                          <summary className="ed-s12 ed-muted">Details</summary>
                          <p className="ed-s12 ed-muted ed-tab">
                            Rule {i.rule}
                            {i.target ? ` · ${i.target.component} (${i.target.id})` : ''}
                            {i.box ? ` · box ${i.box.x}, ${i.box.y}, ${i.box.w} × ${i.box.h}` : ''}
                          </p>
                        </details>
                      </li>
                    ))}
                  </ol>
                </section>
              );
            })}
            {!items.length && <p className="ed-s13 ed-muted">Every frame checked follows the identity.</p>}
            <p className="ed-s12 ed-muted">
              {report.frames.toLocaleString()} frames, {(report.durationMs / 1000).toFixed(0)} s · checked{' '}
              {new Date(report.runAt).toLocaleString()}
            </p>
          </div>
        )}
        {!report && !running && (
          <p className="ed-s13 ed-muted">
            Measures every frame: text size and typeface, the palette, orange, the ground, margins and the
            caption zone, one pointer per target, and text that drifts or sits on half pixels.
          </p>
        )}
      </ShellPanel>
    </Shell>
  );
}
