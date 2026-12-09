export const PACKAGE = {
  name: '@studio/overlay-sdk',
  role: 'Hooks and types overlay/scene authors import',
} as const;

export * from './types';
export {
  OverlayContext,
  RecordingContext,
  CaptionsContext,
  useCaptions,
  useAnchor,
  useRecording,
  useCamera,
  useOverlayInstance,
  useOverlayTime,
  useStageSize,
  type OverlayInstanceContext,
  type OverlayTime,
  type RecordingInfo,
} from './context';
export { gsap, useGsap, type GsapContext } from './gsap';
export * from './scene';
export { DomLayer, OverlayBoundary, OverlayRenderer, ThreeLayer, useStageToScene } from './layers';
export { theme, type Theme } from './theme';
export {
  videoTheme,
  grounds,
  groundColors,
  DEFAULT_GROUND,
  type Ground,
  type GroundColors,
  type VideoTheme,
} from './identity';
export * from './motion';
export {
  collectShapes,
  collectText,
  frameBackground,
  GUIDELINE,
  guidelineIssues,
  textFindings,
  type GuidelineOptions,
  type ShapeSample,
  type TextFinding,
  type TextRule,
  type TextSample,
} from './guideline';
export * from './brandRules';
export { GroundContext, useGround } from './ground';
export { ChoreoLogo, ChoreoMark, ChoreoWordmark, CHOREO_MARK, CHOREO_MARK_VIEWBOX } from './brand';

// Re-exported so overlay authors get three.js JSX element types (<mesh>, <ringGeometry>, …).
export type { ThreeElements } from '@react-three/fiber';
