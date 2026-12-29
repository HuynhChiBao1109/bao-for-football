/**
 * logic.md 25.47: rotation. Two players whose spots lie closer to each other
 * than to themselves swap jobs for a while instead of running past each other:
 * the winger who came inside stays there and the forward goes wide, a midfielder
 * who broke forward is replaced by the one behind him. Only while the team has
 * the ball: without it everybody defends his own zone.
 */
import { metersBetween } from "./match-pitch.util";
import { toMatchRole, type MatchRole } from "./match-roles.util";

type Point = { x: number; y: number };

export type PositionRotation = {
  firstId: number;
  secondId: number;
  startedAtTick: number;
  expiresAtTick: number;
};

export const ROTATION_BALANCE = Object.freeze({
  /** RO1: they stand this close to each other (metres). */
  maxApartMeters: 24,
  /** RO1: the swap must save the two of them this much running (metres). */
  minSavedMeters: 4,
  fullSavedMeters: 16,
  /** RO2: chance per decision when both would save a full run. */
  chanceBase: 0.2,
  chanceRead: 0.4,
  /** RO3: how long they stay swapped (frames). */
  durationTicks: 14,
});

/** RO1: roles that can do each other's job for a while. */
const PAIRS: readonly (readonly [MatchRole, MatchRole])[] = [
  ["W", "ST"],
  ["W", "AM"],
  ["ST", "AM"],
  ["CM", "AM"],
  ["CM", "DM"],
  ["CM", "W"],
  ["FB", "W"],
];

export type RotationPlayer = {
  id: number;
  role: string;
  position: Point;
  /** 0–1. */
  read: number;
};

const canSwap = (left: string, right: string) => {
  const a = toMatchRole(left);
  const b = toMatchRole(right);
  return PAIRS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
};

/** RO1–RO2: the pair that swaps now, or null. */
export function findRotation(input: {
  tick: number;
  players: RotationPlayer[];
  /** Where the structure sends each player. */
  spotOf: (playerId: number) => Point | null;
  excludedIds: ReadonlySet<number>;
  /** logic.md 25.48 TR4: how much the team's idea calls for it. */
  teamWeight?: number;
  random: () => number;
}): PositionRotation | null {
  const balance = ROTATION_BALANCE;
  let best: { first: RotationPlayer; second: RotationPlayer; saved: number } | null = null;
  const players = input.players.filter((player) => !input.excludedIds.has(player.id));
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const [first, second] = [players[i], players[j]];
      if (!canSwap(first.role, second.role)) continue;
      if (metersBetween(first.position, second.position) > balance.maxApartMeters) continue;
      const firstSpot = input.spotOf(first.id);
      const secondSpot = input.spotOf(second.id);
      if (!firstSpot || !secondSpot) continue;
      const saved =
        metersBetween(first.position, firstSpot) +
        metersBetween(second.position, secondSpot) -
        metersBetween(first.position, secondSpot) -
        metersBetween(second.position, firstSpot);
      if (saved >= balance.minSavedMeters && (!best || saved > best.saved)) {
        best = { first, second, saved };
      }
    }
  }
  if (!best) return null;
  const read = (best.first.read + best.second.read) / 2;
  const chance =
    (balance.chanceBase + balance.chanceRead * read) *
    Math.min(1, best.saved / balance.fullSavedMeters) *
    (input.teamWeight ?? 1);
  if (input.random() >= chance) return null;
  return {
    firstId: best.first.id,
    secondId: best.second.id,
    startedAtTick: input.tick,
    expiresAtTick: input.tick + balance.durationTicks,
  };
}

/** RO3: the team as the structure sees it: the two carry each other's role and place. */
export function applyRotation<T extends { id: number; role: string; formationAnchor?: Point }>(
  players: T[],
  rotation: PositionRotation | null | undefined,
): T[] {
  if (!rotation) return players;
  const first = players.find((player) => player.id === rotation.firstId);
  const second = players.find((player) => player.id === rotation.secondId);
  if (!first || !second) return players;
  return players.map((player) =>
    player === first
      ? { ...first, role: second.role, formationAnchor: second.formationAnchor }
      : player === second
        ? { ...second, role: first.role, formationAnchor: first.formationAnchor }
        : player,
  );
}
