import { z } from 'zod';
import {
  DIAGRAM,
  DiagramBox,
  DiagramLine,
  DiagramLines,
  ease,
  route,
  segment,
  videoTheme,
  type OverlayMeta,
  type OverlayProps,
} from '@studio/overlay-sdk';
import type { Rect } from '@studio/core';
import { AREA, Frame, Headline, spread, stack, useExplainer } from './kit';

/** When a box whose line starts at `lineAt` appears: as the line reaches it. */
const reached = (lineAt: number) => lineAt + DIAGRAM.draw * 0.9;

// ---------------------------------------------------------------------------
// Short explainer
// ---------------------------------------------------------------------------

/** Older flow scenes (title + nodes) open as a short explainer of their chain. */
const fromFlow = (v: unknown) => {
  const o = v as { title?: string; nodes?: { label?: string }[]; headline?: string };
  if (!o || typeof o !== 'object' || o.headline !== undefined || !Array.isArray(o.nodes)) return v;
  return {
    headline: o.title ?? '',
    parts: o.nodes
      .map((n) => n.label ?? '')
      .filter(Boolean)
      .slice(0, 4),
  };
};

export const ShortExplainerProps = z.preprocess(
  fromFlow,
  z.object({
    /** The shortest sentence that states the idea. */
    headline: z.string().default('A tool is something the agent can do'),
    /** The parts, linked left to right: two by default, up to four. Names only. */
    parts: z.array(z.string()).min(2).max(4).default(['Agent', 'Get holidays']),
    /** An arrowhead on the links, when direction means something (a call, data going one way). */
    arrow: z.boolean().default(true),
  }),
);
type ShortExplainerProps = z.infer<typeof ShortExplainerProps>;

export const shortExplainerMeta: OverlayMeta = {
  name: 'Short explainer',
  kind: 'scene',
  description:
    'A quick idea before a step: one sentence, then two parts and the link between them build with the voice (up to four parts in a chain). One idea per explainer. Beats: the first part, then each link with the part it reaches.',
  props: ShortExplainerProps,
  defaultDuration: 8,
};

export function ShortExplainer({ props }: OverlayProps<ShortExplainerProps>) {
  const parts = props.parts ?? [];
  const { t, step } = useExplainer(parts.length);
  const w = parts.length > 3 ? 300 : 380;
  const xs = spread(parts.length, w, AREA.left + 40, AREA.right - 40);
  const boxes: Rect[] = xs.map((x) => ({ x, y: 520, w, h: 140 }));
  return (
    <Frame>
      <Headline text={props.headline ?? ''} t={t} />
      <DiagramLines>
        {boxes.slice(1).map((b, i) => (
          <DiagramLine key={i} points={route(boxes[i]!, b)} t={t} at={step(i + 1)} arrow={props.arrow} />
        ))}
      </DiagramLines>
      {boxes.map((b, i) => (
        <DiagramBox key={i} rect={b} label={parts[i]} t={t} at={i === 0 ? step(0) : reached(step(i))} />
      ))}
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// How it fits together
// ---------------------------------------------------------------------------

/** Older architecture scenes (boxes + links) open with their busiest box as the hub. */
const fromArchitecture = (v: unknown) => {
  const o = v as { boxes?: { id: string; label: string }[]; links?: [string, string][]; agent?: string };
  if (!o || typeof o !== 'object' || o.agent !== undefined || !Array.isArray(o.boxes)) return v;
  const count = (id: string) => (o.links ?? []).filter((l) => l.includes(id)).length;
  const hub = [...o.boxes].sort((a, b) => count(b.id) - count(a.id))[0];
  return {
    question: '',
    agent: hub?.label ?? 'Agent',
    parts: o.boxes
      .filter((b) => b !== hub)
      .map((b) => b.label)
      .slice(0, 5),
  };
};

export const HowItFitsProps = z.preprocess(
  fromArchitecture,
  z.object({
    /** What starts it (a question, a request); empty to start from the agent. */
    question: z.string().default('How many leave days do I have?'),
    agent: z.string().default('HR agent'),
    /** Everything it can reach, one per beat, in the order the voice names them. */
    parts: z.array(z.string()).min(1).max(5).default(['Holidays API', 'Leave policy', 'Memory']),
  }),
);
type HowItFitsProps = z.infer<typeof HowItFitsProps>;

export const howItFitsMeta: OverlayMeta = {
  name: 'How it fits together',
  kind: 'scene',
  description:
    'The agent and everything it can reach: the question, then the agent, then each part arrives on its own line with a pulse travelling along it. Boxes carry names only; the full picture appears only at the end. Beats: the question, the agent, then each part.',
  props: HowItFitsProps,
  defaultDuration: 9,
};

export function HowItFits({ props }: OverlayProps<HowItFitsProps>) {
  const parts = props.parts ?? [];
  const hasQ = !!props.question;
  const n = (hasQ ? 2 : 1) + parts.length;
  const { t, step } = useExplainer(n);
  const cy = 540;
  const q: Rect = { x: AREA.left, y: cy - 70, w: 420, h: 140 };
  const agent: Rect = { x: hasQ ? 760 : 520, y: cy - 80, w: 400, h: 160 };
  const pw = 400;
  const ys = stack(parts.length, 112, cy, 36);
  const boxes: Rect[] = ys.map((y) => ({ x: AREA.right - pw, y, w: pw, h: 112 }));
  const trunk = agent.x + agent.w + (AREA.right - pw - agent.x - agent.w) / 2;
  const agentAt = hasQ ? step(1) : step(0);
  const partAt = (i: number) => step((hasQ ? 2 : 1) + i);
  return (
    <Frame>
      <DiagramLines>
        {hasQ && (
          <DiagramLine points={route(q, agent)} t={t} at={agentAt} arrow pulse={agentAt + DIAGRAM.draw} />
        )}
        {boxes.map((b, i) => (
          <DiagramLine
            key={i}
            points={route(agent, b, { turnX: trunk })}
            t={t}
            at={partAt(i)}
            arrow
            pulse={partAt(i) + DIAGRAM.draw}
          />
        ))}
      </DiagramLines>
      {hasQ && (
        <DiagramBox
          rect={q}
          label={props.question}
          t={t}
          at={step(0)}
          style={{ fontSize: 30, fontWeight: 400 }}
        />
      )}
      <DiagramBox rect={agent} label={props.agent} t={t} at={hasQ ? reached(agentAt) : agentAt} lit={1} />
      {boxes.map((b, i) => (
        <DiagramBox key={i} rect={b} label={parts[i]} t={t} at={reached(partAt(i))} />
      ))}
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// A part switches on
// ---------------------------------------------------------------------------

export const PartSwitchesOnProps = z.object({
  parts: z.array(z.string()).min(2).max(5).default(['Model', 'Tools', 'Memory']),
  /** Which part changes (0-based). */
  part: z.number().int().min(0).max(4).default(2),
  /** Its state before and after. */
  from: z.string().default('Off'),
  to: z.string().default('On'),
});
type PartSwitchesOnProps = z.infer<typeof PartSwitchesOnProps>;

export const partSwitchesOnMeta: OverlayMeta = {
  name: 'A part switches on',
  kind: 'scene',
  description:
    'One part changes state in place (6 frames) while everything else steps back to 40%. One change per beat, no glow, no extra orange. Beats: the parts appear, then the change.',
  props: PartSwitchesOnProps,
  defaultDuration: 7,
};

export function PartSwitchesOn({ props }: OverlayProps<PartSwitchesOnProps>) {
  const parts = props.parts ?? [];
  const { t, step, colors } = useExplainer(2);
  const target = Math.min(props.part ?? 0, parts.length - 1);
  const w = 360;
  const xs = spread(parts.length, w, AREA.left + 60, AREA.right - 60);
  const change = step(1);
  const dim = segment(t, change, 0.4, ease.move);
  const swapped = segment(t, change + 0.1, 0.2, ease.standard);
  return (
    <Frame>
      {xs.map((x, i) => {
        const on = i === target;
        return (
          <DiagramBox
            key={i}
            rect={{ x, y: 440, w, h: 200 }}
            t={t}
            at={step(0) + i * 0.03}
            dim={on ? 0 : dim}
            lit={on ? swapped : 0}
            style={{ flexDirection: 'column', gap: 14 }}
          >
            <span>{parts[i]}</span>
            {on && (
              <span
                style={{
                  fontSize: 26,
                  fontWeight: 600,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  padding: '6px 16px',
                  borderRadius: 999,
                  // On the lit (Cobalt) box the new state is a white chip with Cobalt text.
                  color: swapped > 0.5 ? colors.accent : colors.muted,
                  background: swapped > 0.5 ? videoTheme.onAccent : 'transparent',
                  border: `2px solid ${swapped > 0.5 ? videoTheme.onAccent : colors.line}`,
                }}
              >
                {swapped > 0.5 ? props.to : props.from}
              </span>
            )}
          </DiagramBox>
        );
      })}
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// The agent at work
// ---------------------------------------------------------------------------

export const AgentAtWorkProps = z.object({
  question: z.string().default('Which days are holidays in December?'),
  agent: z.string().default('HR agent'),
  /** The tools it calls, fanning out from the agent. */
  tools: z.array(z.string()).min(1).max(4).default(['Get holidays', 'Get leave balance']),
  /** The answer that travels back. */
  answer: z.string().default('Dec 25 and Dec 31'),
});
type AgentAtWorkProps = z.infer<typeof AgentAtWorkProps>;

export const agentAtWorkMeta: OverlayMeta = {
  name: 'The agent at work',
  kind: 'scene',
  description:
    'What happens after a question: the agent fans out to its tools on one shared trunk, each call ticks off while dashes run along the live lines, then the answer travels back. Boxes rise as their line reaches them. Beats: the question reaches the agent, the calls, the answer.',
  props: AgentAtWorkProps,
  defaultDuration: 9,
};

export function AgentAtWork({ props }: OverlayProps<AgentAtWorkProps>) {
  const tools = props.tools ?? [];
  const { t, step, colors } = useExplainer(3);
  const q: Rect = { x: AREA.left, y: 300, w: 440, h: 150 };
  const agent: Rect = { x: 760, y: 300, w: 360, h: 150 };
  const ys = stack(tools.length, 104, 520, 32);
  const boxes: Rect[] = ys.map((y) => ({ x: AREA.right - 400, y, w: 400, h: 104 }));
  const trunk = agent.x + agent.w + 120;
  const ans: Rect = { x: AREA.left, y: 600, w: 440, h: 130 };
  const s0 = step(0);
  const s1 = step(1);
  const s2 = step(2);
  const callsEnd = s1 + 0.6 + tools.length * 0.35;
  // The reply: a second line back from the agent, parallel to the question's (two-way), then down.
  const back: [number, number][] = [
    [agent.x, agent.y + agent.h / 2 + 22],
    [q.x + q.w + 60, agent.y + agent.h / 2 + 22],
    [q.x + q.w + 60, ans.y + ans.h / 2],
    [q.x + q.w, ans.y + ans.h / 2],
  ];
  return (
    <Frame>
      <DiagramLines>
        <DiagramLine points={route(q, agent, { offset: -22 })} t={t} at={s0 + 0.3} arrow />
        {boxes.map((b, i) => (
          <DiagramLine
            key={i}
            points={route(agent, b, { turnX: trunk })}
            t={t}
            at={s1 + i * 0.03}
            arrow
            live={[s1 + DIAGRAM.draw, callsEnd]}
          />
        ))}
        <DiagramLine points={back} t={t} at={s2} dur={0.6} arrow />
      </DiagramLines>
      <DiagramBox rect={q} label={props.question} t={t} at={s0} style={{ fontSize: 28, fontWeight: 400 }} />
      <DiagramBox rect={agent} label={props.agent} t={t} at={reached(s0 + 0.3)} lit={1} />
      {boxes.map((b, i) => {
        const tick = segment(t, s1 + 0.6 + i * 0.35, 0.25, ease.standard);
        return (
          <DiagramBox
            key={i}
            rect={b}
            t={t}
            at={reached(s1 + i * 0.03)}
            style={{ justifyContent: 'space-between', gap: 16 }}
          >
            <span>{tools[i]}</span>
            <span
              aria-hidden="true"
              style={{
                width: 40,
                height: 40,
                flex: 'none',
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                background: colors.accent,
                opacity: tick,
                transform: `scale(${0.6 + 0.4 * tick})`,
              }}
            >
              <svg
                width={24}
                height={24}
                viewBox="0 0 24 24"
                fill="none"
                stroke={colors.card}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </span>
          </DiagramBox>
        );
      })}
      <DiagramBox rect={ans} label={props.answer} t={t} at={s2 + 0.55} lit={1} style={{ fontSize: 30 }} />
    </Frame>
  );
}
