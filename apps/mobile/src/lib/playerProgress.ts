/**
 * logic.md 5.8 L1–L3, mirrored for previews only (the server decides): how
 * much EXP a level needs, and where a training card would take a player.
 */
import { formatMoney as formatAmount, lazyTexts } from '../i18n';

export const MAX_PLAYER_LEVEL = 30;

export function expForNextLevel(level: number): number {
  if (level >= MAX_PLAYER_LEVEL) return 0;
  return Math.round(30 + 8 * level + 0.3 * level * level);
}

export function totalExpForLevel(level: number): number {
  let total = 0;
  for (let current = 1; current < Math.min(level, MAX_PLAYER_LEVEL); current += 1) {
    total += expForNextLevel(current);
  }
  return total;
}

export const MAX_TOTAL_EXP = totalExpForLevel(MAX_PLAYER_LEVEL);

export function levelForExp(totalExp: number): number {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalExp));
  while (level < MAX_PLAYER_LEVEL && remaining >= expForNextLevel(level)) {
    remaining -= expForNextLevel(level);
    level += 1;
  }
  return level;
}

/** SH4: what a card of `exp` would do to a player with `totalExp`. */
export function previewExpGain(totalExp: number, level: number, exp: number) {
  const before = Math.min(MAX_TOTAL_EXP, Math.max(0, Math.floor(totalExp)));
  const after = Math.min(MAX_TOTAL_EXP, before + Math.max(0, exp));
  return {
    gained: after - before,
    wasted: Math.max(0, exp) - (after - before),
    levelAfter: Math.max(level, levelForExp(after)),
    atMax: level >= MAX_PLAYER_LEVEL || before >= MAX_TOTAL_EXP,
  };
}

/**
 * Engine stat keys of statGains, named in the current language (logic.md 5.0).
 * Each name is read from the dictionary when it is read: `ENGINE_STAT_LABELS[key] ?? key`.
 */
export const ENGINE_STAT_LABELS: Readonly<Record<string, string>> = lazyTexts({
  finish: 'stats.attr.finish',
  heading: 'stats.attr.heading',
  kickingPower: 'stats.attr.kickingPower',
  lowPass: 'stats.attr.lowPass',
  loftedPass: 'stats.attr.loftedPass',
  vision: 'stats.attr.vision',
  jumping: 'stats.attr.jumping',
  attackAwareness: 'stats.attr.attackingAwareness',
  defenseAwareness: 'stats.attr.defensiveAwareness',
  defensiveEngagement: 'stats.attr.defensiveEngagement',
  aggression: 'stats.attr.aggression',
  setPieceTaking: 'stats.attr.setPieceTaking',
  tackle: 'stats.attr.standingTackle',
  balance: 'stats.attr.balance',
  dribbling: 'stats.attr.dribbling',
  acceleration: 'stats.attr.acceleration',
  speed: 'stats.attr.pace',
  stamina: 'stats.attr.stamina',
  gkKeeping: 'stats.attr.gkKeeping',
  gkReflex: 'stats.attr.gkReflex',
  gkDiving: 'stats.attr.gkDiving',
  gkReach: 'stats.attr.gkReach',
});

/** Whole amounts with the separators of the current language: 361.000.000 or 361,000,000. */
export function formatMoney(value: number): string {
  return formatAmount(value);
}
