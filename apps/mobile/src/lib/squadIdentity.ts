import type { UserPlayerCard } from '../types';

/**
 * logic.md 6.5: one version of a footballer per matchday squad (XI + bench).
 * Mirrors apps/server/src/modules/player/player-identity.util.ts: the server
 * sends `identityKey`; the name rule is only a fallback for older responses.
 */
const VARIANT_WORDS = new Set([
  'legend',
  'legends',
  'icon',
  'icons',
  'hero',
  'heroes',
  'prime',
  'special',
  'redlock',
  'toty',
  'tots',
  'totw',
  'potm',
  'evolution',
  'evo',
]);

export function deriveIdentityKey(name: string | null | undefined): string {
  const words = String(name ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const isVersionWord = (word: string) => VARIANT_WORDS.has(word) || /^(\d{2}|\d{4})$/.test(word);
  while (words.length > 1 && isVersionWord(words[words.length - 1])) words.pop();
  return words.join('-');
}

export function identityOf(card: Pick<UserPlayerCard, 'identityKey' | 'name'>): string {
  return String(card.identityKey ?? '').trim().toLowerCase() || deriveIdentityKey(card.name);
}

/**
 * The starter who already holds this footballer's place, if placing `card` in
 * `targetSlotId` would put two versions of him in the XI (the player being
 * replaced or moved does not count).
 */
export function findIdentityClash(
  card: UserPlayerCard,
  lineup: Record<string, number | null>,
  cardsById: Map<number, UserPlayerCard>,
  targetSlotId: string,
): UserPlayerCard | null {
  const key = identityOf(card);
  for (const [slotId, playerId] of Object.entries(lineup)) {
    if (!playerId || slotId === targetSlotId || playerId === card.userPlayerId) continue;
    const other = cardsById.get(Number(playerId));
    if (other && identityOf(other) === key) return other;
  }
  return null;
}

/**
 * logic.md 1.6: the player of the first daily login (server daily-login.constants.ts).
 * The guided tour puts him in the lineup, and Story stage 2 is played only with him (1.8 S16).
 */
export const DAY_ONE_IDENTITY = 'hao-steven';

export function isDayOnePlayer(card: Pick<UserPlayerCard, 'identityKey' | 'name'>): boolean {
  return identityOf(card) === DAY_ONE_IDENTITY;
}
