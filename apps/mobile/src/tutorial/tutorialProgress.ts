import { kv } from '../lib/storage';

/**
 * logic.md 1.9 TU1: where a new account is in the prologue and the guided
 * tour, per user, on this device. Accounts that never went through the new
 * team set-up have no entry and never see either.
 */
export type TutorialStatus = 'prologue' | 'running' | 'done';
export type TutorialProgress = { status: TutorialStatus; step: string | null };

const KEY_PREFIX = 'b4f-tutorial:';

function keyOf(userId: number | string | null | undefined) {
  return userId === null || userId === undefined || userId === '' ? null : `${KEY_PREFIX}${userId}`;
}

export function loadTutorialProgress(userId: number | string | null | undefined): TutorialProgress | null {
  const key = keyOf(userId);
  if (!key) return null;
  try {
    const raw = kv.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TutorialProgress>;
    if (parsed.status !== 'prologue' && parsed.status !== 'running' && parsed.status !== 'done') {
      return null;
    }
    return { status: parsed.status, step: typeof parsed.step === 'string' ? parsed.step : null };
  } catch {
    return null;
  }
}

export function saveTutorialProgress(
  userId: number | string | null | undefined,
  progress: TutorialProgress,
) {
  const key = keyOf(userId);
  if (!key) return;
  try {
    kv.setItem(key, JSON.stringify(progress));
  } catch {
    // Storage blocked: the tour simply starts over next time.
  }
}

const UPGRADE_KEY_PREFIX = 'b4f-tutorial-upgrade:';

/** logic.md 1.9 TU6: the attributes tour was finished or skipped on this device. */
export function isUpgradeTourDone(userId: number | string | null | undefined): boolean {
  if (userId === null || userId === undefined || userId === '') return true;
  try {
    return kv.getItem(`${UPGRADE_KEY_PREFIX}${userId}`) === 'done';
  } catch {
    return false;
  }
}

export function saveUpgradeTourDone(userId: number | string | null | undefined) {
  if (userId === null || userId === undefined || userId === '') return;
  try {
    kv.setItem(`${UPGRADE_KEY_PREFIX}${userId}`, 'done');
  } catch {
    // Storage blocked: once a point is spent the tour has no reason to come back.
  }
}

/** Called once the new team exists: the prologue plays on the hub, then the tour. */
export function startTutorialForNewTeam(userId: number | string | null | undefined) {
  saveTutorialProgress(userId, { status: 'prologue', step: null });
}
