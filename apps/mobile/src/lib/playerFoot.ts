import { lazyTexts, t } from '../i18n';
import type { PreferredFoot } from '../types';

/**
 * logic.md 25.38: the five weak-foot levels. In Vietnamese these are the names
 * the server sends; each is read from the dictionary when it is read.
 */
export const WEAK_FOOT_NAMES: Readonly<Record<number, string>> = lazyTexts({
  1: 'stats.weakFoot.1',
  2: 'stats.weakFoot.2',
  3: 'stats.weakFoot.3',
  4: 'stats.weakFoot.4',
  5: 'stats.weakFoot.5',
});

export function preferredFootLabel(foot?: PreferredFoot | null): string | null {
  if (foot === 'left') return t('stats.foot.left');
  if (foot === 'right') return t('stats.foot.right');
  return null;
}

/**
 * The level is the code, so its name comes from the dictionary in the current
 * language. `name` (what the server sent) serves only a level the dictionary lacks.
 */
export function weakFootLabel(level?: number | null, name?: string | null): string | null {
  const value = Number(level);
  if (!Number.isFinite(value) || value < 1 || value > 5) return null;
  return WEAK_FOOT_NAMES[Math.round(value)] || name || null;
}

/** Short form for tight lists, e.g. "P·4" (right foot, weak-foot level 4); "R·4" in English. */
export function footShortLabel(foot?: PreferredFoot | null, level?: number | null): string | null {
  const side = foot === 'left' ? t('stats.footShort.left') : foot === 'right' ? t('stats.footShort.right') : null;
  if (!side) return null;
  const value = Number(level);
  return Number.isFinite(value) && value >= 1 ? `${side}·${Math.round(value)}` : side;
}
