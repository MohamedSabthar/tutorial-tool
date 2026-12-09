/** Starter overlay written by "Create sample overlay" (and a template for the agent). */
export const HELLO_OVERLAY = `import { z } from 'zod';
import {
  DomLayer,
  ease,
  MotionText,
  px,
  segment,
  useAnchor,
  useGround,
  useOverlayTime,
  videoTheme,
  type OverlayMeta,
  type OverlayProps,
} from '@studio/overlay-sdk';

const Props = z.object({
  /** Four words at most. */
  text: z.string().default('Edit me'),
});
type Props = z.infer<typeof Props>;

export const meta: OverlayMeta = {
  name: 'HelloOverlay',
  description: 'A label that rises in above the anchored element. Edit this file and watch the preview update.',
  props: Props,
};

export default function HelloOverlay({ props }: OverlayProps<Props>) {
  const { t, duration } = useOverlayTime();
  const { colors } = useGround();
  const anchor = useAnchor();
  const pi = segment(t, 0, 0.5);
  const po = segment(t, Math.max(0.5, duration - 0.38), 0.38, ease.exit);
  const x = anchor ? anchor.x : 134;
  const y = anchor ? anchor.y - 90 : 120;
  return (
    <DomLayer follow>
      <div
        style={{
          position: 'absolute',
          left: px(x),
          top: px(y),
          padding: 20,
          borderRadius: 19,
          background: colors.card,
          boxShadow: \`0 19px 50px \${colors.shadow}\`,
          opacity: pi * (1 - po),
          transform: \`translateY(\${px((1 - pi) * 10)}px)\`,
          fontFamily: videoTheme.font.sans,
        }}
      >
        <MotionText
          t={t}
          lines={[props.text]}
          mode="line"
          at={0.15}
          outAt={Math.max(0.5, duration - 0.38)}
          style={{ fontSize: 34, fontWeight: 600, color: colors.ink, whiteSpace: 'nowrap' }}
        />
      </div>
    </DomLayer>
  );
}
`;
