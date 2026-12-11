import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import plugin, { determinismRules, identityRules } from '../eslint-plugin/index';

const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: [
    {
      files: ['**/*.tsx'],
      languageOptions: { parser: tseslint.parser as never, parserOptions: { ecmaFeatures: { jsx: true } } },
      plugins: { studio: plugin },
      rules: determinismRules,
    },
  ],
});
const lint = async (code: string) =>
  (await eslint.lintText(code, { filePath: 'Overlay.tsx' }))[0]!.messages.map((m) => m.ruleId);

describe('overlay determinism lint rules', () => {
  it('flags clocks, randomness, timers, network and CSS motion', async () => {
    const ids = await lint(`
      export default function Bad() {
        const a = Date.now() + performance.now() + new Date().getTime();
        const b = Math.random() + window.Math.random();
        setTimeout(() => {}, 10); requestAnimationFrame(() => {});
        void fetch('/x'); void import('./other');
        const css = \`@keyframes spin { to { transform: rotate(1turn) } }\`;
        return <div style={{ transition: 'opacity 0.3s', animationName: 'spin' }}>{a + b}{css}</div>;
      }`);
    expect(ids.filter((x) => x === 'studio/no-clock')).toHaveLength(3);
    expect(ids.filter((x) => x === 'studio/no-random')).toHaveLength(2);
    expect(ids.filter((x) => x === 'studio/no-timers')).toHaveLength(2);
    expect(ids.filter((x) => x === 'studio/no-network')).toHaveLength(2);
    expect(ids.filter((x) => x === 'studio/no-css-motion')).toHaveLength(3);
  });

  it('accepts a time-driven overlay', async () => {
    expect(
      await lint(`
        import { useOverlayTime } from '@studio/overlay-sdk';
        export default function Good() {
          const { local } = useOverlayTime();
          const opacity = Math.min(1, local / 0.3);
          return <div style={{ opacity, transform: \`translateY(\${(1 - opacity) * 12}px)\` }}>Hi</div>;
        }`),
    ).toEqual([]);
  });
});

describe('identity lint rules', () => {
  const identity = new ESLint({
    overrideConfigFile: true,
    allowInlineConfig: false,
    overrideConfig: [
      {
        files: ['**/*.tsx'],
        languageOptions: { parser: tseslint.parser as never, parserOptions: { ecmaFeatures: { jsx: true } } },
        plugins: { studio: plugin },
        rules: { ...determinismRules, ...identityRules },
      },
    ],
  });
  const check = async (code: string) =>
    (await identity.lintText(code, { filePath: 'Scene.tsx' }))[0]!.messages.map((m) => m.ruleId);

  it('flags raw colours, typed fonts and eases, and spacing outside the layout', async () => {
    const ids = await check(`
      export default function Bad() {
        // eslint-disable-next-line studio/no-raw-color
        const ink = '#5B6173';
        const glow = \`0 0 8px rgba(31, 79, 255, 0.4)\`;
        gsap.to('.x', { ease: 'power2.out' });
        return (
          <div style={{ color: ink, boxShadow: glow, fontFamily: "'Inter', sans-serif", padding: '18px 26px', gap: 8, transform: 'none', willChange: 'cubic-bezier(0.2, 0, 0, 1)' }}>
            <svg><text fontFamily="Arial" fill="#fff">x</text></svg>
          </div>
        );
      }`);
    expect(ids.filter((x) => x === 'studio/no-raw-color')).toHaveLength(3);
    expect(ids.filter((x) => x === 'studio/no-raw-font')).toHaveLength(2);
    expect(ids.filter((x) => x === 'studio/no-raw-ease')).toHaveLength(2);
    expect(ids.filter((x) => x === 'studio/spacing-from-layout')).toHaveLength(2);
  });

  it('accepts a scene built from the SDK', async () => {
    expect(
      await check(`
        import { ease, layout, useGround, videoTheme } from '@studio/overlay-sdk';
        export default function Good() {
          const { colors } = useGround();
          gsap.to('.x', { ease: ease.enter });
          return (
            <div style={{ color: colors.ink, fontFamily: videoTheme.font.sans, padding: layout.pad, gap: 32, margin: '0 134px', marginTop: -20 }}>
              Hi
            </div>
          );
        }`),
    ).toEqual([]);
  });
});
