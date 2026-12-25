import { lazyTexts, withTexts, type TKey } from '../i18n';
import type { TutorialSignal } from './tutorialSignals';

/*
 * logic.md 1.9 TU2: the guided tour after the prologue. The words are in the
 * dictionary, in both languages (i18n/locales/tutorial.ts, keys `tutorial.step.<id>`);
 * there {hlv} = the manager's name, {doi_nha} = the club's name.
 *
 * kind
 *   info    the bubble has "Tiếp"; the rest of the screen is blocked.
 *   action  the highlighted element is clickable; the step ends by itself
 *           when `until` becomes true (never by faking a click).
 *   wait    nothing on screen (the match plays); ends when `until` is true.
 * target    the element with data-tutorial="<target>"; missing = centred bubble.
 * place     hub = /club, match = /match/live/…; elsewhere the tour waits.
 * until     appears / gone: a data-tutorial element is (not) in the page;
 *           route: the page; signal: see tutorialSignals.ts.
 * requires  skipped unless the fact holds; skipIf: skipped when it holds.
 * onlyIf    skipped unless this holds when the step comes up (e.g. a popup is open).
 * onWrongPlace  step to jump to when the user is on the other page.
 * holdKickoff   the live match does not start while this step is current.
 */

export type TutorialPlace = 'hub' | 'match';
export type TutorialFact = 'dayOneClaimed' | 'dayOneOwned' | 'canClaimDaily';
export type TutorialCondition =
  | { appears: string }
  | { gone: string }
  | { route: TutorialPlace }
  | { signal: TutorialSignal }
  | { any: TutorialCondition[] };

export type TutorialStep = {
  id: string;
  section: 'welcome' | 'story' | 'match' | 'result' | 'daily' | 'lineup' | 'modes' | 'finish' | 'upgrade';
  place: TutorialPlace;
  kind: 'info' | 'action' | 'wait';
  target?: string;
  text: string;
  /** Text when the story match was not won (result section). */
  lostText?: string;
  until?: TutorialCondition;
  requires?: TutorialFact[];
  skipIf?: TutorialFact[];
  onlyIf?: TutorialCondition;
  onWrongPlace?: string;
  holdKickoff?: boolean;
  /** Label of the info button (default "Tiếp"). */
  nextLabel?: string;
};

/**
 * A step as the table below writes it: its texts are dictionary keys. A wait
 * step has no text. `bindTutorialStep` makes the TutorialStep of it.
 */
export type TutorialStepSpec = Omit<TutorialStep, 'text' | 'lostText' | 'nextLabel'> & {
  text?: TKey;
  lostText?: TKey;
  nextLabel?: TKey;
};

/** The step whose texts are read from the dictionary each time they are read (never copy it with a spread). */
export function bindTutorialStep({ text, lostText, nextLabel, ...step }: TutorialStepSpec): TutorialStep {
  const keys: Partial<Record<'text' | 'lostText' | 'nextLabel', TKey>> = {};
  if (text) keys.text = text;
  if (lostText) keys.lostText = lostText;
  if (nextLabel) keys.nextLabel = nextLabel;
  return withTexts({ ...step, text: '' }, keys as Record<string, TKey>);
}

/** Who speaks in the bubble: read from the dictionary on each access. */
export const TUTORIAL_GUIDE = lazyTexts({ name: 'tutorial.guideName', initials: 'tutorial.guideInitials' });

export const TUTORIAL_STEP_SPECS: TutorialStepSpec[] = [
  // a. Welcome on the hub.
  {
    id: 'welcome',
    section: 'welcome',
    place: 'hub',
    kind: 'info',
    text: 'tutorial.step.welcome',
  },
  {
    id: 'hub-status',
    section: 'welcome',
    place: 'hub',
    kind: 'info',
    target: 'hub-status',
    text: 'tutorial.step.hub_status',
  },
  // b. Story chapter 1, stage 1.
  {
    id: 'story-card',
    section: 'story',
    place: 'hub',
    kind: 'action',
    target: 'hub-card-story',
    text: 'tutorial.step.story_card',
    until: { appears: 'story-popup' },
    onWrongPlace: 'match-welcome',
    holdKickoff: true,
  },
  {
    id: 'story-play',
    section: 'story',
    place: 'hub',
    kind: 'action',
    target: 'story-play',
    text: 'tutorial.step.story_play',
    until: { any: [{ appears: 'tactics-popup' }, { route: 'match' }] },
    onWrongPlace: 'match-welcome',
    holdKickoff: true,
  },
  {
    id: 'story-tactics',
    section: 'story',
    place: 'hub',
    kind: 'action',
    target: 'tactics-start',
    text: 'tutorial.step.story_tactics',
    until: { route: 'match' },
    onWrongPlace: 'match-welcome',
    holdKickoff: true,
  },
  // c. The live match, explained before kickoff.
  {
    id: 'match-welcome',
    section: 'match',
    place: 'match',
    kind: 'info',
    text: 'tutorial.step.match_welcome',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-scoreboard',
    section: 'match',
    place: 'match',
    kind: 'info',
    target: 'match-scoreboard',
    text: 'tutorial.step.match_scoreboard',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-pitch',
    section: 'match',
    place: 'match',
    kind: 'info',
    target: 'match-pitch',
    text: 'tutorial.step.match_pitch',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-insights',
    section: 'match',
    place: 'match',
    kind: 'info',
    target: 'match-insights',
    text: 'tutorial.step.match_insights',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-controls',
    section: 'match',
    place: 'match',
    kind: 'info',
    target: 'match-controls',
    text: 'tutorial.step.match_controls',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-kickoff',
    section: 'match',
    place: 'match',
    kind: 'info',
    text: 'tutorial.step.match_kickoff',
    nextLabel: 'tutorial.step.match_kickoff_next',
    onWrongPlace: 'story-card',
    holdKickoff: true,
  },
  {
    id: 'match-wait',
    section: 'match',
    place: 'match',
    kind: 'wait',
    until: { appears: 'match-result' },
    onWrongPlace: 'story-card',
  },
  // d. The result.
  {
    id: 'result-reward',
    section: 'result',
    place: 'match',
    kind: 'info',
    target: 'match-result',
    onlyIf: { appears: 'match-result' },
    text: 'tutorial.step.result_reward',
    lostText: 'tutorial.step.result_reward_lost',
    onWrongPlace: 'close-modal-story',
  },
  {
    id: 'result-continue',
    section: 'result',
    place: 'match',
    kind: 'action',
    target: 'match-result-continue',
    text: 'tutorial.step.result_continue',
    until: { route: 'hub' },
    onWrongPlace: 'close-modal-story',
  },
  {
    id: 'close-modal-story',
    section: 'daily',
    place: 'hub',
    kind: 'action',
    target: 'club-modal-close',
    text: 'tutorial.step.close_modal_story',
    until: { gone: 'club-modal' },
  },
  // e. Daily login: day 1 is Hao Steven.
  {
    id: 'daily-card',
    section: 'daily',
    place: 'hub',
    kind: 'action',
    target: 'hub-card-daily-login',
    text: 'tutorial.step.daily_card',
    until: { appears: 'daily-login' },
    skipIf: ['dayOneClaimed'],
    requires: ['canClaimDaily'],
  },
  {
    id: 'daily-claim',
    section: 'daily',
    place: 'hub',
    kind: 'action',
    target: 'daily-claim',
    text: 'tutorial.step.daily_claim',
    until: { appears: 'daily-day1-claimed' },
    skipIf: ['dayOneClaimed'],
    requires: ['canClaimDaily'],
  },
  {
    id: 'daily-done',
    section: 'daily',
    place: 'hub',
    kind: 'info',
    target: 'daily-day1',
    onlyIf: { appears: 'daily-login' },
    text: 'tutorial.step.daily_done',
    requires: ['dayOneClaimed'],
  },
  {
    id: 'close-modal-daily',
    section: 'daily',
    place: 'hub',
    kind: 'action',
    target: 'club-modal-close',
    text: 'tutorial.step.close_modal_daily',
    until: { gone: 'club-modal' },
  },
  // f. Lineup: Hao Steven into the XI, then his player sheet.
  {
    id: 'lineup-card',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'hub-card-lineup',
    text: 'tutorial.step.lineup_card',
    until: { appears: 'lineup-popup' },
    requires: ['dayOneOwned'],
  },
  {
    id: 'lineup-slot',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'lineup-slot-st',
    text: 'tutorial.step.lineup_slot',
    until: { any: [{ appears: 'lineup-st-selected' }, { appears: 'lineup-day-one-in-xi' }] },
    requires: ['dayOneOwned'],
  },
  {
    id: 'lineup-pick',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'lineup-roster-day-one',
    text: 'tutorial.step.lineup_pick',
    until: { appears: 'lineup-day-one-in-xi' },
    requires: ['dayOneOwned'],
  },
  {
    id: 'lineup-save',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'lineup-save',
    text: 'tutorial.step.lineup_save',
    until: { signal: 'lineup-saved-with-day-one' },
    requires: ['dayOneOwned'],
  },
  {
    id: 'lineup-detail',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'lineup-day-one-detail',
    text: 'tutorial.step.lineup_detail',
    until: { appears: 'player-detail' },
    requires: ['dayOneOwned'],
  },
  {
    id: 'detail-id',
    section: 'lineup',
    place: 'hub',
    kind: 'info',
    target: 'player-detail-id',
    onlyIf: { appears: 'player-detail' },
    text: 'tutorial.step.detail_id',
    requires: ['dayOneOwned'],
  },
  {
    id: 'detail-stats',
    section: 'lineup',
    place: 'hub',
    kind: 'info',
    target: 'player-detail-stats',
    onlyIf: { appears: 'player-detail' },
    text: 'tutorial.step.detail_stats',
    requires: ['dayOneOwned'],
  },
  {
    id: 'detail-close',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'player-detail-close',
    text: 'tutorial.step.detail_close',
    until: { gone: 'player-detail' },
    requires: ['dayOneOwned'],
  },
  {
    id: 'lineup-tactics',
    section: 'lineup',
    place: 'hub',
    kind: 'info',
    target: 'lineup-tactics',
    onlyIf: { appears: 'lineup-popup' },
    text: 'tutorial.step.lineup_tactics',
    requires: ['dayOneOwned'],
  },
  {
    id: 'close-modal-lineup',
    section: 'lineup',
    place: 'hub',
    kind: 'action',
    target: 'club-modal-close',
    text: 'tutorial.step.close_modal_lineup',
    until: { gone: 'club-modal' },
  },
  // g. The other modes.
  {
    id: 'mode-campaign',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-card-campaign',
    text: 'tutorial.step.mode_campaign',
  },
  {
    id: 'mode-story',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-card-story',
    text: 'tutorial.step.mode_story',
  },
  {
    id: 'mode-gacha',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-card-gacha',
    text: 'tutorial.step.mode_gacha',
  },
  {
    id: 'mode-shop',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-card-shop',
    text: 'tutorial.step.mode_shop',
  },
  {
    id: 'mode-pvp',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-card-pvp',
    text: 'tutorial.step.mode_pvp',
  },
  {
    id: 'mode-players',
    section: 'modes',
    place: 'hub',
    kind: 'info',
    target: 'hub-profile',
    text: 'tutorial.step.mode_players',
  },
  // h. Finish.
  {
    id: 'finish',
    section: 'finish',
    place: 'hub',
    kind: 'info',
    text: 'tutorial.step.finish',
    nextLabel: 'tutorial.step.finish_next',
  },
];

export const TUTORIAL_STEPS: TutorialStep[] = TUTORIAL_STEP_SPECS.map(bindTutorialStep);
