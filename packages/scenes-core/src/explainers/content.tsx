import { z } from 'zod';
import {
  cameraAt,
  DiagramLine,
  DiagramLines,
  ease,
  layout,
  MotionText,
  segment,
  videoTheme,
  type OverlayMeta,
  type OverlayProps,
} from '@studio/overlay-sdk';
import { AREA, Frame, spread, streamed, typed, useExplainer } from './kit';

const card = (bg: string, line: string) =>
  ({ background: bg, border: `2px solid ${line}`, borderRadius: 19, boxSizing: 'border-box' }) as const;

/** In over 0.55 s (rise 10 px), from `at`. */
const arrive = (t: number, at: number) => segment(t, at, 0.55, ease.enter);

// ---------------------------------------------------------------------------
// Chat with memory
// ---------------------------------------------------------------------------

export const ChatMemoryProps = z.object({
  question: z.string().default('How many leave days do I have left?'),
  /** What the agent remembers, as short chips. */
  memory: z.array(z.string()).max(3).default(['Name: Priya', 'Team: Finance']),
  answer: z.string().default('You have 12 leave days left this year, Priya.'),
  /** The tool it used, shown as a chip; only when the voice names it. */
  tool: z.string().default(''),
});
type ChatMemoryProps = z.infer<typeof ChatMemoryProps>;

export const chatMemoryMeta: OverlayMeta = {
  name: 'Chat with memory',
  kind: 'scene',
  description:
    'What the person asked (typed, 2 frames a character), what the agent remembers, then the answer streams in word by word. A tool chip shows only when the voice mentions the tool. Beats: the question, the memory, the answer.',
  props: ChatMemoryProps,
  defaultDuration: 9,
};

export function ChatMemory({ props }: OverlayProps<ChatMemoryProps>) {
  const { t, duration, step, colors } = useExplainer(3);
  const panel = { x: 360, y: 150, w: 1200, h: 740 };
  const k = arrive(t, 0);
  const memory = props.memory ?? [];
  const q = typed(props.question ?? '', t, step(0));
  const reply = streamed(props.answer ?? '', t, step(2) + (props.tool ? 0.3 : 0), duration - 0.4);
  const chip = (text: string, at: number, accent = false) => {
    const c = arrive(t, at);
    return c > 0 ? (
      <span
        key={text}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          padding: '10px 20px',
          borderRadius: 999,
          fontSize: 26,
          fontWeight: 600,
          background: accent ? colors.accent : colors.soft,
          color: accent ? colors.card : colors.ink,
          opacity: c,
          transform: `translateY(${(1 - c) * 10}px)`,
        }}
      >
        {text}
      </span>
    ) : null;
  };
  return (
    <Frame>
      <div
        style={{
          position: 'absolute',
          left: panel.x,
          top: panel.y,
          width: panel.w,
          height: panel.h,
          ...card(colors.card, colors.line),
          padding: 48,
          display: 'flex',
          flexDirection: 'column',
          gap: 32,
          opacity: k,
          transform: `translateY(${(1 - k) * 10}px)`,
        }}
      >
        {q && (
          <div
            style={{
              alignSelf: 'flex-end',
              maxWidth: 800,
              padding: '22px 30px',
              borderRadius: '26px 26px 8px 26px',
              background: colors.accent,
              color: colors.card,
              fontSize: 34,
              lineHeight: 1.35,
            }}
          >
            {q}
          </div>
        )}
        {memory.length > 0 && t >= step(1) && (
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 26, color: colors.muted, opacity: arrive(t, step(1)) }}>Remembers</span>
            {memory.map((m, i) => chip(m, step(1) + 0.1 + i * 0.1))}
          </div>
        )}
        {props.tool && t >= step(2) && (
          <div style={{ display: 'flex' }}>{chip(props.tool, step(2), true)}</div>
        )}
        {reply && (
          <div
            style={{
              alignSelf: 'flex-start',
              maxWidth: 900,
              padding: '22px 30px',
              borderRadius: '26px 26px 26px 8px',
              background: colors.soft,
              fontSize: 34,
              lineHeight: 1.35,
            }}
          >
            {reply}
          </div>
        )}
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// API to tools
// ---------------------------------------------------------------------------

export const ApiToToolsProps = z.object({
  /** The three columns' headings. */
  headings: z.tuple([z.string(), z.string(), z.string()]).default(['API spec', 'Connector', 'Tools']),
  rows: z
    .array(z.object({ api: z.string(), action: z.string(), tool: z.string() }))
    .min(1)
    .max(5)
    .default([
      { api: 'GET /holidays', action: 'List holidays', tool: 'get_holidays' },
      { api: 'GET /leave/{id}', action: 'Get leave balance', tool: 'get_leave' },
      { api: 'POST /leave', action: 'Apply for leave', tool: 'apply_leave' },
    ]),
  /** The row the question matches (0-based); it lights up across all three last. */
  match: z.number().int().min(0).max(4).default(0),
});
type ApiToToolsProps = z.infer<typeof ApiToToolsProps>;

export const apiToToolsMeta: OverlayMeta = {
  name: 'API to tools',
  kind: 'scene',
  description:
    'An API spec becomes a connector and each action becomes a tool: one column at a time, rows 3 frames apart, then the row a question matches lights up across all three (12 frames a column). Beats: each column, then the match.',
  props: ApiToToolsProps,
  defaultDuration: 11,
};

export function ApiToTools({ props }: OverlayProps<ApiToToolsProps>) {
  const { t, step, colors } = useExplainer(4);
  const rows = props.rows ?? [];
  const headings = props.headings ?? ['', '', ''];
  const colW = 480;
  const xs = spread(3, colW);
  const rowH = 84;
  const top = 340;
  const ys = rows.map((_, i) => top + i * (rowH + 24));
  const match = Math.min(props.match ?? 0, rows.length - 1);
  const cell = (r: (typeof rows)[number], c: number) => (c === 0 ? r.api : c === 1 ? r.action : r.tool);
  return (
    <Frame>
      <DiagramLines>
        {[0, 1].flatMap((c) =>
          rows.map((_, i) => (
            <DiagramLine
              key={`${c}-${i}`}
              points={[
                [xs[c]! + colW, ys[i]! + rowH / 2],
                [xs[c + 1]!, ys[i]! + rowH / 2],
              ]}
              t={t}
              at={step(c + 1) + i * 0.1}
              arrow
              color={colors.line}
            />
          )),
        )}
      </DiagramLines>
      {xs.map((x, c) => {
        const at = step(c);
        const h = arrive(t, at);
        return (
          <div key={c}>
            <div
              style={{
                position: 'absolute',
                left: x,
                top: top - 80,
                fontSize: 28,
                fontWeight: 600,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: colors.muted,
                opacity: h,
              }}
            >
              {headings[c]}
            </div>
            {rows.map((r, i) => {
              const k = arrive(t, at + 0.1 + i * 0.1);
              const lit = i === match ? segment(t, step(3) + c * 0.4, 0.4, ease.move) : 0;
              return (
                <div
                  key={i}
                  style={{
                    position: 'absolute',
                    left: x,
                    top: ys[i],
                    width: colW,
                    height: rowH,
                    ...card(lit > 0.5 ? colors.soft : colors.card, lit > 0.5 ? colors.accent : colors.line),
                    padding: `0 ${layout.pad + 6}px`,
                    display: 'flex',
                    alignItems: 'center',
                    fontFamily: c === 1 ? videoTheme.font.sans : videoTheme.font.mono,
                    fontSize: 28,
                    fontWeight: c === 1 ? 600 : 500,
                    opacity:
                      k * (step(3) <= t && i !== match ? 0.5 + 0.5 * (1 - segment(t, step(3), 0.4)) : 1),
                    transform: `translateY(${(1 - k) * 10}px)`,
                  }}
                >
                  {cell(r, c)}
                </div>
              );
            })}
          </div>
        );
      })}
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// Before and after
// ---------------------------------------------------------------------------

export const BeforeAfterProps = z.object({
  question: z.string().default('What is my leave balance?'),
  before: z.string().default("I don't know who you are."),
  after: z.string().default('You have 12 days left, Priya.'),
});
type BeforeAfterProps = z.infer<typeof BeforeAfterProps>;

export const beforeAfterMeta: OverlayMeta = {
  name: 'Before and after',
  kind: 'scene',
  description:
    'The same question twice, the camera taking the eye to one thing at a time: close on the question, down to the first answer, which steps back while the new one replaces it, then out so both read together. No before/after labels: the dimming says it. Beats: the question, the first answer, the new answer, the pull-out.',
  props: BeforeAfterProps,
  defaultDuration: 9,
};

export function BeforeAfter({ props }: OverlayProps<BeforeAfterProps>) {
  const { t, step, colors } = useExplainer(4);
  const q = { x: 460, y: 190, w: 1000, h: 170 };
  const a = { x: AREA.left + 40, y: 470, w: 760, h: 260 };
  const b = { x: AREA.right - 40 - 760, y: 470, w: 760, h: 260 };
  const cam = cameraAt(t, [
    { at: 0, focus: q },
    { at: step(1), focus: a },
    { at: step(2), focus: { x: a.x, y: a.y, w: b.x + b.w - a.x, h: a.h } },
    { at: step(3), focus: null },
  ]);
  const back = segment(t, step(2), 0.6, ease.move);
  const box = (r: typeof q, text: string, at: number, dim = 0, lit = false) => {
    const k = arrive(t, at);
    return (
      <div
        style={{
          position: 'absolute',
          left: r.x,
          top: r.y,
          width: r.w,
          height: r.h,
          ...card(lit ? colors.soft : colors.card, lit ? colors.accent : colors.line),
          padding: 40,
          display: 'flex',
          alignItems: 'center',
          fontSize: 40,
          lineHeight: 1.3,
          fontWeight: 600,
          opacity: k * (1 - 0.6 * dim),
          transform: `translateY(${(1 - k) * 10}px) scale(${1 - 0.04 * dim})`,
        }}
      >
        {text}
      </div>
    );
  };
  return (
    <Frame>
      <div style={{ position: 'absolute', inset: 0, ...cam }}>
        {box(q, props.question ?? '', step(0))}
        {box(a, props.before ?? '', step(1), back)}
        {box(b, props.after ?? '', step(2) + 0.3, 0, true)}
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// Table, row by row
// ---------------------------------------------------------------------------

export const TableRowsProps = z.object({
  title: z.string().default('Leave types'),
  columns: z.array(z.string()).min(1).max(4).default(['Type', 'Days', 'Carries over']),
  rows: z
    .array(z.array(z.string()))
    .min(1)
    .max(6)
    .default([
      ['Annual', '20', 'Yes'],
      ['Sick', '10', 'No'],
      ['Parental', '90', 'No'],
    ]),
  /** The row the voice is on (0-based); it stays bright. */
  highlight: z.number().int().min(0).max(5).default(0),
});
type TableRowsProps = z.infer<typeof TableRowsProps>;

export const tableRowsMeta: OverlayMeta = {
  name: 'Table, row by row',
  kind: 'scene',
  description:
    'Rows build in order, 4 frames apart, then only the row the voice is on stays bright. The heading keeps the same gap to the table as every heading to its content. Beats: the rows, then the highlight.',
  props: TableRowsProps,
  defaultDuration: 8,
};

export function TableRows({ props }: OverlayProps<TableRowsProps>) {
  const { t, step, colors } = useExplainer(2);
  const cols = props.columns ?? [];
  const rows = props.rows ?? [];
  const w = AREA.right - AREA.left;
  const top = 300;
  const rowH = 88;
  const hi = Math.min(props.highlight ?? 0, rows.length - 1);
  const focus = segment(t, step(1), 0.4, ease.move);
  const grid = `repeat(${cols.length}, 1fr)`;
  return (
    <Frame>
      <div
        style={{
          position: 'absolute',
          left: AREA.left,
          top: AREA.top,
          fontSize: 72,
          fontWeight: 600,
          letterSpacing: videoTheme.tracking.title,
        }}
      >
        <MotionText t={t} lines={[props.title ?? '']} mode="line" at={0.15} />
      </div>
      <div style={{ position: 'absolute', left: AREA.left, top, width: w }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: grid,
            padding: `0 ${layout.pad + 8}px`,
            height: 64,
            alignItems: 'center',
            fontSize: 26,
            fontWeight: 600,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: colors.muted,
            opacity: arrive(t, step(0)),
          }}
        >
          {cols.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        {rows.map((r, i) => {
          const k = arrive(t, step(0) + 0.15 + i * (4 / 30));
          const lit = i === hi ? focus : 0;
          return (
            <div
              key={i}
              style={{
                display: 'grid',
                gridTemplateColumns: grid,
                alignItems: 'center',
                height: rowH,
                marginTop: 12,
                padding: `0 ${layout.pad + 8}px`,
                ...card(lit > 0.5 ? colors.soft : colors.card, lit > 0.5 ? colors.accent : colors.line),
                fontSize: 34,
                fontWeight: i === hi && lit > 0.5 ? 600 : 400,
                opacity: k * (i === hi ? 1 : 1 - 0.55 * focus),
                transform: `translateY(${(1 - k) * 10}px)`,
              }}
            >
              {r.slice(0, cols.length).map((c, j) => (
                <span key={j}>{c}</span>
              ))}
            </div>
          );
        })}
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// Pick and explain
// ---------------------------------------------------------------------------

/** Older concept scenes (title + cards) open as a menu of their terms. */
const fromConcepts = (v: unknown) => {
  const o = v as { cards?: { title: string; text?: string }[]; options?: unknown };
  if (!o || typeof o !== 'object' || o.options !== undefined || !Array.isArray(o.cards)) return v;
  return {
    options: o.cards.slice(0, 5).map((c) => ({ label: c.title, answer: c.text ?? '' })),
    picks: o.cards.slice(0, 5).map((_, i) => i),
  };
};

export const PickExplainProps = z.preprocess(
  fromConcepts,
  z.object({
    options: z
      .array(z.object({ label: z.string(), answer: z.string() }))
      .min(2)
      .max(5)
      .default([
        { label: 'Annual leave', answer: '20 days a year, and unused days carry over.' },
        { label: 'Sick leave', answer: '10 days a year, with a note after three days.' },
        { label: 'Parental leave', answer: '90 days, taken within the first year.' },
      ]),
    /** The options the pointer moves to, one per beat (0-based). */
    picks: z.array(z.number().int().min(0).max(4)).min(1).max(5).default([0, 1, 2]),
  }),
);
type PickExplainProps = z.infer<typeof PickExplainProps>;

export const pickExplainMeta: OverlayMeta = {
  name: 'Pick and explain',
  kind: 'scene',
  description:
    'A menu on the left, a big plain answer on the right: the pointer moves to the option the voice names, it highlights, and the answer changes (line push + blur). Keep the answer to a few words. Beats: one per pick.',
  props: PickExplainProps,
  defaultDuration: 11.5,
};

export function PickExplain({ props }: OverlayProps<PickExplainProps>) {
  const options = props.options ?? [];
  const picks = (props.picks ?? []).filter((p) => p < options.length);
  const { t, step, colors } = useExplainer(picks.length);
  const menuX = AREA.left;
  const menuW = 560;
  const itemH = 96;
  const ys = options.map((_, i) => 290 + i * (itemH + 16));
  // The pointer travels to each pick over 0.6 s (move ease), arriving on its beat.
  let cur = -1;
  let px = menuX + menuW + 80;
  let py = 700;
  picks.forEach((p, k) => {
    const m = segment(t, step(k) - 0.6, 0.6, ease.move);
    if (m <= 0) return;
    const tx = menuX + menuW - 90;
    const ty = ys[p]! + itemH / 2;
    px += (tx - px) * m;
    py += (ty - py) * m;
    if (t >= step(k)) cur = k;
  });
  const shown = cur >= 0 ? picks[cur]! : -1;
  return (
    <Frame>
      {options.map((o, i) => {
        const k = arrive(t, 0.1 + i * 0.08);
        const on = i === shown;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: menuX,
              top: ys[i],
              width: menuW,
              height: itemH,
              ...card(on ? colors.soft : colors.card, on ? colors.accent : colors.line),
              padding: `0 ${layout.pad + 10}px`,
              display: 'flex',
              alignItems: 'center',
              fontSize: 34,
              fontWeight: 600,
              opacity: k,
              transform: `translateY(${(1 - k) * 10}px)`,
            }}
          >
            {o.label}
          </div>
        );
      })}
      {picks.map((p, k) => {
        const next = k + 1 < picks.length ? step(k + 1) : Infinity;
        if (t < step(k) || t > next + 0.4) return null;
        return (
          <div key={k} style={{ position: 'absolute', left: 820, top: 340, width: AREA.right - 820 }}>
            <MotionText
              t={t}
              lines={[options[p]!.answer]}
              mode="blur"
              at={step(k)}
              outAt={next - 0.05}
              style={{
                fontSize: 64,
                fontWeight: 600,
                lineHeight: 1.2,
                letterSpacing: videoTheme.tracking.title,
              }}
            />
          </div>
        );
      })}
      <svg
        width={44}
        height={56}
        viewBox="0 0 22 28"
        aria-hidden="true"
        style={{ position: 'absolute', left: px, top: py, opacity: arrive(t, 0.4) }}
      >
        <path
          d="M1 1 L1 22 L7 17 L11 26 L15 24 L11 15 L19 15 Z"
          fill={colors.ink}
          stroke={colors.card}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
      </svg>
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// Code, close up
// ---------------------------------------------------------------------------

/** Older code scenes (code + steps of line ranges) open with each step's first line in focus. */
const fromCodeTrace = (v: unknown) => {
  const o = v as { code?: string; steps?: { lines: [number, number] }[]; focus?: unknown };
  if (!o || typeof o !== 'object' || o.focus !== undefined || !Array.isArray(o.steps)) return v;
  return { code: o.code, focus: o.steps.map((s) => s.lines[0]).slice(0, 6), call: '' };
};

export const CodeCloseUpProps = z.preprocess(
  fromCodeTrace,
  z.object({
    code: z
      .string()
      .default(
        'agent hrAgent {\n    model: gpt4o,\n    tools: [getHolidays, getLeave],\n    memory: messageWindow(10)\n}',
      ),
    /** The line the voice is on, one per beat (1-based). */
    focus: z.array(z.number().int().min(1)).min(1).max(6).default([3, 4]),
    /** One call line typed under the code at the end; empty for none. */
    call: z.string().default('hrAgent->run(question)'),
  }),
);
type CodeCloseUpProps = z.infer<typeof CodeCloseUpProps>;

export const codeCloseUpMeta: OverlayMeta = {
  name: 'Code, close up',
  kind: 'scene',
  description:
    'Code shown large, cropped to the lines that matter: lines arrive 2 frames apart, then one line stays bright and the rest dim, moving with the voice (12 frames). Type only one call line under it. Beats: one per focus line, then the call.',
  props: CodeCloseUpProps,
  defaultDuration: 7,
};

export function CodeCloseUp({ props }: OverlayProps<CodeCloseUpProps>) {
  const focus = props.focus ?? [];
  const n = focus.length + (props.call ? 1 : 0);
  const { t, duration, step, colors } = useExplainer(n);
  const lines = (props.code ?? '').split('\n').slice(0, 12);
  let cur = 0;
  focus.forEach((_, k) => {
    if (t >= step(k)) cur = focus[k]!;
  });
  const lineH = 66;
  const k0 = arrive(t, 0);
  const call = props.call ? typed(props.call, t, step(focus.length), duration - 0.4) : '';
  return (
    <Frame>
      <div
        style={{
          position: 'absolute',
          left: AREA.left,
          top: 170,
          width: AREA.right - AREA.left,
          ...card(colors.card, colors.line),
          padding: '44px 56px',
          fontFamily: videoTheme.font.mono,
          fontSize: 42,
          lineHeight: `${lineH}px`,
          whiteSpace: 'pre',
          opacity: k0,
        }}
      >
        {lines.map((l, i) => {
          const k = arrive(t, 0.15 + i * (2 / 30));
          const on = cur === i + 1;
          const dim = cur > 0 && !on;
          return (
            <div
              key={i}
              style={{
                opacity: k * (dim ? 0.32 : 1),
                color: on ? colors.accent : colors.ink,
                fontWeight: on ? 600 : 400,
                transform: `translateY(${(1 - k) * 10}px)`,
              }}
            >
              {l || ' '}
            </div>
          );
        })}
      </div>
      {call && (
        <div
          style={{
            position: 'absolute',
            left: AREA.left + 56,
            top: 170 + lines.length * lineH + 88 + 40,
            fontFamily: videoTheme.font.mono,
            fontSize: 36,
            color: colors.ink,
            whiteSpace: 'pre',
          }}
        >
          {call}
        </div>
      )}
    </Frame>
  );
}
