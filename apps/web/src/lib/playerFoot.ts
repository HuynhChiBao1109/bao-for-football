import type { PreferredFoot } from '../types';

/** logic.md 25.38: the five weak-foot levels, the same names the server sends. */
export const WEAK_FOOT_NAMES: Record<number, string> = {
  1: 'Một chân',
  2: 'Yếu',
  3: 'Trung bình',
  4: 'Khá',
  5: 'Hai chân',
};

export function preferredFootLabel(foot?: PreferredFoot | null): string | null {
  if (foot === 'left') return 'Trái';
  if (foot === 'right') return 'Phải';
  return null;
}

export function weakFootLabel(level?: number | null, name?: string | null): string | null {
  const value = Number(level);
  if (!Number.isFinite(value) || value < 1 || value > 5) return null;
  return name || WEAK_FOOT_NAMES[Math.round(value)] || null;
}

/** Short form for tight lists, e.g. "P·4" (right foot, weak-foot level 4). */
export function footShortLabel(foot?: PreferredFoot | null, level?: number | null): string | null {
  const side = foot === 'left' ? 'T' : foot === 'right' ? 'P' : null;
  if (!side) return null;
  const value = Number(level);
  return Number.isFinite(value) && value >= 1 ? `${side}·${Math.round(value)}` : side;
}
