/**
 * The guided tour on a phone. The steps, their order and their rules are the
 * web's (tutorialSteps.ts, kept identical to apps/web); only what differs on
 * mobile is overridden here: the hub's "cards" are rows and dock tabs, and
 * popups are screens you go back from.
 */
import { bindTutorialStep, TUTORIAL_STEP_SPECS, type TutorialStep, type TutorialStepSpec } from './tutorialSteps';

/** By step id. A text is a dictionary key (`tutorial.mobile.<id>`), as in the table of tutorialSteps.ts. */
const OVERRIDES: Record<string, Partial<TutorialStepSpec>> = {
  'hub-status': { text: 'tutorial.mobile.hub_status' },
  'story-card': { text: 'tutorial.mobile.story_card' },
  'match-controls': {
    text: 'tutorial.mobile.match_controls',
  },
  'result-continue': { text: 'tutorial.mobile.result_continue' },
  'close-modal-story': { text: 'tutorial.mobile.close_modal_story' },
  'lineup-card': { text: 'tutorial.mobile.lineup_card' },
  'lineup-pick': { text: 'tutorial.mobile.lineup_pick' },
  'lineup-detail': { text: 'tutorial.mobile.lineup_detail' },
  'detail-close': { text: 'tutorial.mobile.detail_close' },
  'close-modal-lineup': {
    target: 'dock-home',
    until: { gone: 'lineup-popup' },
    text: 'tutorial.mobile.close_modal_lineup',
  },
  'mode-gacha': { text: 'tutorial.mobile.mode_gacha' },
  'mode-shop': { text: 'tutorial.mobile.mode_shop' },
  'mode-players': { text: 'tutorial.mobile.mode_players' },
};

export const MOBILE_TUTORIAL_STEPS: TutorialStep[] = TUTORIAL_STEP_SPECS.map((spec) =>
  bindTutorialStep({ ...spec, ...OVERRIDES[spec.id] }),
);
