/**
 * How a player card is read on screen. Same numbers and groups as the web
 * player sheet (apps/web/src/pages/PlayerDetailPage.tsx).
 */
import type { GradeTint } from '@/theme';
import { lazyTexts, withTexts, type TKey } from '@/i18n';
import type { StatKey } from '@/lib/constants';
import { DEFAULT_PLAYER_SOURCE, resolveMedia, specialPlayerArt, type ImageSource } from '@/lib/referenceImage';
import { identityOf } from '@/lib/squadIdentity';
import { storyPositionLabel } from '@/lib/story';
import type { UserPlayerCard } from '@/types';

/**
 * The texts of the four catalogues below are read from the dictionary
 * (`stats.*`) each time they are read, so they follow the language. Read them
 * while rendering; a copy kept in a constant or a memo keeps the old language.
 */
export const STAT_LABELS: Readonly<Record<StatKey, string>> = lazyTexts({
  finish: 'stats.attr.finish',
  heading: 'stats.attr.heading',
  kickingPower: 'stats.attr.kickingPower',
  lowPass: 'stats.attr.lowPass',
  loftedPass: 'stats.attr.loftedPass',
  vision: 'stats.attr.vision',
  attackingAwareness: 'stats.attr.attackingAwareness',
  defensiveAwareness: 'stats.attr.defensiveAwareness',
  defensiveEngagement: 'stats.attr.defensiveEngagement',
  aggression: 'stats.attr.aggression',
  setPieceTaking: 'stats.attr.setPieceTaking',
  duels: 'stats.attr.duels',
  pace: 'stats.attr.pace',
  stamina: 'stats.attr.stamina',
  balance: 'stats.attr.balance',
  jumping: 'stats.attr.jumping',
  technique: 'stats.attr.technique',
  determination: 'stats.attr.determination',
  strength: 'stats.attr.strength',
  standingTackle: 'stats.attr.standingTackle',
  slidingTackle: 'stats.attr.slidingTackle',
  dribbling: 'stats.attr.dribbling',
  curve: 'stats.attr.curve',
  gkParrying: 'stats.attr.gkParrying',
  gkReflex: 'stats.attr.gkReflex',
  gkReach: 'stats.attr.gkReach',
});

function statGroup(title: TKey, items: StatKey[]): { title: string; items: StatKey[] } {
  return withTexts({ items }, { title });
}

function radarAxis(key: string, label: TKey, items: StatKey[]): { key: string; label: string; items: StatKey[] } {
  return withTexts({ key, items }, { label });
}

/** The reading groups of the profile. A stat can sit in more than one. */
export const STAT_GROUPS: { title: string; items: StatKey[] }[] = [
  statGroup('stats.group.shootingPassing', ['finish', 'heading', 'kickingPower', 'curve', 'lowPass', 'loftedPass', 'vision', 'setPieceTaking']),
  statGroup('stats.group.physical', ['stamina', 'pace', 'balance', 'strength', 'jumping', 'duels', 'determination']),
  statGroup('stats.group.mentality', ['attackingAwareness', 'defensiveAwareness', 'defensiveEngagement', 'aggression', 'vision', 'determination', 'technique']),
  statGroup('stats.group.technique', ['dribbling', 'technique', 'standingTackle', 'slidingTackle', 'lowPass', 'curve']),
  statGroup('stats.group.goalkeeping', ['gkParrying', 'gkReflex', 'gkReach']),
];

export const RADAR_AXES: { key: string; label: string; items: StatKey[] }[] = [
  radarAxis('speed', 'stats.radar.speed', ['pace', 'stamina']),
  radarAxis('defense', 'stats.radar.defense', ['defensiveAwareness', 'standingTackle', 'slidingTackle']),
  radarAxis('pass', 'stats.radar.pass', ['lowPass', 'loftedPass', 'vision']),
  radarAxis('dribble', 'stats.radar.dribble', ['dribbling', 'technique', 'balance']),
  radarAxis('shoot', 'stats.radar.shoot', ['finish', 'kickingPower', 'curve']),
  radarAxis('offense', 'stats.radar.offense', ['finish', 'heading', 'attackingAwareness', 'pace']),
];

export function statOf(card: UserPlayerCard, key: StatKey): number {
  return Number(card.totalStats?.[key] ?? 0);
}

export function average(values: number[]): number {
  if (!values.length) return 0;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export function rankOf(value: number): string {
  if (value >= 90) return 'S';
  if (value >= 80) return 'A';
  if (value >= 70) return 'B';
  if (value >= 60) return 'C';
  if (value >= 50) return 'D';
  if (value >= 40) return 'E';
  return 'F';
}

const GRADE_LOOK: Record<string, { tint: GradeTint; stars: number }> = {
  S: { tint: 'gold', stars: 5 },
  A: { tint: 'gold', stars: 4 },
  B: { tint: 'violet', stars: 3 },
  C: { tint: 'blue', stars: 2 },
  D: { tint: 'green', stars: 1 },
};

/** How a card looks for an overall: its letter, its metal and its stars. */
export function gradeOf(overall: number): { rank: string; tint: GradeTint; stars: number } {
  const rank = rankOf(overall);
  return { rank, ...(GRADE_LOOK[rank] ?? { tint: 'steel', stars: 0 }) };
}

export type RadarAxis = { key: string; label: string; value: number; rank: string };

/** The labels are the texts of the moment of the call: a memo of the result also depends on the language. */
export function radarOf(card: UserPlayerCard): RadarAxis[] {
  return RADAR_AXES.map((axis) => {
    const value = average(axis.items.map((key) => statOf(card, key)));
    return { key: axis.key, label: axis.label, value, rank: rankOf(value) };
  });
}

/** The position as stored (for style rules). Empty when the card has none. */
export function storedPosition(card: Pick<UserPlayerCard, 'positions'>): string {
  return String(card.positions?.[0]?.position ?? '').trim();
}

/** Positions as written on screen: a stored AM is CAM. */
export function positionLabels(card: Pick<UserPlayerCard, 'positions'>): string[] {
  const seen = new Set<string>();
  for (const entry of card.positions ?? []) {
    const label = storyPositionLabel(entry.position);
    if (label) seen.add(label);
  }
  return [...seen];
}

/** An uploaded image first, then the special player's bundled art, then the default avatar. */
export function playerImage(card: Pick<UserPlayerCard, 'imageUrl' | 'avatarUrl' | 'identityKey' | 'name'>): ImageSource {
  return resolveMedia(card.imageUrl || card.avatarUrl) ?? specialPlayerArt(identityOf(card)) ?? DEFAULT_PLAYER_SOURCE;
}

/** logic.md 5.8: level and EXP inside the level; full at the top level. */
export function levelProgress(card: UserPlayerCard) {
  const maxLevel = Number(card.maxLevel ?? 30);
  const level = Number(card.level ?? 1);
  const need = Number(card.expToNextLevel ?? 0);
  const exp = Number(card.currentExp ?? 0);
  const isMax = level >= maxLevel || need <= 0;
  return { level, maxLevel, need, exp, isMax, share: isMax ? 1 : Math.min(1, exp / need) };
}
