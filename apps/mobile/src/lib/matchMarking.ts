/**
 * logic.md 7.8 IU5 / IU6: player instructions inside a match, read from what
 * the client has there: the instructions of the coach's own side
 * (`GET /api/v1/matches/:id`) and the players of the frame on screen.
 *
 * A player of a frame is known by his `userPlayerId` (as a string); a man
 * order that was turned into an opponent carries that id in `markTargetId`.
 */
import {
  cleanMarkTarget,
  cleanPlayerInstructions,
  markTargetKey,
  toInstructionPositionGroup,
  type MarkTarget,
  type PlayerInstructions,
  type ResolvedPlayerInstructions,
} from './playerInstructions';

/** An opponent on the pitch a man order can point at. */
export type MatchMarkOpponent = {
  /** The id the match knows him by (userPlayerId). */
  id: number;
  position: string;
  name: string;
  /** What an order on him stores. */
  target: MarkTarget;
};

/** Who marks whom, by the ids of the frame's players. */
export type MarkingPair = { markerId: string; targetId: string };

type FramePlayer = { id: string | number; name: string; position: string };

function toId(value: unknown): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** The instructions of a side as the match answers them, cleaned; an entry the app cannot read is left out. */
export function normalizeMatchInstructions(value: unknown): Record<string, ResolvedPlayerInstructions> {
  const result: Record<string, ResolvedPlayerInstructions> = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return result;
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const id = toId(key);
    const instructions = cleanPlayerInstructions(raw);
    if (id === null || !instructions) continue;
    const targetId = instructions.marking === 'man' ? toId((raw as { markTargetId?: unknown }).markTargetId) : null;
    result[String(id)] = targetId === null ? instructions : { ...instructions, markTargetId: targetId };
  }
  return result;
}

/**
 * IU5: the opponents a man order can be given, in the order of the frame: the
 * ten outfield players (the goalkeeper is no target, MM). The order names a
 * player by his card id when the match's lineup tells it, as a saved order
 * does; the server also takes the id the match knows him by.
 */
export function listMarkOpponents(
  players: readonly FramePlayer[] | null | undefined,
  lineup?: readonly Record<string, unknown>[] | null,
): MatchMarkOpponent[] {
  const cardIds = new Map<number, number>();
  for (const record of lineup ?? []) {
    const id = toId(record?.userPlayerId);
    const cardId = toId(record?.playerId);
    if (id !== null && cardId !== null) cardIds.set(id, cardId);
  }
  const opponents: MatchMarkOpponent[] = [];
  for (const player of players ?? []) {
    const id = toId(player.id);
    if (id === null || toInstructionPositionGroup(player.position) === 'GK') continue;
    const playerId = cardIds.get(id) ?? id;
    const target =
      cleanMarkTarget({ by: 'player', playerId, position: player.position }) ?? ({ by: 'player', playerId } as const);
    opponents.push({ id, position: player.position, name: player.name, target });
  }
  return opponents;
}

/**
 * The opponent a player's man order points at now, or null: the one it names
 * when it names one of the opponents, else the one the server turned it into.
 */
export function resolveMarkedOpponentId(
  carried: ResolvedPlayerInstructions | null | undefined,
  opponents: readonly MatchMarkOpponent[],
): number | null {
  if (carried?.marking !== 'man' || !carried.markTarget) return null;
  if (carried.markTarget.by === 'player') {
    const key = markTargetKey(carried.markTarget);
    const named = opponents.find((opponent) => markTargetKey(opponent.target) === key);
    if (named) return named.id;
  }
  const resolved = toId(carried.markTargetId);
  return resolved !== null && opponents.some((opponent) => opponent.id === resolved) ? resolved : null;
}

/** IU6: the marker and target of every man order of the side that has a target on the pitch. */
export function listMarkingPairs(
  carried: Record<string, ResolvedPlayerInstructions> | null | undefined,
  ownPlayers: readonly FramePlayer[] | null | undefined,
  opponents: readonly MatchMarkOpponent[],
): MarkingPair[] {
  const pairs: MarkingPair[] = [];
  for (const player of ownPlayers ?? []) {
    const targetId = resolveMarkedOpponentId(carried?.[String(player.id)], opponents);
    if (targetId !== null) pairs.push({ markerId: String(player.id), targetId: String(targetId) });
  }
  return pairs;
}

/**
 * What a player carries after an order the server accepted, until the match
 * itself says so: the order as sent, with the opponent the server had already
 * found when the target is the same one.
 */
export function carriedAfterOrder(
  before: ResolvedPlayerInstructions | null | undefined,
  sent: PlayerInstructions | null,
): ResolvedPlayerInstructions | null {
  const instructions = cleanPlayerInstructions(sent);
  if (!instructions) return null;
  const sameTarget =
    before?.markTarget !== undefined &&
    instructions.markTarget !== undefined &&
    markTargetKey(before.markTarget) === markTargetKey(instructions.markTarget);
  return sameTarget && before?.markTargetId ? { ...instructions, markTargetId: before.markTargetId } : instructions;
}
