// The blocks, as React components; each file is also copied into a project by `mr add <block>`. To add one: write its file (with a `meta` export), list it here, then run
// scripts/build-block-catalog.ts so the catalog (what lists blocks without React) matches.
import Badge, { meta as BadgeMeta } from './badge';
import BigStat, { meta as BigStatMeta } from './big-stat';
import CtaEnd, { meta as CtaEndMeta } from './cta-end';
import FeatureList, { meta as FeatureListMeta } from './feature-list';
import Footage, { meta as FootageMeta } from './footage';
import FxBackgroundSwap, { meta as FxBackgroundSwapMeta } from './fx-background-swap';
import FxBeforeAfter, { meta as FxBeforeAfterMeta } from './fx-before-after';
import FxBrollLoop, { meta as FxBrollLoopMeta } from './fx-broll-loop';
import FxCaptions, { meta as FxCaptionsMeta } from './fx-captions';
import FxChat, { meta as FxChatMeta } from './fx-chat';
import FxChecklist, { meta as FxChecklistMeta } from './fx-checklist';
import FxCloneWall, { meta as FxCloneWallMeta } from './fx-clone-wall';
import FxColorPop, { meta as FxColorPopMeta } from './fx-color-pop';
import FxCommandBridge, { meta as FxCommandBridgeMeta } from './fx-command-bridge';
import FxCounterHero, { meta as FxCounterHeroMeta } from './fx-counter-hero';
import FxCtaCard, { meta as FxCtaCardMeta } from './fx-cta-card';
import FxDayToNight, { meta as FxDayToNightMeta } from './fx-day-to-night';
import FxDuoTitle, { meta as FxDuoTitleMeta } from './fx-duo-title';
import FxDuotone, { meta as FxDuotoneMeta } from './fx-duotone';
import FxExtrudedTitle, { meta as FxExtrudedTitleMeta } from './fx-extruded-title';
import FxGallery, { meta as FxGalleryMeta } from './fx-gallery';
import FxGlassCards, { meta as FxGlassCardsMeta } from './fx-glass-cards';
import FxGlitchTitle, { meta as FxGlitchTitleMeta } from './fx-glitch-title';
import FxGradeLook, { meta as FxGradeLookMeta } from './fx-grade-look';
import FxHighlighter, { meta as FxHighlighterMeta } from './fx-highlighter';
import FxIconOrbit, { meta as FxIconOrbitMeta } from './fx-icon-orbit';
import FxLensFlare, { meta as FxLensFlareMeta } from './fx-lens-flare';
import FxLetterbox, { meta as FxLetterboxMeta } from './fx-letterbox';
import FxLightLeak, { meta as FxLightLeakMeta } from './fx-light-leak';
import FxLogoReveal, { meta as FxLogoRevealMeta } from './fx-logo-reveal';
import FxMapJourney, { meta as FxMapJourneyMeta } from './fx-map-journey';
import FxNeonOutline, { meta as FxNeonOutlineMeta } from './fx-neon-outline';
import FxNotifications, { meta as FxNotificationsMeta } from './fx-notifications';
import FxOnetakeFlow, { meta as FxOnetakeFlowMeta } from './fx-onetake-flow';
import FxPaperCollage, { meta as FxPaperCollageMeta } from './fx-paper-collage';
import FxPapercutExplainer, { meta as FxPapercutExplainerMeta } from './fx-papercut-explainer';
import FxProgressRing, { meta as FxProgressRingMeta } from './fx-progress-ring';
import FxPullOut, { meta as FxPullOutMeta } from './fx-pull-out';
import FxPunchIn, { meta as FxPunchInMeta } from './fx-punch-in';
import FxRgbFlash, { meta as FxRgbFlashMeta } from './fx-rgb-flash';
import FxShakeHit, { meta as FxShakeHitMeta } from './fx-shake-hit';
import FxSplitReveal, { meta as FxSplitRevealMeta } from './fx-split-reveal';
import FxSpotlight, { meta as FxSpotlightMeta } from './fx-spotlight';
import FxStatsSplit, { meta as FxStatsSplitMeta } from './fx-stats-split';
import FxStepTracker, { meta as FxStepTrackerMeta } from './fx-step-tracker';
import FxStickerFreeze, { meta as FxStickerFreezeMeta } from './fx-sticker-freeze';
import FxStrikeRewrite, { meta as FxStrikeRewriteMeta } from './fx-strike-rewrite';
import FxTicker, { meta as FxTickerMeta } from './fx-ticker';
import FxTimeline, { meta as FxTimelineMeta } from './fx-timeline';
import FxTrackedLabel, { meta as FxTrackedLabelMeta } from './fx-tracked-label';
import FxTypewriterQuote, { meta as FxTypewriterQuoteMeta } from './fx-typewriter-quote';
import Handle, { meta as HandleMeta } from './handle';
import IconRow, { meta as IconRowMeta } from './icon-row';
import ImageCaption, { meta as ImageCaptionMeta } from './image-caption';
import LowerThird, { meta as LowerThirdMeta } from './lower-third';
import PhoneMockup, { meta as PhoneMockupMeta } from './phone-mockup';
import ProgressBar, { meta as ProgressBarMeta } from './progress-bar';
import Quote, { meta as QuoteMeta } from './quote';
import SectionTitle, { meta as SectionTitleMeta } from './section-title';
import SplitScreen, { meta as SplitScreenMeta } from './split-screen';
import StatGrid, { meta as StatGridMeta } from './stat-grid';
import Steps, { meta as StepsMeta } from './steps';
import TitleHero, { meta as TitleHeroMeta } from './title-hero';

export const blocks = [
  { ...BadgeMeta, Component: Badge },
  { ...BigStatMeta, Component: BigStat },
  { ...CtaEndMeta, Component: CtaEnd },
  { ...FeatureListMeta, Component: FeatureList },
  { ...FootageMeta, Component: Footage },
  { ...FxBackgroundSwapMeta, Component: FxBackgroundSwap },
  { ...FxBeforeAfterMeta, Component: FxBeforeAfter },
  { ...FxBrollLoopMeta, Component: FxBrollLoop },
  { ...FxCaptionsMeta, Component: FxCaptions },
  { ...FxChatMeta, Component: FxChat },
  { ...FxChecklistMeta, Component: FxChecklist },
  { ...FxCloneWallMeta, Component: FxCloneWall },
  { ...FxColorPopMeta, Component: FxColorPop },
  { ...FxCommandBridgeMeta, Component: FxCommandBridge },
  { ...FxCounterHeroMeta, Component: FxCounterHero },
  { ...FxCtaCardMeta, Component: FxCtaCard },
  { ...FxDayToNightMeta, Component: FxDayToNight },
  { ...FxDuoTitleMeta, Component: FxDuoTitle },
  { ...FxDuotoneMeta, Component: FxDuotone },
  { ...FxExtrudedTitleMeta, Component: FxExtrudedTitle },
  { ...FxGalleryMeta, Component: FxGallery },
  { ...FxGlassCardsMeta, Component: FxGlassCards },
  { ...FxGlitchTitleMeta, Component: FxGlitchTitle },
  { ...FxGradeLookMeta, Component: FxGradeLook },
  { ...FxHighlighterMeta, Component: FxHighlighter },
  { ...FxIconOrbitMeta, Component: FxIconOrbit },
  { ...FxLensFlareMeta, Component: FxLensFlare },
  { ...FxLetterboxMeta, Component: FxLetterbox },
  { ...FxLightLeakMeta, Component: FxLightLeak },
  { ...FxLogoRevealMeta, Component: FxLogoReveal },
  { ...FxMapJourneyMeta, Component: FxMapJourney },
  { ...FxNeonOutlineMeta, Component: FxNeonOutline },
  { ...FxNotificationsMeta, Component: FxNotifications },
  { ...FxOnetakeFlowMeta, Component: FxOnetakeFlow },
  { ...FxPaperCollageMeta, Component: FxPaperCollage },
  { ...FxPapercutExplainerMeta, Component: FxPapercutExplainer },
  { ...FxProgressRingMeta, Component: FxProgressRing },
  { ...FxPullOutMeta, Component: FxPullOut },
  { ...FxPunchInMeta, Component: FxPunchIn },
  { ...FxRgbFlashMeta, Component: FxRgbFlash },
  { ...FxShakeHitMeta, Component: FxShakeHit },
  { ...FxSplitRevealMeta, Component: FxSplitReveal },
  { ...FxSpotlightMeta, Component: FxSpotlight },
  { ...FxStatsSplitMeta, Component: FxStatsSplit },
  { ...FxStepTrackerMeta, Component: FxStepTracker },
  { ...FxStickerFreezeMeta, Component: FxStickerFreeze },
  { ...FxStrikeRewriteMeta, Component: FxStrikeRewrite },
  { ...FxTickerMeta, Component: FxTicker },
  { ...FxTimelineMeta, Component: FxTimeline },
  { ...FxTrackedLabelMeta, Component: FxTrackedLabel },
  { ...FxTypewriterQuoteMeta, Component: FxTypewriterQuote },
  { ...HandleMeta, Component: Handle },
  { ...IconRowMeta, Component: IconRow },
  { ...ImageCaptionMeta, Component: ImageCaption },
  { ...LowerThirdMeta, Component: LowerThird },
  { ...PhoneMockupMeta, Component: PhoneMockup },
  { ...ProgressBarMeta, Component: ProgressBar },
  { ...QuoteMeta, Component: Quote },
  { ...SectionTitleMeta, Component: SectionTitle },
  { ...SplitScreenMeta, Component: SplitScreen },
  { ...StatGridMeta, Component: StatGrid },
  { ...StepsMeta, Component: Steps },
  { ...TitleHeroMeta, Component: TitleHero },
];

export { Badge, BigStat, CtaEnd, FeatureList, Footage, FxBackgroundSwap, FxBeforeAfter, FxBrollLoop, FxCaptions, FxChat, FxChecklist, FxCloneWall, FxColorPop, FxCommandBridge, FxCounterHero, FxCtaCard, FxDayToNight, FxDuoTitle, FxDuotone, FxExtrudedTitle, FxGallery, FxGlassCards, FxGlitchTitle, FxGradeLook, FxHighlighter, FxIconOrbit, FxLensFlare, FxLetterbox, FxLightLeak, FxLogoReveal, FxMapJourney, FxNeonOutline, FxNotifications, FxOnetakeFlow, FxPaperCollage, FxPapercutExplainer, FxProgressRing, FxPullOut, FxPunchIn, FxRgbFlash, FxShakeHit, FxSplitReveal, FxSpotlight, FxStatsSplit, FxStepTracker, FxStickerFreeze, FxStrikeRewrite, FxTicker, FxTimeline, FxTrackedLabel, FxTypewriterQuote, Handle, IconRow, ImageCaption, LowerThird, PhoneMockup, ProgressBar, Quote, SectionTitle, SplitScreen, StatGrid, Steps, TitleHero };
