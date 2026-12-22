/**
 * How a player card is read on screen. Same numbers and groups as the web
 * player sheet (apps/web/src/pages/PlayerDetailPage.tsx).
 */
import type { StatKey } from '@/lib/constants';
import { DEFAULT_PLAYER_SOURCE, resolveMedia, specialPlayerArt, type ImageSource } from '@/lib/referenceImage';
import { identityOf } from '@/lib/squadIdentity';
import { storyPositionLabel } from '@/lib/story';
import type { UserPlayerCard } from '@/types';

export const STAT_LABELS: Record<StatKey, string> = {
  finish: 'Dứt điểm',
  heading: 'Đánh đầu',
  kickingPower: 'Lực sút',
  lowPass: 'Chuyền sệt',
  loftedPass: 'Chuyền bổng',
  vision: 'Tầm nhìn',
  attackingAwareness: 'Nhận thức tấn công',
  defensiveAwareness: 'Nhận thức phòng thủ',
  duels: 'Tranh chấp',
  pace: 'Tốc độ',
  stamina: 'Thể lực',
  balance: 'Thăng bằng',
  jumping: 'Bật nhảy',
  technique: 'Kỹ thuật',
  determination: 'Quyết đoán',
  strength: 'Sức mạnh',
  standingTackle: 'Tắc bóng',
  slidingTackle: 'Xoạc bóng',
  dribbling: 'Rê bóng',
  curve: 'Sút xoáy',
  gkParrying: 'Cản phá',
  gkReflex: 'Phản xạ',
  gkReach: 'Tầm với',
};

/** The reading groups of the profile. A stat can sit in more than one. */
export const STAT_GROUPS: { title: string; items: StatKey[] }[] = [
  {
    title: 'Sút và chuyền',
    items: ['finish', 'heading', 'kickingPower', 'curve', 'lowPass', 'loftedPass', 'vision'],
  },
  {
    title: 'Thể chất',
    items: ['stamina', 'pace', 'balance', 'strength', 'jumping', 'duels', 'determination'],
  },
  {
    title: 'Tư duy',
    items: ['attackingAwareness', 'defensiveAwareness', 'vision', 'determination', 'technique'],
  },
  {
    title: 'Kỹ thuật',
    items: ['dribbling', 'technique', 'standingTackle', 'slidingTackle', 'lowPass', 'curve'],
  },
  { title: 'Thủ môn', items: ['gkParrying', 'gkReflex', 'gkReach'] },
];

/** Every stat once, for the allocation sheet. */
export const ALLOCATE_GROUPS: { title: string; items: StatKey[] }[] = [
  { title: 'Tấn công', items: ['finish', 'heading', 'kickingPower', 'curve', 'attackingAwareness'] },
  { title: 'Chuyền bóng', items: ['lowPass', 'loftedPass', 'vision'] },
  { title: 'Kỹ thuật', items: ['dribbling', 'technique', 'balance'] },
  { title: 'Thể chất', items: ['pace', 'stamina', 'strength', 'jumping', 'duels', 'determination'] },
  { title: 'Phòng ngự', items: ['defensiveAwareness', 'standingTackle', 'slidingTackle'] },
  { title: 'Thủ môn', items: ['gkParrying', 'gkReflex', 'gkReach'] },
];

export const RADAR_AXES: { key: string; label: string; items: StatKey[] }[] = [
  { key: 'speed', label: 'Tốc độ', items: ['pace', 'stamina'] },
  { key: 'defense', label: 'Phòng ngự', items: ['defensiveAwareness', 'standingTackle', 'slidingTackle'] },
  { key: 'pass', label: 'Chuyền', items: ['lowPass', 'loftedPass', 'vision'] },
  { key: 'dribble', label: 'Rê bóng', items: ['dribbling', 'technique', 'balance'] },
  { key: 'shoot', label: 'Sút', items: ['finish', 'kickingPower', 'curve'] },
  { key: 'offense', label: 'Tấn công', items: ['finish', 'heading', 'attackingAwareness', 'pace'] },
];

export function statOf(card: UserPlayerCard, key: StatKey): number {
  return Number(card.totalStats?.[key] ?? 0);
}

export function average(values: number[]): number {
  if (!values.length) return 0;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

/** The "Tổng" of the web profile: the mean of every stat on the card. */
export function overallOf(card: UserPlayerCard): number {
  return average(Object.values(card.totalStats ?? {}).map(Number));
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

export type RadarAxis = { key: string; label: string; value: number; rank: string };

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
