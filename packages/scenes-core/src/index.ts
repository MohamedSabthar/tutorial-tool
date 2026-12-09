import type { OverlayModule } from '@studio/overlay-sdk';
import {
  AgentAtWork,
  agentAtWorkMeta,
  HowItFits,
  howItFitsMeta,
  PartSwitchesOn,
  partSwitchesOnMeta,
  ShortExplainer,
  shortExplainerMeta,
} from './explainers/diagrams';
import {
  ApiToTools,
  apiToToolsMeta,
  BeforeAfter,
  beforeAfterMeta,
  ChatMemory,
  chatMemoryMeta,
  CodeCloseUp,
  codeCloseUpMeta,
  PickExplain,
  pickExplainMeta,
  TableRows,
  tableRowsMeta,
} from './explainers/content';
import {
  EndCard,
  endCardMeta,
  Intro,
  introMeta,
  Outro,
  outroMeta,
  PartTitle,
  partTitleMeta,
  SectionCard,
  sectionCardMeta,
  SoFar,
  soFarMeta,
} from './cards';

export const PACKAGE = {
  name: '@studio/scenes-core',
  role: 'Built-in explainer scenes and transitions',
} as const;

export {
  ShortExplainerProps,
  HowItFitsProps,
  PartSwitchesOnProps,
  AgentAtWorkProps,
} from './explainers/diagrams';
export {
  ChatMemoryProps,
  ApiToToolsProps,
  BeforeAfterProps,
  TableRowsProps,
  PickExplainProps,
  CodeCloseUpProps,
} from './explainers/content';
export { EndCardProps, PartTitleProps, SectionCardProps, SoFarProps, soFarTimes } from './cards';
/** The built-ins' shared pieces, for scenes of your own: the content area, beats, headline, typing. */
export { AREA, Frame, Headline, spread, stack, streamed, typed, useExplainer } from './explainers/kit';

/**
 * Built-in scenes by component id: the identity's ten explainer patterns, then the openers and
 * closers. Retired explainers (BlueprintFlow, CardDeck…) open as their nearest pattern (core
 * `REPLACED_SCENES`), their props migrated by the pattern's schema.
 */
export const coreScenes: Record<string, OverlayModule> = {
  'core:ShortExplainer': { default: ShortExplainer, meta: shortExplainerMeta } as OverlayModule,
  'core:HowItFits': { default: HowItFits, meta: howItFitsMeta } as OverlayModule,
  'core:PartSwitchesOn': { default: PartSwitchesOn, meta: partSwitchesOnMeta } as OverlayModule,
  'core:ChatMemory': { default: ChatMemory, meta: chatMemoryMeta } as OverlayModule,
  'core:ApiToTools': { default: ApiToTools, meta: apiToToolsMeta } as OverlayModule,
  'core:BeforeAfter': { default: BeforeAfter, meta: beforeAfterMeta } as OverlayModule,
  'core:TableRows': { default: TableRows, meta: tableRowsMeta } as OverlayModule,
  'core:PickExplain': { default: PickExplain, meta: pickExplainMeta } as OverlayModule,
  'core:CodeCloseUp': { default: CodeCloseUp, meta: codeCloseUpMeta } as OverlayModule,
  'core:AgentAtWork': { default: AgentAtWork, meta: agentAtWorkMeta } as OverlayModule,
  'core:Intro': { default: Intro, meta: introMeta } as OverlayModule,
  'core:PartTitle': { default: PartTitle, meta: partTitleMeta } as OverlayModule,
  'core:SoFar': { default: SoFar, meta: soFarMeta } as OverlayModule,
  'core:SectionCard': { default: SectionCard, meta: sectionCardMeta } as OverlayModule,
  'core:EndCard': { default: EndCard, meta: endCardMeta } as OverlayModule,
  'core:Outro': { default: Outro, meta: outroMeta } as OverlayModule,
};

/**
 * Looks an explainer can switch between without losing its content: scenes in one group share
 * their props. The identity's patterns each tell a different kind of idea, so none share props
 * today; the switcher stays for scenes that do.
 */
export const explainerLooks: { id: string; label: string }[][] = [];

/** The looks a scene's component can switch to (empty when it has no alternatives). */
export function looksFor(component: string): { id: string; label: string }[] {
  return explainerLooks.find((g) => g.some((l) => l.id === component)) ?? [];
}

export * from './transitions';
