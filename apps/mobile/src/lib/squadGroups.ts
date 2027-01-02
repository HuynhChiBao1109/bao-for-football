/**
 * logic.md 6.7: the club's players in three groups: the starting XI, the
 * bench the coach picks and the youth team (everybody else). Mirrors
 * apps/server/src/modules/team/squad-groups.ts and, for the bench the server
 * picks when the coach never did, selectMatchBench (logic.md 7.9 GD3).
 */
import type { UserPlayerCard } from '../types';
import { playerOverall } from './lineupRating';
import { identityOf } from './squadIdentity';

/** SG1: players a club can own, all three groups together. */
export const SQUAD_LIMIT = 50;

/** SG2: seats on the bench. */
export const BENCH_LIMIT = 7;

const LINES: readonly (readonly string[])[] = [
  ['GK'],
  ['LB', 'CB', 'RB', 'LWB', 'RWB'],
  ['CDM', 'DM', 'CM', 'CAM', 'AM', 'LM', 'RM'],
  ['LW', 'RW', 'SS', 'CF', 'ST'],
];

export type SquadLine = 'GK' | 'DF' | 'MF' | 'FW';

const LINE_NAMES: readonly SquadLine[] = ['GK', 'DF', 'MF', 'FW'];

/** The line he belongs to by his best position. */
export function lineOf(card: UserPlayerCard): SquadLine {
  const best = bestPosition(card);
  const index = LINES.findIndex((line) => line.includes(best));
  return LINE_NAMES[index] ?? 'MF';
}

/** The position a card plays best. */
function bestPosition(card: UserPlayerCard): string {
  const best = [...(card.positions ?? [])].sort((a, b) => Number(b.effect ?? 0) - Number(a.effect ?? 0))[0];
  return String(best?.position ?? 'CM').toUpperCase();
}

/**
 * SG4: the players of a stored bench who can sit on it now: owned, not
 * starting, one version per footballer, at most seven, in the stored order.
 */
export function cleanBench(
  ids: readonly number[],
  starters: readonly UserPlayerCard[],
  cardsById: ReadonlyMap<number, UserPlayerCard>,
): UserPlayerCard[] {
  const identities = new Set(starters.map(identityOf));
  const bench: UserPlayerCard[] = [];
  ids.forEach((id) => {
    const card = cardsById.get(id);
    if (!card || bench.length >= BENCH_LIMIT || identities.has(identityOf(card))) return;
    identities.add(identityOf(card));
    bench.push(card);
  });
  return bench;
}

/** GD3: the best goalkeeper, the best of each line, then the best of the rest. */
export function autoBench(
  cards: readonly UserPlayerCard[],
  starters: readonly UserPlayerCard[],
): UserPlayerCard[] {
  const identities = new Set(starters.map(identityOf));
  const pool = cards
    .map((card) => ({ card, overall: playerOverall(card) }))
    .sort((a, b) => b.overall - a.overall || a.card.userPlayerId - b.card.userPlayerId)
    .flatMap(({ card }) => {
      if (identities.has(identityOf(card))) return [];
      identities.add(identityOf(card));
      return [card];
    });
  const picked = new Set<UserPlayerCard>();
  LINES.forEach((line) => {
    const found = pool.find((card) => !picked.has(card) && line.includes(bestPosition(card)));
    if (found) picked.add(found);
  });
  pool.forEach((card) => {
    if (picked.size < BENCH_LIMIT) picked.add(card);
  });
  return [...picked];
}

/**
 * The bench after `playerId` goes into the XI and `replacedId` (if any) leaves
 * it: the replaced starter takes the seat that came free, or an empty one.
 * With no seat left he is in the youth team.
 */
export function benchAfterChange(
  bench: readonly number[],
  playerId: number | null,
  replacedId: number | null,
): number[] {
  const seat = playerId === null ? -1 : bench.indexOf(playerId);
  const next = bench.filter((id) => id !== playerId && id !== replacedId);
  if (replacedId !== null && next.length < BENCH_LIMIT) next.splice(seat >= 0 ? seat : next.length, 0, replacedId);
  return next;
}
