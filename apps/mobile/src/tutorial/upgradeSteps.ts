import type { StoryView, UserPlayerCard } from '../types';
import { bindTutorialStep, type TutorialCondition, type TutorialStep, type TutorialStepSpec } from './tutorialSteps';

/*
 * logic.md 1.9 TU6: the short tour that shows how to raise a player's
 * attributes. It comes up on its own when the next story stage asks for it
 * (1.8 S18) and nobody has been raised yet. Same rules as the first tour
 * (tutorialSteps.ts).
 */

const DONE: TutorialCondition = { signal: 'stats-upgraded' };
/** The step is over when its own thing happened, or when the points are already spent. */
const until = (...conditions: TutorialCondition[]): TutorialCondition => ({ any: [...conditions, DONE] });

const UPGRADE_STEP_SPECS: TutorialStepSpec[] = [
  { id: 'upgrade-intro', section: 'upgrade', place: 'hub', kind: 'info', text: 'tutorial.upgrade.intro' },
  {
    id: 'upgrade-leave',
    section: 'upgrade',
    place: 'hub',
    kind: 'action',
    target: 'club-modal-close',
    text: 'tutorial.upgrade.leave',
    until: until({ gone: 'club-modal' }),
  },
  {
    id: 'upgrade-players',
    section: 'upgrade',
    place: 'hub',
    kind: 'action',
    target: 'hub-profile',
    text: 'tutorial.upgrade.players',
    until: until({ appears: 'players-roster' }, { appears: 'player-detail' }),
  },
  {
    id: 'upgrade-pick',
    section: 'upgrade',
    place: 'hub',
    kind: 'action',
    target: 'roster-upgrade-player',
    text: 'tutorial.upgrade.pick',
    until: until({ appears: 'player-detail' }),
  },
  {
    id: 'upgrade-open',
    section: 'upgrade',
    place: 'hub',
    kind: 'action',
    target: 'player-add-points',
    text: 'tutorial.upgrade.open',
    until: until({ appears: 'allocate-sheet' }),
  },
  {
    id: 'upgrade-auto',
    section: 'upgrade',
    place: 'hub',
    kind: 'action',
    target: 'allocate-auto',
    text: 'tutorial.upgrade.auto',
    until: until({ appears: 'allocate-ready' }),
  },
  {
    id: 'upgrade-apply',
    section: 'upgrade',
    place: 'hub',
    kind: 'action',
    target: 'allocate-apply',
    text: 'tutorial.upgrade.apply',
    until: DONE,
  },
  {
    id: 'upgrade-finish',
    section: 'upgrade',
    place: 'hub',
    kind: 'info',
    text: 'tutorial.upgrade.finish',
    nextLabel: 'tutorial.upgrade.finish_next',
  },
];

export const UPGRADE_TUTORIAL_STEPS: TutorialStep[] = UPGRADE_STEP_SPECS.map(bindTutorialStep);

/** Points are waiting and none was ever spent: the only squad the tour is for. */
export function awaitsFirstUpgrade(cards: readonly UserPlayerCard[] | undefined): boolean {
  if (!cards) return false;
  const spent = cards.some((card) => (card.upgradeStats ?? []).some((stat) => stat.added > 0));
  return !spent && cards.some((card) => Number(card.currentPoints ?? 0) > 0);
}

/** The stage to play now is one that asks for an upgrade. */
export function isUpgradeStageNext(story: StoryView | undefined): boolean {
  return Boolean(
    story?.chapters.some(
      (chapter) =>
        chapter.unlocked &&
        chapter.stages.some((stage) => stage.requiresUpgrade && (stage.status === 'open' || stage.status === 'retry')),
    ),
  );
}
