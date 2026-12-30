/**
 * logic.md 25.57 TC1–TC7: a lofted ball is played in the air. Whoever stands
 * under it when it comes down goes up for it at head height; when both sides
 * are there they always jump together. Settled on the frame of the flight, so
 * the app draws the jump and the next frame plays the very same duel.
 */
import { EMatchEvent } from "./enums";
import { metersBetween } from "./match-ball-flight.util";
import { clamp, distance } from "./match-geometry.util";
import type { TrajectoryPoint } from "./match-skills.util";
import type { MatchSnapshot, Side } from "./match-types";

export const AERIAL_MEET_BALANCE = Object.freeze({
  /** TC1: height at which two men who jump meet the ball (metres). */
  headHeight: 2.2,
  /** TC5: height at which a man on his own takes it on the chest (metres). */
  chestHeight: 1.1,
  /** TC3: this close to where it comes down (metres) he is under it. */
  underMeters: 1.8,
  /** TC6: a corner hangs longer and everybody goes: they come from further. */
  cornerUnderMeters: 3.5,
  /** TC6: men who go up on each side for a corner; one each in open play. */
  cornerPerSide: 2,
  /** TC2: they jump on either side of the ball, this far from it (metres). */
  standMeters: 1,
  /** TC2: nobody gets there faster than this (metres per second). */
  maxRunSpeed: 8.5,
});

export type AerialMeet = {
  /** Who jumps, both sides; empty when he takes it down on his own. */
  playerIds: number[];
  /** Metres above the grass at the end of the flight. */
  height: number;
};

type Man = MatchSnapshot["homePlayers"][number];

const X_METERS = 0.68;
const Y_METERS = 1.05;

export function isCornerDeliverySnapshot(snapshot: MatchSnapshot) {
  return (
    snapshot.highlight?.event === EMatchEvent.PASS &&
    snapshot.highlight.label.toLowerCase().includes("phat goc")
  );
}

/** The men of one side under the ball, nearest first (`firstId` before all others). */
export function getMenUnderBall(input: {
  players: Man[];
  landing: TrajectoryPoint;
  underMeters: number;
  limit: number;
  firstId?: number | null;
}): Man[] {
  return input.players
    .filter((player) => player.role !== "GK")
    .map((player) => ({ player, gap: metersBetween(player, input.landing) }))
    .filter((item) => item.gap <= input.underMeters)
    .sort(
      (left, right) =>
        Number(right.player.userPlayerId === input.firstId) -
          Number(left.player.userPlayerId === input.firstId) ||
        left.gap - right.gap ||
        left.player.userPlayerId - right.player.userPlayerId,
    )
    .slice(0, input.limit)
    .map((item) => item.player);
}

/**
 * TC2: where the jumpers go up: spread round the ball, each as near to the way
 * he came as the others leave room, so that the shirts do not cover each other.
 */
export function getJumpSpots(men: TrajectoryPoint[], landing: TrajectoryPoint): TrajectoryPoint[] {
  const { standMeters } = AERIAL_MEET_BALANCE;
  const apart = (Math.PI * 2) / Math.max(2, men.length);
  const first = men[0];
  const start = first
    ? Math.atan2((first.y - landing.y) * Y_METERS, (first.x - landing.x) * X_METERS)
    : 0;
  const free = men.slice(1).map((_, index) => start + apart * (index + 1));
  const angles = men.map((man, index) => {
    if (index === 0) return start;
    const own = Math.atan2((man.y - landing.y) * Y_METERS, (man.x - landing.x) * X_METERS);
    const off = (angle: number) => Math.abs(Math.atan2(Math.sin(angle - own), Math.cos(angle - own)));
    let best = 0;
    free.forEach((angle, at) => {
      if (off(angle) < off(free[best]) - 1e-9) best = at;
    });
    return free.splice(best, 1)[0];
  });
  return angles.map((angle) => ({
    x: clamp(landing.x + (Math.cos(angle) * standMeters) / X_METERS, 1, 99),
    y: clamp(landing.y + (Math.sin(angle) * standMeters) / Y_METERS, 1, 99),
  }));
}

/**
 * Works out who goes up for the ball this frame sends in the air, writes it
 * into the frame and brings them under the ball. The distances they had are
 * kept for the duel: who was nearer still has the better of it.
 */
export function settleAerialMeet(previous: MatchSnapshot | null, snapshot: MatchSnapshot): void {
  const balance = AERIAL_MEET_BALANCE;
  const loose = snapshot.ball.loose;
  if (!loose || snapshot.ball.ownerPlayerId != null) return;
  const isCorner = isCornerDeliverySnapshot(snapshot);
  if (!isCorner && !loose.aerialDrop) return;
  const side: Side = loose.side;
  const landing = { x: snapshot.ball.x, y: snapshot.ball.y };
  const receiverId = Number(snapshot.highlight.secondaryPlayerId) || null;
  const own = side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
  const others = side === "home" ? snapshot.awayPlayers : snapshot.homePlayers;
  const underMeters = isCorner ? balance.cornerUnderMeters : balance.underMeters;
  const limit = isCorner ? balance.cornerPerSide : 1;
  const receiver = own.find((player) => player.userPlayerId === receiverId);
  // The ball is his: a team-mate goes up only beside him, never in his place.
  if (!receiver || metersBetween(receiver, landing) > underMeters) return;
  const mates = getMenUnderBall({ players: own, landing, underMeters, limit, firstId: receiverId });
  const rivals = getMenUnderBall({ players: others, landing, underMeters, limit });
  if (!rivals.length) {
    snapshot.highlight.aerial = { playerIds: [], height: balance.chestHeight };
    return;
  }
  // Those in the duel first: they stand opposite each other.
  const jumpers = [mates[0], rivals[0], ...mates.slice(1), ...rivals.slice(1)];
  loose.aerialGaps = Object.fromEntries(
    jumpers.map((player) => [
      String(player.userPlayerId),
      Number(distance(player, landing).toFixed(3)),
    ]),
  );
  snapshot.highlight.aerial = {
    playerIds: jumpers.map((player) => player.userPlayerId),
    height: balance.headHeight,
  };
  const spots = getJumpSpots(jumpers, landing);
  const before = previous ? [...previous.homePlayers, ...previous.awayPlayers] : [];
  const reach = (balance.maxRunSpeed * snapshot.durationMs) / 1000;
  jumpers.forEach((player, index) => {
    const from = before.find((item) => item.userPlayerId === player.userPlayerId);
    const spot = spots[index];
    if (from && metersBetween(from, spot) > reach) return;
    player.x = Number(spot.x.toFixed(2));
    player.y = Number(spot.y.toFixed(2));
    if (player.move) {
      player.move.toX = player.x;
      player.move.toY = player.y;
    }
  });
}

/** TC3: how far (pitch units) he was from the ball before he went up; null: he did not. */
export function getJumpGap(snapshot: MatchSnapshot, playerId: number): number | null {
  const gap = snapshot.ball.loose?.aerialGaps?.[String(playerId)];
  return gap == null ? null : Number(gap);
}

/** What an attacker who wins a corner in the air does with his head (TC7). */
export const HEADER_INTENT_BALANCE = Object.freeze({
  /** Every header at goal has at least this chance of being headed on instead… */
  passBase: 0.06,
  /** …more from far out (metres to the goal: none, and all of it)… */
  passNearMeters: 9,
  passFarMeters: 17,
  passFar: 0.3,
  /** …more from a narrow angle, and for one who reads the game. */
  passNarrow: 0.3,
  passAwareness: 0.25,
  passMax: 0.6,
  /** A team-mate this far away (metres) can be found with a header… */
  mateMinMeters: 3,
  mateMaxMeters: 13,
  /** …if no opponent is this close to him. */
  mateFreeMeters: 2.5,
  /** Further out than this (metres) nobody heads it at goal. */
  shotMaxMeters: 15,
});

/** TC7: chance that he heads it on to a free team-mate rather than at goal. */
export function getHeaderPassChance(input: {
  goalMeters: number;
  /** 0 (byline) – 1 (straight in front). */
  angleScore: number;
  attackAwareness: number;
}): number {
  const balance = HEADER_INTENT_BALANCE;
  const far = clamp(
    (input.goalMeters - balance.passNearMeters) / (balance.passFarMeters - balance.passNearMeters),
    0,
    1,
  );
  return clamp(
    balance.passBase +
      balance.passFar * far +
      balance.passNarrow * (1 - clamp(input.angleScore, 0, 1)) +
      (balance.passAwareness * (input.attackAwareness - 70)) / 100,
    0,
    balance.passMax,
  );
}

/** He would be offside: past the ball with fewer than two opponents between him and the goal line. */
function isAheadOfPlay(
  at: TrajectoryPoint,
  input: { from: TrajectoryPoint; goal: TrajectoryPoint; offsideFrom?: TrajectoryPoint[] },
): boolean {
  if (!input.offsideFrom) return false;
  const depth = (point: TrajectoryPoint) => Math.abs(point.y - input.goal.y);
  if (depth(at) >= depth(input.from) || depth(at) >= 48) return false;
  return input.offsideFrom.filter((opponent) => depth(opponent) <= depth(at)).length < 2;
}

/** TC7: the free team-mate a header can find, the one nearest to the goal first; null: nobody. */
export function findHeaderMate<T extends { id: number; position: TrajectoryPoint }>(input: {
  from: TrajectoryPoint;
  mates: T[];
  opponents: TrajectoryPoint[];
  goal: TrajectoryPoint;
  /** Where every opponent is, keeper included, when offside counts. */
  offsideFrom?: TrajectoryPoint[];
}): T | null {
  const balance = HEADER_INTENT_BALANCE;
  return (
    input.mates
      .filter((mate) => {
        const gap = metersBetween(mate.position, input.from);
        return (
          !isAheadOfPlay(mate.position, input) &&
          gap >= balance.mateMinMeters &&
          gap <= balance.mateMaxMeters &&
          input.opponents.every(
            (opponent) => metersBetween(opponent, mate.position) >= balance.mateFreeMeters,
          )
        );
      })
      .sort(
        (left, right) =>
          metersBetween(left.position, input.goal) - metersBetween(right.position, input.goal) ||
          left.id - right.id,
      )[0] ?? null
  );
}
