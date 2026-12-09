import { useState } from 'react';
import {
  Button,
  Chip,
  GateBanner,
  LinkButton,
  Panel,
  Stepper,
  Switch,
  TextArea,
  type ChipTone,
} from '@studio/ui';
import { PIPELINE_STAGES, type PipelineStatus } from '@studio/core';
import { useEngine } from '../engine';
import { pipelineSteps, usePipeline } from '../pipeline';
import { DiffView } from './DiffView';
import { cueGateSummary, GateChoices, LateCueList } from './GateChoices';

const STATUS: Record<PipelineStatus, { label: string; tone: ChipTone }> = {
  idle: { label: 'Not started', tone: 'neutral' },
  running: { label: 'Running', tone: 'active' },
  waiting: { label: 'Needs you', tone: 'info' },
  done: { label: 'Done', tone: 'ok' },
  failed: { label: 'Failed', tone: 'error' },
  stopped: { label: 'Stopped', tone: 'neutral' },
};

/**
 * Runs the production pipeline from the brief (the project's CLAUDE.md): the stage stepper,
 * the storyboard gate with the planned steps, and help requests from the agent.
 */
export function PipelinePanel({ slug }: { slug: string }) {
  const p = usePipeline(slug);
  const { info } = useEngine();
  const [feedback, setFeedback] = useState('');
  const [storyboardGate, setStoryboardGate] = useState(true);
  const [narrationGate, setNarrationGate] = useState(true);
  const s = p.state;
  const status = s?.status ?? 'idle';
  const active = status === 'running' || status === 'waiting';
  // A run that stopped mid-way (stopped, failed, or cut off by an engine restart) can continue.
  const resumable = (status === 'stopped' || status === 'failed') && !!s?.stage;
  const resumeStage = s?.stage === 'repair' ? 'dry_run' : s?.stage;
  const resumeLabel = (
    PIPELINE_STAGES.find((x) => x.stage === resumeStage)?.label ?? 'where it stopped'
  ).toLowerCase();

  return (
    <Panel title="Pipeline" action={<Chip tone={STATUS[status].tone}>{STATUS[status].label}</Chip>}>
      <Stepper steps={pipelineSteps(s)} collapsible />

      {s?.gate && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <GateBanner title={s.gate.title} text={cueGateSummary(s.gate) ?? s.gate.text} />
          {s.gate.cues && <LateCueList cues={s.gate.cues} />}
          {s.gate.image && info && (
            <img
              src={`http://127.0.0.1:${info.port}/media/${slug}/${s.gate.image}?token=${encodeURIComponent(info.token)}&v=${s.history.at(-1)?.endedAt ?? 0}`}
              alt="The screen when the run failed"
              style={{
                maxWidth: '100%',
                border: '1px solid var(--ui-gray-300)',
                borderRadius: 'var(--ui-radius-md)',
              }}
            />
          )}
          {(s.gate.kind === 'storyboard' || s.gate.kind === 'narration') && s.plan && (
            <ol
              aria-label="Planned steps"
              style={{ margin: 0, paddingLeft: 18, fontSize: 12, lineHeight: 1.45 }}
            >
              {s.plan.steps.map((st) => (
                <li key={st.id} style={{ marginBottom: 6 }}>
                  <strong style={{ color: 'var(--ui-navy)' }}>{st.title}</strong>
                  {st.action && <div style={{ color: 'var(--ui-gray-600)' }}>{st.action}</div>}
                  {st.narration && <div style={{ fontStyle: 'italic' }}>“{st.narration}”</div>}
                </li>
              ))}
              {s.plan.explainers.map((e, i) => (
                <li key={`x${i}`} style={{ listStyle: 'none', color: 'var(--ui-steel)' }}>
                  Explainer after {e.after}: {e.idea}
                </li>
              ))}
            </ol>
          )}
          {s.gate.kind === 'narration' && (
            <LinkButton size="sm" href={`#/making/${slug}`}>
              Edit the lines on the storyboard
            </LinkButton>
          )}
          {s.gate.kind === 'knowledge' && s.gate.diff && <DiffView diff={s.gate.diff} />}
          <TextArea
            aria-label="Feedback for the agent"
            rows={2}
            value={feedback}
            placeholder="What should the agent change?"
            onChange={(e) => setFeedback(e.target.value)}
          />
          <GateChoices
            gate={s.gate}
            ready={p.ready}
            onChoose={(choice, remember) => void p.approve({ choice, remember })}
          />
          <div style={{ display: 'flex', gap: 6 }}>
            {!s.gate.choices?.length && (
              <Button size="sm" variant="primary" disabled={!p.ready} onClick={() => void p.approve()}>
                {s.gate.kind === 'storyboard' || s.gate.kind === 'narration'
                  ? 'Approve'
                  : s.gate.kind === 'knowledge'
                    ? 'Commit'
                    : 'Try again'}
              </Button>
            )}
            <Button
              size="sm"
              variant="steel"
              disabled={!p.ready || !feedback.trim()}
              onClick={() => {
                void p.revise(feedback.trim());
                setFeedback('');
              }}
            >
              {s.gate.kind === 'help'
                ? 'Send suggestion'
                : s.gate.kind === 'cues'
                  ? 'Record again with notes'
                  : 'Revise with agent'}
            </Button>
            {s.gate.kind === 'knowledge' && (
              <Button size="sm" variant="ghost" disabled={!p.ready} onClick={() => void p.revise('discard')}>
                Discard
              </Button>
            )}
          </div>
        </div>
      )}

      {s?.error && <Chip tone="error">{s.error}</Chip>}
      {p.error && <Chip tone="error">{p.error}</Chip>}

      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {active ? (
          <Button size="sm" variant="danger" onClick={() => void p.stop()}>
            Stop pipeline
          </Button>
        ) : (
          <>
            {resumable && (
              <Button
                size="sm"
                variant="primary"
                disabled={!p.ready}
                onClick={() => void p.resume()}
                title="Continue this run from the stage it stopped in, keeping its plan and progress"
              >
                Resume from {resumeLabel}
              </Button>
            )}
            <Button
              size="sm"
              variant={resumable ? 'ghost' : 'primary'}
              disabled={!p.ready}
              onClick={() => void p.start({ storyboard: storyboardGate, narration: narrationGate })}
              title="Plan, script, dry-run and record this tutorial from its brief (CLAUDE.md)"
            >
              {status === 'idle' ? 'Start from brief' : resumable ? 'Start over' : 'Run again'}
            </Button>
            {s?.plan && (
              <Button
                size="sm"
                variant="ghost"
                disabled={!p.ready}
                onClick={() => void p.redoPost()}
                title="Keep the recording and the plan; make the explainers again with the current rules (you approve each storyboard), play sped-up parts as recorded, then voice-over, sync and QA"
              >
                Redo post-production
              </Button>
            )}
            <Switch label="Storyboard review" checked={storyboardGate} onChange={setStoryboardGate} />
            <Switch label="Narration review" checked={narrationGate} onChange={setNarrationGate} />
          </>
        )}
      </div>
    </Panel>
  );
}
