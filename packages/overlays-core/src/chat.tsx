import { z } from 'zod';
import {
  CHAT_VIEWS,
  COPY_SOURCE,
  ease,
  segment,
  SYSTEMS_LINK,
  SYSTEMS_OTHER,
  useAnchor,
  useCamera,
  useChatLayout,
  useGround,
  useOverlayTime,
  videoTheme,
  type OverlayMeta,
  type OverlayProps,
} from '@studio/overlay-sdk';
import type { CSSProperties } from 'react';

/**
 * The chat beside the product (the kit's "Chat views"). `core:ChatPanel` holds the conversation
 * and sits in picture in picture: a small card in empty space that moves only when a pointer's
 * target is about to land under it. `core:ChatView` is a cue: while it runs, the chat takes one
 * of the larger views (A–F) and goes back to picture in picture at its end. The stage host turns
 * the cues into the layout (overlay-sdk `chatLayoutAt`) and moves the product with the camera.
 */

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

// ---------------------------------------------------------------------------
// Chat panel
// ---------------------------------------------------------------------------

const Message = z.object({
  from: z.enum(['user', 'agent']),
  text: z.string(),
  /** Seconds into the panel when it appears (a reply starts streaming then). */
  at: z.number().min(0),
  /** The tool the agent used, as a chip above its reply; only when the voice names it. */
  tool: z.string().default(''),
});

const ChatPanelProps = z.object({
  messages: z
    .array(Message)
    .max(12)
    .default([
      { from: 'user', text: 'Which days are company holidays in December?', at: 0.9, tool: '' },
      {
        from: 'agent',
        text: 'There are 2 company holidays in December 2026: Dec 25 and Dec 31.',
        at: 2.8,
        tool: 'listHolidays',
      },
    ]),
});
type ChatPanelProps = z.infer<typeof ChatPanelProps>;

export const chatPanelMeta: OverlayMeta = {
  name: 'Chat panel',
  description:
    'The agent chat beside the product, in picture in picture: a small card in empty space that stays still and moves only when something we point at would land under it. Questions rise in, replies stream word by word, a tool chip shows when the voice names the tool. Add a Chat view cue to make it larger while the chat is the subject.',
  props: ChatPanelProps,
  defaultDuration: 8,
};

/** Words of a reply shown at t: the whole reply streams in over about 9 words a second. */
function streamWords(text: string, t: number, at: number): string {
  const words = text.split(' ');
  const dur = Math.min(3, Math.max(0.6, words.length / 9));
  return words.slice(0, Math.round(Math.min(1, Math.max(0, (t - at) / dur)) * words.length)).join(' ');
}

export function ChatPanel({ props }: OverlayProps<ChatPanelProps>) {
  const { t, duration } = useOverlayTime();
  const layout = useChatLayout();
  const { colors } = useGround();
  if (!layout.chat) return null;
  const k = segment(t, 0, 0.5) * (1 - segment(t, duration - 0.5, 0.5, ease.exit)) * layout.chatOpacity;
  if (k <= 0) return null;
  const r = layout.chat;
  // Top to bottom, as in the kit; the last four, so the newest is always in view.
  const shown = (props.messages ?? []).filter((m) => t >= m.at).slice(-4);
  return (
    <div
      aria-label="Agent chat"
      style={{
        position: 'absolute',
        left: r.x,
        top: r.y,
        width: r.w,
        height: r.h,
        boxSizing: 'border-box',
        padding: '0.9em',
        fontSize: layout.font,
        fontFamily: videoTheme.font.sans,
        lineHeight: 1.4,
        color: colors.ink,
        background: colors.card,
        border: `2px solid ${colors.line}`,
        borderRadius: 19,
        boxShadow: `0 19px 50px ${colors.shadow}`,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-start',
        gap: '0.7em',
        opacity: k,
        transform: `translateY(${(1 - segment(t, 0, 0.5)) * 23}px)`,
      }}
    >
      {shown.map((m, i) => {
        const rise = segment(t, m.at, 0.4);
        const enter: CSSProperties = { opacity: rise, transform: `translateY(${(1 - rise) * 0.6}em)` };
        if (m.from === 'user')
          return (
            <div
              key={i}
              style={{
                ...enter,
                flex: 'none',
                marginLeft: 'auto',
                maxWidth: '90%',
                padding: '0.5em 0.8em',
                borderRadius: '0.7em 0.7em 0.2em 0.7em',
                background: colors.accent,
                color: colors.card,
              }}
            >
              {m.text}
            </div>
          );
        const replyAt = m.at + (m.tool ? 0.3 : 0);
        return (
          <div key={i} style={{ flex: 'none' }}>
            {m.tool && (
              <span
                style={{
                  display: 'inline-flex',
                  padding: '0.3em 0.7em',
                  borderRadius: '0.5em',
                  // Never under 24 px, even in picture in picture (the identity's floor).
                  font: `400 ${Math.max(24, layout.font * 0.9)}px ${videoTheme.font.mono}`,
                  color: colors.accent,
                  background: colors.soft,
                  opacity: segment(t, m.at, 0.3),
                }}
              >
                {m.tool}
              </span>
            )}
            <div style={{ marginTop: m.tool ? '0.7em' : 0, fontSize: '1.2em' }}>
              {streamWords(m.text, t, replyAt)}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Chat view (a cue)
// ---------------------------------------------------------------------------

const ChatViewProps = z.object({
  /**
   * split (A): one answer must be read · swap (B): the chat is the subject over several messages ·
   * front (C): one message needs full attention · side (D): test while we build · copy (E): a
   * value comes from another system · systems (F): two systems talk, no product UI.
   */
  view: z.enum(CHAT_VIEWS as [string, ...string[]]).default('split'),
  /** E: the other system's card and the value copied from it (into the anchored field). */
  source: z
    .object({
      title: z.string(),
      rows: z
        .array(z.object({ label: z.string(), value: z.string() }))
        .min(1)
        .max(3),
      /** The row whose value travels (0-based). */
      pick: z.number().int().min(0).max(2),
      /** Blur the value once it lands (API keys, tokens). */
      secret: z.boolean(),
    })
    .default({
      title: 'Acme HR Console',
      rows: [
        { label: 'Base URL', value: 'hr-calendar.acme.com' },
        { label: 'API key', value: 'sk_live_51Hx…fK2' },
      ],
      pick: 1,
      secret: true,
    }),
  /** F: the other system, what is sent to it and what it answers. */
  system: z
    .object({ title: z.string(), request: z.string(), response: z.string() })
    .default({
      title: 'HR Calendar API · requests',
      request: 'GET /holidays?month=12',
      response: '200 OK · 2 holidays',
    }),
});
type ChatViewProps = z.infer<typeof ChatViewProps>;

export const chatViewMeta: OverlayMeta = {
  name: 'Chat view',
  description:
    'Make the chat larger while it is the subject, then go back to picture in picture: A split (one answer must be read), B swap (the chat is the subject over several messages), C front (one message needs full attention), D side by side (test while we build), E copy from source (a value from another system travels into the anchored field, blurred if secret), F two systems (only the conversation, no product UI). One view at a time.',
  props: ChatViewProps,
  defaultDuration: 6,
};

export function ChatView({ props }: OverlayProps<ChatViewProps>) {
  const layout = useChatLayout();
  if (layout.view === 'copy') return <CopyFromSource props={props} />;
  if (layout.view === 'systems') return <TwoSystems props={props} />;
  return null;
}

const card = (bg: string, line: string, shadow: string): CSSProperties => ({
  position: 'absolute',
  boxSizing: 'border-box',
  background: bg,
  border: `2px solid ${line}`,
  borderRadius: 19,
  boxShadow: `0 19px 50px ${shadow}`,
  fontFamily: videoTheme.font.sans,
});

/** E: the source card slides in from the left; the value travels 1 s into the field. */
function CopyFromSource({ props }: { props: ChatViewProps }) {
  const { colors } = useGround();
  const { k, since } = useChatLayout();
  const anchor = useAnchor();
  const { camera } = useCamera();
  const { title, rows, pick, secret } = props.source;
  const r = COPY_SOURCE;
  const rowH = 96;
  const from = { x: r.x + 40, y: r.y + 90 + Math.min(pick, rows.length - 1) * (rowH + 13) + rowH / 2 };
  // The field on screen: the anchor through the camera (which already holds the view's layout).
  const to = anchor
    ? {
        x: (anchor.x + anchor.w / 2 - camera.focusX) * camera.zoom + 960,
        y: (anchor.y + anchor.h / 2 - camera.focusY) * camera.zoom + 540,
      }
    : { x: 1650, y: 444 };
  const fly = segment(since, 1.6, 1.0, ease.move);
  const flying = since > 1.55 && since < 2.75;
  const landed = since > 2.55;
  const value = rows[Math.min(pick, rows.length - 1)]?.value ?? '';
  const chip: CSSProperties = {
    position: 'absolute',
    font: `500 25px ${videoTheme.font.mono}`,
    background: colors.ink,
    color: colors.ground,
    borderRadius: 12,
    padding: '8px 15px',
    whiteSpace: 'nowrap',
    translate: '-50% -50%',
  };
  return (
    <>
      <div
        style={{
          ...card(colors.card, colors.line, colors.shadow),
          left: r.x,
          top: r.y,
          width: r.w,
          padding: '23px 27px',
          opacity: k,
          transform: `translateX(${(1 - k) * -230}px)`,
          color: colors.ink,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            fontWeight: 600,
            fontSize: 25,
            marginBottom: 19,
          }}
        >
          <i style={{ width: 15, height: 15, borderRadius: '50%', background: colors.accent }} />
          {title}
        </div>
        {rows.map((row, i) => {
          const on = i === pick && since > 1.1 && since < 3.1;
          return (
            <div
              key={i}
              style={{
                marginTop: 13,
                padding: '13px 19px',
                borderRadius: 13,
                border: `2px solid ${on ? colors.accent : colors.line}`,
                background: on ? colors.soft : 'transparent',
              }}
            >
              <small style={{ display: 'block', fontSize: 24, color: colors.muted }}>{row.label}</small>
              <b style={{ font: `500 30px ${videoTheme.font.mono}`, color: on ? colors.accent : colors.ink }}>
                {row.value}
              </b>
            </div>
          );
        })}
      </div>
      {flying && (
        <div
          style={{
            ...chip,
            left: lerp(from.x, to.x, fly),
            top: lerp(from.y, to.y, fly) - Math.sin(fly * Math.PI) * 134,
            opacity: since < 2.55 ? 1 : 1 - segment(since, 2.55, 0.2),
          }}
        >
          {value}
        </div>
      )}
      {landed && k > 0 && (
        <div
          style={{
            ...chip,
            left: to.x,
            top: to.y,
            background: 'transparent',
            color: colors.ink,
            opacity: k,
            filter: secret ? `blur(${segment(since, 2.8, 0.3) * 8.6}px)` : undefined,
          }}
        >
          {value}
        </div>
      )}
    </>
  );
}

/** F: the other system on the right; the request travels across and the answer comes back. */
function TwoSystems({ props }: { props: ChatViewProps }) {
  const { colors } = useGround();
  const { k, since } = useChatLayout();
  const { title, request, response } = props.system;
  const o = SYSTEMS_OTHER;
  const enter = segment(since, 0.15, 0.5);
  const req = segment(since, 2.15, 0.35);
  const res = segment(since, 2.7, 0.35);
  let dot: number | null = null;
  if (since > 1.7 && since < 2.15)
    dot = lerp(SYSTEMS_LINK.x0, SYSTEMS_LINK.x1, ease.move((since - 1.7) / 0.45));
  else if (since > 2.7 && since < 3.15)
    dot = lerp(SYSTEMS_LINK.x1, SYSTEMS_LINK.x0, ease.move((since - 2.7) / 0.45));
  const line: CSSProperties = {
    margin: '23px 0 0',
    font: `500 30.7px ${videoTheme.font.mono}`,
    padding: '15px 19px',
    borderRadius: 12,
    border: `2px solid ${colors.line}`,
  };
  return (
    <>
      <div
        style={{
          ...card(colors.card, colors.line, colors.shadow),
          left: o.x,
          top: o.y,
          width: o.w,
          height: o.h,
          padding: 29,
          fontSize: 30.7,
          color: colors.ink,
          opacity: enter * k,
          transform: `translateY(${(1 - enter) * 23}px)`,
        }}
      >
        <div style={{ fontWeight: 600 }}>{title}</div>
        <p style={{ ...line, opacity: req, transform: `translateY(${(1 - req) * 11.5}px)` }}>{request}</p>
        <p
          style={{
            ...line,
            borderColor: colors.accent,
            background: colors.soft,
            color: colors.accent,
            opacity: res,
            transform: `translateY(${(1 - res) * 11.5}px)`,
          }}
        >
          {response}
        </p>
      </div>
      <i
        style={{
          position: 'absolute',
          left: SYSTEMS_LINK.x0,
          top: SYSTEMS_LINK.y - 1.5,
          width: SYSTEMS_LINK.x1 - SYSTEMS_LINK.x0,
          height: 3,
          background: colors.line,
          opacity: segment(since, 0.3, 0.4) * k,
        }}
      />
      {dot !== null && (
        <i
          style={{
            position: 'absolute',
            left: dot - 10.5,
            top: SYSTEMS_LINK.y - 10.5,
            width: 21,
            height: 21,
            borderRadius: '50%',
            background: colors.accent,
          }}
        />
      )}
    </>
  );
}
