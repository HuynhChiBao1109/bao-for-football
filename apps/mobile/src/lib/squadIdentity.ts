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

export type WaitingPlayer<T> = { item: T; blockedBy: UserPlayerCard };

/**
 * Bench: the players outside the XI, one per footballer (the best rated keeps
 * the place). Waiting list: versions of a footballer who is already in the XI
 * or on the bench.
 */
export function splitBenchAndWaiting<T extends { card: UserPlayerCard; rating: number }>(
  outside: T[],
  starters: UserPlayerCard[],
): { bench: T[]; waiting: Array<WaitingPlayer<T>> } {
  const holder = new Map<string, UserPlayerCard>();
  starters.forEach((card) => {
    if (!holder.has(identityOf(card))) holder.set(identityOf(card), card);
  });
  const bench: T[] = [];
  const waiting: Array<WaitingPlayer<T>> = [];
  [...outside]
    .sort((left, right) => right.rating - left.rating || left.card.userPlayerId - right.card.userPlayerId)
    .forEach((item) => {
      const key = identityOf(item.card);
      const taken = holder.get(key);
      if (taken) {
        waiting.push({ item, blockedBy: taken });
        return;
      }
      holder.set(key, item.card);
      bench.push(item);
    });
  return { bench, waiting };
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
