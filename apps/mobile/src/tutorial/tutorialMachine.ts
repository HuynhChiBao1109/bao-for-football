import type { TutorialSignal } from './tutorialSignals';
import type {
  TutorialCondition,
  TutorialFact,
  TutorialPlace,
  TutorialStep,
} from './tutorialSteps';

/**
 * logic.md 1.9 TU3: which step of the tour is current. Pure (no DOM, no
 * React), so it can be checked in isolation; the provider feeds it what the
 * page shows.
 */
export type TutorialFacts = Partial<Record<TutorialFact, boolean>>;

export type TutorialEnv = {
  /** hub, match, or null on any other page (the tour waits there). */
  place: TutorialPlace | null;
  /** Is an element with data-tutorial="<name>" in the page? */
  has: (name: string) => boolean;
  signals: ReadonlySet<TutorialSignal>;
  /** Missing = not known yet (still loading): steps that depend on it wait. */
  facts: TutorialFacts;
};

export function isConditionMet(condition: TutorialCondition, env: TutorialEnv): boolean {
  if ('any' in condition) return condition.any.some((item) => isConditionMet(item, env));
  if ('appears' in condition) return env.has(condition.appears);
  if ('gone' in condition) return !env.has(condition.gone);
  if ('route' in condition) return env.place === condition.route;
  return env.signals.has(condition.signal);
}

/** true = skip, false = show, null = a fact it depends on is not known yet. */
export function shouldSkip(step: TutorialStep, facts: TutorialFacts): boolean | null {
  const used = [...(step.requires ?? []), ...(step.skipIf ?? [])];
  if (used.some((fact) => facts[fact] === undefined)) return null;
  if ((step.requires ?? []).some((fact) => !facts[fact])) return true;
  if ((step.skipIf ?? []).some((fact) => facts[fact])) return true;
  return false;
}

export function stepIndex(steps: TutorialStep[], id: string | null | undefined) {
  const index = steps.findIndex((step) => step.id === id);
  return index < 0 ? 0 : index;
}

export type SettledStep = {
  /** Index of the current step; steps.length = the tour is over. */
  index: number;
  /** false: the step waits (facts loading, or the user is on another page). */
  ready: boolean;
};

/**
 * From `index`, move on while the current step is skipped, already done
 * (an action / wait whose condition holds) or belongs to the other page and
 * says where to go instead. Bounded, so a bad table cannot loop forever.
 */
export function settleStep(steps: TutorialStep[], start: number, env: TutorialEnv): SettledStep {
  let index = Math.max(0, start);
  for (let guard = 0; guard < steps.length * 3; guard += 1) {
    const step = steps[index];
    if (!step) return { index: steps.length, ready: true };
    const skip = shouldSkip(step, env.facts);
    if (skip === null) return { index, ready: false };
    if (skip) {
      index += 1;
      continue;
    }
    if (env.place === null) return { index, ready: false };
    if (step.place !== env.place) {
      if (step.onWrongPlace) {
        index = stepIndex(steps, step.onWrongPlace);
        continue;
      }
      return { index, ready: false };
    }
    if (step.onlyIf && !isConditionMet(step.onlyIf, env)) {
      index += 1;
      continue;
    }
    if (step.kind !== 'info' && step.until && isConditionMet(step.until, env)) {
      index += 1;
      continue;
    }
    return { index, ready: true };
  }
  return { index, ready: false };
}

/** Text of a step for this team / manager, and for a lost story match. */
export function stepText(
  step: TutorialStep,
  fill: (text: string) => string,
  matchLost: boolean,
) {
  return fill(matchLost && step.lostText ? step.lostText : step.text);
}
