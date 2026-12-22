/**
 * Who may stand where, and how well. Same rules and wording as the web's
 * LineupPopup (pages/ClubPage.tsx).
 */
import { t } from '@/i18n';
import { normalizePositionCode, roleToPosition, type LineupSlot } from '@/lib/formations';
import { lineupPositionScore } from '@/lib/lineupRating';
import type { UserPlayerCard } from '@/types';

/**
 * logic.md 5.8 G1: OVR = the position-weighted score of the primary position,
 * the same OVR that levelling up raises by +10 at level 30.
 */
export function playerOverall(card: UserPlayerCard) {
  const primary = normalizePositionCode(String(card.positions?.[0]?.position || 'CM').toUpperCase());
  return lineupPositionScore(card, primary);
}

/** How much of his rating a player keeps at a role: 1 at his own position, less elsewhere. */
export function positionFit(card: UserPlayerCard, role: string) {
  const target = roleToPosition(role);
  const positions = (card.positions ?? []).map((item) => ({
    ...item,
    position: normalizePositionCode(String(item.position ?? '').toUpperCase()),
  }));
  const direct = positions.find((item) => item.position === target);
  if (direct) return Math.max(0.55, Number(direct.effect ?? 1));
  const broadMatch = positions.some((item) => {
    if (target === 'CB') return item.position?.includes('CB');
    if (target === 'CM') return item.position?.includes('CM') || item.position?.includes('DM');
    if (target === 'ST')
      return item.position?.includes('ST') || item.position?.includes('CF') || item.position === 'SS';
    // logic.md 5.10 ST7: a second striker is close to a striker or a CAM.
    if (target === 'SS') return ['SS', 'ST', 'CF', 'CAM'].some((code) => item.position?.includes(code));
    return item.position?.includes(target);
  });
  return broadMatch ? 0.88 : 0.62;
}

export function isGoalkeeperCard(card: UserPlayerCard) {
  return card.positions?.some((item) => item.position === 'GK') ?? false;
}

export function isGoalkeeperSlot(slot: Pick<LineupSlot, 'role'>) {
  return roleToPosition(slot.role) === 'GK';
}

/** Goalkeepers only in goal, and nobody else there. */
export function canPlaceCardInSlot(card: UserPlayerCard, slot: Pick<LineupSlot, 'role'>) {
  const isCardGoalkeeper = isGoalkeeperCard(card);
  const isSlotGoalkeeper = isGoalkeeperSlot(slot);
  return isSlotGoalkeeper ? isCardGoalkeeper : !isCardGoalkeeper;
}

/** Why a player may not go into a slot, in the language of the moment it is asked. */
export function getSlotRejectMessage(card: UserPlayerCard, slot: Pick<LineupSlot, 'role' | 'label'>) {
  if (isGoalkeeperSlot(slot)) {
    return t('squad.errorNotGoalkeeper', { name: card.name });
  }
  if (isGoalkeeperCard(card)) {
    return t('squad.errorGoalkeeperOutfield', { name: card.name });
  }
  return t('squad.errorPositionMismatch', { name: card.name, position: slot.label });
}

/** "L. Messi" for the narrow name plate under a token. */
export function shortName(value: string): string {
  const clean = value.trim();
  if (!clean) return t('squad.playerFallback');
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0].slice(0, 1)}. ${parts[parts.length - 1]}`;
}

/** His first listed position, as shown on a row (a stored AM is written CAM). */
export function primaryPosition(card: UserPlayerCard) {
  const code = normalizePositionCode(String(card.positions?.[0]?.position ?? '').trim().toUpperCase());
  return code || 'ANY';
}
