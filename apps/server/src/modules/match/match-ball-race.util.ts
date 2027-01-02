/**
 * The race to a ball nobody controls (logic.md 25.2, cases B1–B10).
 *
 * Every player on the pitch is considered, not only the intended receiver:
 * `arrival = reaction + max(0, distance - reach) / sprint speed`. The earliest
 * player of each team sprints to the ball, a second one goes for the second
 * ball, and a third joins in front of goal.
 */

import { OWN_BOX_DUEL_EDGE } from "./match-constants";
import { isInOwnPenaltyArea } from "./match-pitch.util";

export type RacePoint = { x: number; y: number };
export type RaceSide = "home" | "away";

export type RacePlayer = {
  id: number;
  side: RaceSide;
  isGoalkeeper: boolean;
  position: RacePoint;
  velocity: RacePoint;
  /** 0–100 attributes. */
  speed: number;
  stamina: number;
  tackle: number;
  /** logic.md 25.66 DE6; missing = his tackling. */
  aggression?: number;
  balance: number;
  /** Seconds before he can set off (on the ground, off balance…). */
  delay?: number;
};

export type RaceArrival = { player: RacePlayer; seconds: number; distance: number };

export type BallChaseRole = "first" | "second" | "third" | "keeper";

export type BallRacePlan = {
  point: RacePoint;
  /** Everybody, earliest first. */
  arrivals: RaceArrival[];
  chasers: Map<number, { role: BallChaseRole; target: RacePoint }>;
};

export const BALL_RACE_BALANCE = Object.freeze({
  /** A player plays the ball from this far away (pitch units). */
  reach: 2.4,
  /** Full sprint of a 100-speed player chasing the ball, units per second. */
  sprintSpeed: 20.4,
  /** Extra time when running away from the ball at full speed. */
  wrongWaySeconds: 0.25,
  /** The second chaser of a team goes when he is at most this much later. */
  secondChaserSeconds: 0.9,
  /** In front of goal a third player goes too. */
  goalZoneDepth: 25,
  goalZoneHalfWidth: 26,
  /** Time margin under which two opponents contest the ball evenly. */
  duelSeconds: 0.12,
  /** Chance that such a contest only knocks the ball loose again. */
  duelSpillChance: 0.22,
  /** The keeper comes out only when he beats every opponent by this much… */
  keeperMarginSeconds: 0.15,
  /** …and the ball is in (or right at the edge of) his area. */
  keeperDepth: 19,
  keeperHalfWidth: 27,
  /** Another player takes a pass when he is this much earlier than its receiver. */
  passStealSeconds: 0.35,
});

const GOAL_Y: Record<RaceSide, number> = { home: 96, away: 4 };

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function distanceBetween(left: RacePoint, right: RacePoint) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

/** Distance to the goal line a side defends, pitch units. */
export function getDepthFromOwnGoal(side: RaceSide, point: RacePoint) {
  return Math.abs(point.y - GOAL_Y[side]);
}

export function isInGoalZone(side: RaceSide, point: RacePoint) {
  return (
    getDepthFromOwnGoal(side, point) <= BALL_RACE_BALANCE.goalZoneDepth &&
    Math.abs(point.x - 50) <= BALL_RACE_BALANCE.goalZoneHalfWidth
  );
}

export function getRaceSprintSpeed(player: Pick<RacePlayer, "speed" | "stamina">) {
  return (
    BALL_RACE_BALANCE.sprintSpeed *
    clamp(player.speed / 100, 0.78, 1.12) *
    clamp(player.stamina / 100, 0.72, 1.05)
  );
}

export function estimateArrivalSeconds(player: RacePlayer, point: RacePoint) {
  const gap = distanceBetween(player.position, point);
  const run = Math.max(0, gap - BALL_RACE_BALANCE.reach);
  const sprint = getRaceSprintSpeed(player);
  const toBall =
    gap > 0.01
      ? {
          x: (point.x - player.position.x) / gap,
          y: (point.y - player.position.y) / gap,
        }
      : { x: 0, y: 0 };
  const closing = player.velocity.x * toBall.x + player.velocity.y * toBall.y;
  const wrongWay =
    run > 0 ? clamp(-closing / sprint, 0, 1) * BALL_RACE_BALANCE.wrongWaySeconds : 0;
  return (player.delay ?? 0) + wrongWay + run / sprint;
}

export function rankArrivals(players: RacePlayer[], point: RacePoint): RaceArrival[] {
  return players
    .map((player) => ({
      player,
      seconds: estimateArrivalSeconds(player, point),
      distance: distanceBetween(player.position, point),
    }))
    .sort((left, right) => left.seconds - right.seconds || left.player.id - right.player.id);
}

function canKeeperGo(arrival: RaceArrival, arrivals: RaceArrival[], point: RacePoint) {
  const { player } = arrival;
  const balance = BALL_RACE_BALANCE;
  if (getDepthFromOwnGoal(player.side, point) > balance.keeperDepth) return false;
  if (Math.abs(point.x - 50) > balance.keeperHalfWidth) return false;
  const firstOpponent = arrivals.find((item) => item.player.side !== player.side);
  return !firstOpponent || arrival.seconds + balance.keeperMarginSeconds <= firstOpponent.seconds;
}

/** logic.md 25.54 VC4: a ball loose in a penalty area: its defenders are a touch earlier. */
function favourBoxDefenders(arrivals: RaceArrival[], point: RacePoint): RaceArrival[] {
  const isDefending = (item: RaceArrival) =>
    !item.player.isGoalkeeper && isInOwnPenaltyArea(item.player.side, point);
  if (!arrivals.some(isDefending)) return arrivals;
  return arrivals
    .map((item) =>
      isDefending(item)
        ? { ...item, seconds: Math.max(0, item.seconds - OWN_BOX_DUEL_EDGE.raceSeconds) }
        : item,
    )
    .sort((left, right) => left.seconds - right.seconds || left.player.id - right.player.id);
}

/**
 * B1–B3 and B6: who goes for the ball. Everybody else keeps his normal job.
 * `excludeIds` are players with another order this frame (a diving keeper…).
 */
export function planBallRace(input: {
  players: RacePlayer[];
  point: RacePoint;
  excludeIds?: ReadonlySet<number>;
}): BallRacePlan {
  const balance = BALL_RACE_BALANCE;
  const { point } = input;
  const arrivals = rankArrivals(
    input.players.filter((player) => !input.excludeIds?.has(player.id)),
    point,
  );
  const chasers: BallRacePlan["chasers"] = new Map();

  (["home", "away"] as const).forEach((side) => {
    const team = arrivals.filter((item) => item.player.side === side);
    const keeper = team.find((item) => item.player.isGoalkeeper);
    const keeperGoes = Boolean(keeper && canKeeperGo(keeper, arrivals, point));
    if (keeper && keeperGoes) {
      chasers.set(keeper.player.id, { role: "keeper", target: { ...point } });
    }

    const outfield = team.filter((item) => !item.player.isGoalkeeper);
    const [first, second, third] = outfield;
    if (!first) return;
    chasers.set(first.player.id, { role: "first", target: { ...point } });

    // Goal-side of the ball for the defending team, the rebound side for the
    // attackers: never on top of the team-mate who is already going.
    const towardOwnGoal = Math.sign(GOAL_Y[side] - 50);
    const inOwnGoalZone = isInGoalZone(side, point);
    const inTargetGoalZone = isInGoalZone(side === "home" ? "away" : "home", point);
    const goalZone = inOwnGoalZone || inTargetGoalZone;

    if (second && (goalZone || second.seconds - first.seconds <= balance.secondChaserSeconds)) {
      const offset = second.player.position.x <= point.x ? -2.4 : 2.4;
      chasers.set(second.player.id, {
        role: "second",
        target: {
          x: clamp(point.x + offset, 5, 95),
          y: clamp(point.y + towardOwnGoal * 2.6, 5, 95),
        },
      });
    }

    if (third && goalZone) {
      const ownGoalY = GOAL_Y[side];
      const targetGoalY = GOAL_Y[side === "home" ? "away" : "home"];
      chasers.set(third.player.id, {
        role: "third",
        target: inOwnGoalZone
          ? // Cover the goal: between the ball and the middle of the goal.
            {
              x: clamp(point.x + (50 - point.x) * 0.5, 5, 95),
              y: clamp(point.y + (ownGoalY - point.y) * 0.5, 5, 95),
            }
          : // Attack the rebound: in front of goal, on the other side of the ball.
            {
              x: clamp(50 + (50 - point.x) * 0.35, 32, 68),
              y: clamp(
                targetGoalY + Math.sign(50 - targetGoalY) * 8,
                5,
                95,
              ),
            },
      });
    }
  });

  return { point, arrivals, chasers };
}

export type RaceOutcome =
  | { kind: "none"; winner: null; loser: null }
  | { kind: "clear" | "duel"; winner: RacePlayer; loser: RacePlayer | null }
  | { kind: "spill"; winner: null; loser: null; contesters: [RacePlayer, RacePlayer] };

function duelStrength(player: RacePlayer) {
  // logic.md 25.66 DE6: and by how much he wants it.
  return (
    player.tackle * 0.2 +
    (player.aggression ?? player.tackle) * 0.2 +
    player.balance * 0.4 +
    player.stamina * 0.2
  );
}

/**
 * B7–B9. `windowSeconds` is the time the next frame covers: a player who needs
 * longer has not got there yet and the ball keeps rolling. `favouriteId` is the
 * receiver a pass was meant for: he expects the ball, so an opponent has to be
 * clearly earlier to take it off him.
 */
export function resolveBallRace(input: {
  arrivals: RaceArrival[];
  point: RacePoint;
  windowSeconds: number;
  favouriteId?: number | null;
  favouriteSeconds?: number;
  random: () => number;
}): RaceOutcome {
  const balance = BALL_RACE_BALANCE;
  const contenders = favourBoxDefenders(
    input.arrivals.filter(
      (item) => !item.player.isGoalkeeper || canKeeperGo(item, input.arrivals, input.point),
    ),
    input.point,
  );
  const first = contenders[0];
  if (!first || first.seconds > input.windowSeconds) {
    return { kind: "none", winner: null, loser: null };
  }

  const favourite =
    input.favouriteId != null
      ? contenders.find((item) => item.player.id === input.favouriteId)
      : undefined;
  if (
    favourite &&
    favourite.seconds <= input.windowSeconds &&
    favourite.seconds - first.seconds <= (input.favouriteSeconds ?? 0.2)
  ) {
    const challenger = contenders.find((item) => item.player.side !== favourite.player.side);
    return { kind: "clear", winner: favourite.player, loser: challenger?.player ?? null };
  }

  const rival = contenders.find((item) => item.player.side !== first.player.side);
  if (
    !rival ||
    first.player.isGoalkeeper ||
    rival.player.isGoalkeeper ||
    rival.seconds - first.seconds > balance.duelSeconds
  ) {
    return { kind: "clear", winner: first.player, loser: rival?.player ?? null };
  }

  if (input.random() < balance.duelSpillChance) {
    return { kind: "spill", winner: null, loser: null, contesters: [first.player, rival.player] };
  }
  const chance = clamp(
    0.5 +
      (duelStrength(first.player) - duelStrength(rival.player)) / 160 +
      (rival.seconds - first.seconds),
    0.2,
    0.8,
  );
  return input.random() < chance
    ? { kind: "duel", winner: first.player, loser: rival.player }
    : { kind: "duel", winner: rival.player, loser: first.player };
}

/**
 * P7: the player of the passing team who takes the ball instead of the man it
 * was meant for, because he gets to the landing point clearly earlier. Returns
 * null while the receiver is in time (`flightSeconds`).
 */
export function findEarlierTeammate(input: {
  arrivals: RaceArrival[];
  receiverId: number;
  passerId: number;
  side: RaceSide;
  flightSeconds: number;
  isEligible?: (playerId: number) => boolean;
}): RacePlayer | null {
  const receiver = input.arrivals.find((item) => item.player.id === input.receiverId);
  if (!receiver || receiver.seconds <= input.flightSeconds + 0.1) return null;
  const earlier = input.arrivals.find(
    (item) =>
      item.player.side === input.side &&
      !item.player.isGoalkeeper &&
      item.player.id !== input.receiverId &&
      item.player.id !== input.passerId &&
      (input.isEligible?.(item.player.id) ?? true),
  );
  return earlier && earlier.seconds + BALL_RACE_BALANCE.passStealSeconds <= receiver.seconds
    ? earlier.player
    : null;
}
