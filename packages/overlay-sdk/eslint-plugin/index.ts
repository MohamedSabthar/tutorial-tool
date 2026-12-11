import type { ESLint, Rule } from 'eslint';

/**
 * Determinism rules for overlays and scenes. A component must be a pure function of time
 * (`useOverlayTime`), so the preview, a scrub and the export draw the same frame for the same t.
 * Clocks, randomness, timers, network access and CSS motion all break that.
 */

type Node = Rule.Node & Record<string, unknown>;

const nameOf = (n: Node | undefined) =>
  !n ? null : n.type === 'Identifier' ? (n.name as string) : n.type === 'Literal' ? String(n.value) : null;

/** `object.property`, also through a global (`window.Date.now`, `globalThis.Math.random`). */
const member = (node: Node, object: string, property: string) => {
  if (node.type !== 'MemberExpression') return false;
  const o = node.object as Node;
  const objectName = o.type === 'MemberExpression' ? nameOf(o.property as Node) : nameOf(o);
  return objectName === object && nameOf(node.property as Node) === property;
};

const rule = (description: string, create: Rule.RuleModule['create']): Rule.RuleModule => ({
  meta: { type: 'problem', docs: { description }, schema: [] },
  create,
});

const noClock = rule('No clocks: use useOverlayTime() for time', (context) => ({
  MemberExpression(node) {
    const n = node as Node;
    if (member(n, 'Date', 'now') || member(n, 'performance', 'now'))
      context.report({
        node,
        message: `${context.sourceCode.getText(node)} reads the clock; derive everything from useOverlayTime() so a frame depends only on t.`,
      });
  },
  NewExpression(node) {
    const callee = (node as Node).callee as Node;
    if (callee.type === 'Identifier' && callee.name === 'Date')
      context.report({
        node,
        message:
          'new Date() reads the clock; derive everything from useOverlayTime() so a frame depends only on t.',
      });
  },
  CallExpression(node) {
    const callee = (node as Node).callee as Node;
    if (callee.type === 'Identifier' && callee.name === 'Date')
      context.report({ node, message: 'Date() reads the clock; use useOverlayTime().' });
  },
}));

const noRandom = rule('No unseeded randomness', (context) => ({
  MemberExpression(node) {
    const n = node as Node;
    if (
      member(n, 'Math', 'random') ||
      member(n, 'crypto', 'getRandomValues') ||
      member(n, 'crypto', 'randomUUID')
    )
      context.report({
        node,
        message: `${context.sourceCode.getText(node)} differs on every render; use a fixed seed (e.g. a small hash of the overlay id) instead.`,
      });
  },
}));

const TIMERS = new Set([
  'setTimeout',
  'setInterval',
  'requestAnimationFrame',
  'requestIdleCallback',
  'queueMicrotask',
]);
const noTimers = rule('No timers or animation frames', (context) => ({
  CallExpression(node) {
    const callee = (node as Node).callee as Node;
    const name =
      callee.type === 'Identifier'
        ? (callee.name as string)
        : callee.type === 'MemberExpression' && (callee.property as Node).type === 'Identifier'
          ? ((callee.property as Node).name as string)
          : null;
    if (name && TIMERS.has(name))
      context.report({
        node,
        message: `${name} runs on wall-clock time; animate from useOverlayTime() (or useGsap, which seeks to t).`,
      });
  },
}));

const NETWORK = new Set(['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource']);
const noNetwork = rule('No network access while rendering', (context) => ({
  Identifier(node) {
    const n = node as Node;
    const parent = n.parent as Node | undefined;
    if (!NETWORK.has(n.name as string)) return;
    if (parent?.type === 'MemberExpression' && parent.property === n && !(parent as Node).computed) return;
    if (parent?.type === 'Property' && parent.key === n) return;
    if (
      parent &&
      (parent.type === 'CallExpression' || parent.type === 'NewExpression') &&
      parent.callee === n
    )
      context.report({
        node,
        message: `${n.name as string} makes rendering depend on the network; pass data in through props.`,
      });
  },
  ImportExpression(node) {
    context.report({
      node,
      message: 'A dynamic import() loads code at render time; import statically at the top of the file.',
    });
  },
}));

const MOTION_KEYS =
  /^(animation|transition)(Name|Duration|Delay|TimingFunction|IterationCount|Property|Direction|FillMode|PlayState)?$/;
const MOTION_CSS = /@keyframes|(^|[;{\s])(animation|transition)(-[a-z-]+)?\s*:/;
const noCssMotion = rule('No CSS animations or transitions', (context) => ({
  Property(node) {
    const key = (node as Node).key as Node;
    const name =
      key.type === 'Identifier' ? (key.name as string) : key.type === 'Literal' ? String(key.value) : '';
    if (MOTION_KEYS.test(name))
      context.report({
        node,
        message: `CSS ${name} plays on its own clock; compute the style from useOverlayTime() instead.`,
      });
  },
  Literal(node) {
    const v = (node as Node).value;
    if (typeof v === 'string' && MOTION_CSS.test(v))
      context.report({
        node,
        message:
          'CSS animations and transitions play on their own clock; compute styles from useOverlayTime().',
      });
  },
  TemplateElement(node) {
    const v = ((node as Node).value as { raw: string }).raw;
    if (MOTION_CSS.test(v))
      context.report({
        node,
        message:
          'CSS animations and transitions play on their own clock; compute styles from useOverlayTime().',
      });
  },
}));

// ---------------------------------------------------------------------------
// Identity rules: agent-written overlays and scenes take every colour, font, ease and spacing
// from the SDK, so every video, by anyone, looks the same (demo-video identity).
// ---------------------------------------------------------------------------

const RAW_COLOR = /#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z])|\b(rgba?|hsla?)\(/;
const COLOR_HELP =
  "take colours from the ground (useGround().colors) or tokens (videoTheme, tokens.video): Cobalt for what matters, the ground's ink and muted for text";

/** The text of a string literal or one piece of a template literal. */
const textOf = (node: Node): string | null => {
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateElement') return (node.value as { raw: string }).raw;
  return null;
};

const noRawColor = rule('Colours come from the ground and the tokens', (context) => {
  const check = (node: Rule.Node) => {
    const text = textOf(node as Node);
    if (text && RAW_COLOR.test(text))
      context.report({
        node,
        message: `${JSON.stringify(text.length > 40 ? `${text.slice(0, 40)}…` : text)} is a raw colour: ${COLOR_HELP}.`,
      });
  };
  return { Literal: check, TemplateElement: check };
});

const FONT_KEYS = new Set(['fontFamily', 'font']);
const noRawFont = rule('Fonts come from the theme', (context) => {
  const report = (node: Rule.Node) =>
    context.report({
      node,
      message:
        'A typed font: use videoTheme.font.sans (Sora) or videoTheme.font.mono (Geist Mono, code only), or MotionText / SceneFrame, which set it.',
    });
  const literal = (v: Node | undefined | null) =>
    !!v && (v.type === 'Literal' || v.type === 'TemplateLiteral');
  return {
    Property(node) {
      const n = node as Node;
      const key = nameOf(n.key as Node);
      if (key && FONT_KEYS.has(key) && literal(n.value as Node)) report(node);
    },
    JSXAttribute(node: Rule.Node) {
      const n = node as Node;
      const key = (n.name as Node | undefined)?.name;
      if ((key === 'fontFamily' || key === 'font-family') && literal(n.value as Node)) report(node);
    },
    Literal(node) {
      const v = (node as Node).value;
      if (typeof v === 'string' && /(^|[;{\s])font(-family)?\s*:/.test(v)) report(node);
    },
  };
});

const noRawEase = rule('Eases come from the SDK', (context) => ({
  Property(node) {
    const n = node as Node;
    const value = n.value as Node;
    if (nameOf(n.key as Node) === 'ease' && (value.type === 'Literal' || value.type === 'TemplateLiteral'))
      context.report({
        node,
        message:
          'A typed ease: use ease.enter, ease.exit, ease.move, ease.settle (or another ease.*) from @studio/overlay-sdk; the kit has four eases and nothing else.',
      });
  },
  Literal(node) {
    const v = (node as Node).value;
    if (typeof v === 'string' && v.includes('cubic-bezier('))
      context.report({
        node,
        message: 'A typed cubic-bezier: use cssEase(name) or ease.* from @studio/overlay-sdk.',
      });
  },
}));

/** Pixel values numbers in a style value: `20`, `"20px 32px"`, `-20`. Null when it isn't pixels. */
const pixels = (v: Node | undefined): number[] | null => {
  if (!v) return null;
  if (v.type === 'Literal' && typeof v.value === 'number') return [v.value];
  if (v.type === 'UnaryExpression' && v.operator === '-') {
    const inner = pixels(v.argument as Node);
    return inner && inner.map((x) => -x);
  }
  if (v.type === 'Literal' && typeof v.value === 'string') {
    const parts = v.value.trim().split(/\s+/);
    if (!parts.every((p) => /^-?\d+(\.\d+)?(px)?$/.test(p) || p === 'auto' || p === '0')) return null;
    return parts.filter((p) => p !== 'auto').map((p) => parseFloat(p));
  }
  return null;
};

const SPACING_KEY =
  /^(padding|margin|gap|rowGap|columnGap)(Top|Right|Bottom|Left|Inline|Block|InlineStart|InlineEnd|BlockStart|BlockEnd|X|Y)?$/;
/** The identity's spacing (layout in the SDK) and the chip and caption padding. */
const SPACING = new Set([0, 134, 54, 162, 20, 32, 12, 50, 64, 13, 27, 10]);
const SPACING_HELP =
  'layout.pad (20) inside every box, layout.gap.box (32) between boxes, layout.gap.heading (32), layout.gap.row (12), layout.gap.line (50), layout.margin (134) at the sides, layout.safeY (54) top and bottom';

const spacingFromLayout = rule('Spacing comes from layout', (context) => ({
  Property(node) {
    const n = node as Node;
    const key = nameOf(n.key as Node);
    if (!key || !SPACING_KEY.test(key)) return;
    const values = pixels(n.value as Node);
    const off = values?.filter((x) => !SPACING.has(Math.abs(x)));
    if (off?.length)
      context.report({
        node,
        message: `${key} ${off.join(', ')} px is not one of the identity's spacings: use ${SPACING_HELP} (from layout in @studio/overlay-sdk).`,
      });
  },
}));

const minTextSize = rule('Nothing under 24 px', (context) => ({
  Property(node) {
    const n = node as Node;
    if (nameOf(n.key as Node) !== 'fontSize') return;
    const values = pixels(n.value as Node);
    const small = values?.find((x) => x < 24);
    if (small !== undefined)
      context.report({
        node,
        message: `fontSize ${small} is under 24 px: nothing on screen is smaller than layout.minText (24); titles follow TITLE_LADDER.`,
      });
  },
}));

const plugin: ESLint.Plugin = {
  meta: { name: '@studio/eslint-plugin-overlay', version: '0.0.0' },
  rules: {
    'no-clock': noClock,
    'no-random': noRandom,
    'no-timers': noTimers,
    'no-network': noNetwork,
    'no-css-motion': noCssMotion,
    'no-raw-color': noRawColor,
    'no-raw-font': noRawFont,
    'no-raw-ease': noRawEase,
    'spacing-from-layout': spacingFromLayout,
    'min-text-size': minTextSize,
  },
};

/** All determinism rules as errors. */
export const determinismRules = {
  'studio/no-clock': 'error',
  'studio/no-random': 'error',
  'studio/no-timers': 'error',
  'studio/no-network': 'error',
  'studio/no-css-motion': 'error',
} as const;

/** The identity rules as errors: for agent-written overlays and scenes (never the SDK's own). */
export const identityRules = {
  'studio/no-raw-color': 'error',
  'studio/no-raw-font': 'error',
  'studio/no-raw-ease': 'error',
  'studio/spacing-from-layout': 'error',
  // Not min-text-size: a font size in a scaled-up container renders larger than it reads, and
  // the brand check measures the size on screen on every frame instead.
} as const;

export default plugin;
