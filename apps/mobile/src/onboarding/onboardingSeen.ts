import { kv } from '../lib/storage';

/** logic.md 1.9 OB1: the opening plays once per account, remembered on this device. */
const KEY_PREFIX = 'redlock-onboarding-seen:';

function keyOf(userId: number | string | null | undefined) {
  return userId === null || userId === undefined || userId === '' ? null : `${KEY_PREFIX}${userId}`;
}

export function hasSeenOnboarding(userId: number | string | null | undefined) {
  const key = keyOf(userId);
  if (!key) return true;
  try {
    return kv.getItem(key) === '1';
  } catch {
    // Storage blocked (private mode): do not force the opening on every visit.
    return true;
  }
}

export function markOnboardingSeen(userId: number | string | null | undefined) {
  const key = keyOf(userId);
  if (!key) return;
  try {
    kv.setItem(key, '1');
  } catch {
    // Nothing to do: the opening simply may show again.
  }
}
