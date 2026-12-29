/**
 * logic.md 25.52: the advantage rule. A foul in a duel is not whistled when the
 * fouled side still has the ball and is better off playing on. If nothing comes
 * of it within a few seconds the referee goes back to the foul; its card is
 * shown then, or when the ball is next dead.
 *
 * Both questions (does he keep the ball, is it worth more than the free kick)
 * are chances. The state is a small plain object on the snapshot, so a match
 * goes on the same from any stored frame.
 */
import { EMatchEvent } from "./enums";
import { isOutOfPlayBall } from "./match-ball.util";
import { DOGSO_BALANCE } from "./match-dogso.util";
import { FOUL_CONTACT_BALANCE } from "./match-foul-contact.util";
import {
  distanceToAttackingGoal,
  getPlayerPosition,
  isPenaltyFoul,
  normalizeRole,
  pitchDistanceMeters,
} from "./match-geometry.util";
import { createDeterministicSkillRandom } from "./match-random.util";
import type { TrajectoryPoint } from "./match-skills.util";
import type {
  InternalLineupPlayer,
  MatchAdvantage,
  MatchAdvantageNotice,
  MatchSnapshot,
  PositionState,
  Side,
} from "./match-types";

/** How the man was fouled: what he can still do with the ball depends on it. */
export type FoulSituation =
  | "after_beaten"
  | "tackle"
  | "release"
  | "first_touch"
  | "fifty_fifty"
  | "aerial";

export const ADVANTAGE_BALANCE = Object.freeze({
  /** LT1: he stays up and keeps the ball this often at average ratings. */
  keep: Object.freeze({
    after_beaten: 0.72,
    release: 0.55,
    tackle: 0.5,
    first_touch: 0.42,
    fifty_fifty: 0.36,
    aerial: 0.3,
  }) as Readonly<Record<FoulSituation, number>>,
  /** LT1: per (balance − 70) / 100 and (dribbling − 70) / 100. */
  keepBalance: 0.6,
  keepDribbling: 0.25,
  /** LT1: a sliding tackle or a pull takes him down more often. */
  keepSliding: 0.12,
  keepPulled: 0.12,
  keepMin: 0.08,
  keepMax: 0.88,
  /** LT1: a team-mate takes it over within this distance, this much nearer than any opponent (metres). */
  mateReachMeters: 8,
  mateLeadMeters: 1.5,
  /** LT2: share of the way to the other goal line from which playing on starts to pay, and pays in full. */
  territoryFrom: 0.3,
  territoryFull: 0.68,
  /** LT2: what the position is worth: base, men ahead, room ahead. */
  worthBase: 0.15,
  worthNumbers: 0.18,
  worthSpace: 0.32,
  /** LT2: room ahead counts from / in full at (metres), inside this width either side. */
  spaceFromMeters: 3,
  spaceFullMeters: 13,
  spaceHalfWidthMeters: 12,
  /** LT2: a free kick this close to goal and to the middle has a price of its own (metres). */
  freeKickMeters: 30,
  freeKickHalfWidthMeters: 18,
  freeKickPrice: 0.2,
  worthMax: 0.95,
  /** LT5: the referee goes back to the foul when the ball is lost within this time. */
  windowMs: 4_000,
});

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** LT1: chance that the fouled man stays on his feet with the ball. */
export function getKeepBallChance(input: {
  situation: FoulSituation;
  balance: number;
  dribbling: number;
  sliding?: boolean;
  pulled?: boolean;
}): number {
  const rule = ADVANTAGE_BALANCE;
  const chance =
    rule.keep[input.situation] +
    (rule.keepBalance * (input.balance - 70)) / 100 +
    (rule.keepDribbling * (input.dribbling - 70)) / 100 -
    (input.sliding ? rule.keepSliding : 0) -
    (input.pulled ? rule.keepPulled : 0);
  return Math.min(rule.keepMax, Math.max(rule.keepMin, chance));
}

/** LT2: how much better than the free kick playing on is (0–0.95): the referee's chance to wave it on. */
export function getAdvantageWorth(input: {
  side: Side;
  ball: TrajectoryPoint;
  /** Positions without the offender, who is on the ground. */
  mates: TrajectoryPoint[];
  outfieldOpponents: TrajectoryPoint[];
  /** logic.md 16.3 DG1. */
  clarity?: number;
}): number {
  const rule = ADVANTAGE_BALANCE;
  const depthOf = (point: TrajectoryPoint) =>
    (input.side === "home" ? 96 - point.y : point.y - 4) / 92;
  const depth = depthOf(input.ball);
  const share = clamp01((depth - rule.territoryFrom) / (rule.territoryFull - rule.territoryFrom));
  const territory = share * share * (3 - 2 * share);
  const isAhead = (point: TrajectoryPoint) => depthOf(point) > depth + 0.005;
  const opponentsAhead = input.outfieldOpponents.filter(isAhead);
  const numbers = clamp01((input.mates.filter(isAhead).length + 1 - opponentsAhead.length + 3) / 4);
  const nearest = opponentsAhead
    .filter((point) => Math.abs(point.x - input.ball.x) * 0.68 <= rule.spaceHalfWidthMeters)
    .reduce((least, point) => Math.min(least, pitchDistanceMeters(input.ball, point)), 99);
  const space = clamp01(
    (nearest - rule.spaceFromMeters) / (rule.spaceFullMeters - rule.spaceFromMeters),
  );
  const clarity = clamp01(input.clarity ?? 0);
  const nearGoal =
    distanceToAttackingGoal(input.side, input.ball) <= rule.freeKickMeters &&
    Math.abs(input.ball.x - 50) * 0.68 <= rule.freeKickHalfWidthMeters;
  const worth =
    territory * (rule.worthBase + rule.worthNumbers * numbers + rule.worthSpace * space) -
    (nearGoal && clarity < DOGSO_BALANCE.clearFrom ? rule.freeKickPrice : 0);
  return Math.min(
    rule.worthMax,
    Math.max(0, worth, clarity >= DOGSO_BALANCE.promisingFrom ? clarity : 0),
  );
}

/**
 * LT1–LT3: whether this foul is played on, and who goes on with the ball: the
 * fouled man himself or a team-mate it runs to. Null: the whistle goes.
 */
export function judgeAdvantage(input: {
  /** The state of the frame before: one advantage at a time. */
  running: MatchAdvantage | null | undefined;
  situation: FoulSituation;
  offender: InternalLineupPlayer;
  fouled: InternalLineupPlayer;
  /** The card of the foul (already decided). */
  card: "yellow" | "red" | null;
  spot: TrajectoryPoint;
  players: InternalLineupPlayer[];
  positionState: PositionState;
  clarity?: number;
  sliding?: boolean;
  pulled?: boolean;
  nextTick: number;
}): { state: MatchAdvantage; holder: InternalLineupPlayer } | null {
  const { offender, fouled, spot } = input;
  const rule = ADVANTAGE_BALANCE;
  const side = fouled.side;
  const clarity = input.clarity ?? 0;
  if (input.running || normalizeRole(fouled.role) === "GK") return null;
  if (isPenaltyFoul(side, spot)) return null;
  if (input.card === "red" && clarity < DOGSO_BALANCE.clearFrom) return null;

  const random = createDeterministicSkillRandom(
    input.nextTick * 59 + 41,
    offender.userPlayerId * 11 + fouled.userPlayerId,
  );
  const [keepRoll, worthRoll] = [random(), random()];
  const others = input.players
    .filter(
      (player) =>
        player.userPlayerId !== offender.userPlayerId &&
        player.userPlayerId !== fouled.userPlayerId,
    )
    .map((player) => ({ player, at: getPlayerPosition(input.positionState, player) }));
  const mates = others.filter(
    ({ player }) => player.side === side && normalizeRole(player.role) !== "GK",
  );
  const opponents = others.filter(({ player }) => player.side !== side);

  const keeps =
    keepRoll <
    getKeepBallChance({
      situation: input.situation,
      balance: fouled.raw.stats.balance,
      dribbling: fouled.raw.stats.dribbling,
      sliding: input.sliding,
      pulled: input.pulled,
    });
  const holder = keeps ? fouled : findMateAtBall(spot, mates, opponents);
  if (!holder || (input.card === "red" && !keeps)) return null;

  const worth = getAdvantageWorth({
    side,
    ball: spot,
    mates: mates
      .filter(({ player }) => player.userPlayerId !== holder.userPlayerId)
      .map(({ at }) => at),
    outfieldOpponents: opponents
      .filter(({ player }) => normalizeRole(player.role) !== "GK")
      .map(({ at }) => at),
    // The chance was his; it does not go over to a team-mate.
    clarity: keeps ? clarity : 0,
  });
  if (worthRoll >= worth) return null;

  return {
    holder,
    state: {
      status: "running",
      side,
      spot: { x: spot.x, y: spot.y },
      offenderPlayerId: offender.userPlayerId,
      fouledPlayerId: fouled.userPlayerId,
      card: input.card,
      elapsedMs: 0,
    },
  };
}

/** LT1: the team-mate the ball can run to, clearly nearer to it than any opponent. */
function findMateAtBall(
  spot: TrajectoryPoint,
  mates: { player: InternalLineupPlayer; at: TrajectoryPoint }[],
  opponents: { at: TrajectoryPoint }[],
): InternalLineupPlayer | null {
  const rule = ADVANTAGE_BALANCE;
  const nearest = mates
    .map(({ player, at }) => ({ player, meters: pitchDistanceMeters(spot, at) }))
    .sort((left, right) => left.meters - right.meters)[0];
  if (!nearest || nearest.meters > rule.mateReachMeters) return null;
  const isFree = opponents.every(
    ({ at }) => pitchDistanceMeters(spot, at) >= nearest.meters + rule.mateLeadMeters,
  );
  return isFree ? nearest.player : null;
}

/** LT4: this frame plays the advantage; the app announces it. */
export function beginAdvantage(
  snapshot: MatchSnapshot,
  state: MatchAdvantage,
  /** logic.md 25.55 FT5: the share of the frame after which the two run into each other. */
  contactShare: number = FOUL_CONTACT_BALANCE.playOnShare,
) {
  snapshot.advantage = state;
  snapshot.highlight.advantage = toNotice("play_on", state, null);
  snapshot.highlight.contactAtMs = Math.round(snapshot.durationMs * contactShare);
}

export function toNotice(
  kind: MatchAdvantageNotice["kind"],
  state: MatchAdvantage,
  card: "yellow" | "red" | null,
): MatchAdvantageNotice {
  return {
    kind,
    offenderPlayerId: state.offenderPlayerId,
    fouledPlayerId: state.fouledPlayerId,
    card,
  };
}

/** Law 12: an offence that was played on is a caution; the second one is a sending-off. */
export function getLateCard(current: "yellow" | "red" | null | undefined): "yellow" | "red" {
  return current === "yellow" || current === "red" ? "red" : "yellow";
}

/** LT5–LT6: carries the advantage from the frame before into the new one. */
export function advanceAdvantage(latest: MatchSnapshot | null, next: MatchSnapshot) {
  const begun = next.advantage;
  if (begun) {
    // It started in this very frame: a pass played under the foul may be cut out in it.
    if (begun.status === "running" && isBallLost(next, begun.side)) {
      next.advantage = { ...begun, status: "lost" };
    }
    return;
  }
  const before = latest?.advantage;
  if (!before || before.status === "called_back") return;

  let status = before.status;
  const elapsedMs = before.elapsedMs + next.durationMs;
  if (status === "lost") {
    // The whistle did not come (the half ended, a man went off): it is over.
    status = "over";
  } else if (status === "running") {
    if (isShotBy(next, before.side)) status = "over";
    else if (elapsedMs > ADVANTAGE_BALANCE.windowMs) status = "over";
    else if (isBallLost(next, before.side)) status = "lost";
  }

  if (status !== "lost" && isDeadBall(next)) {
    showLateCard(next, before);
    return;
  }
  if (status === "over" && !before.card) return;
  next.advantage = { ...before, status, elapsedMs };
}

function showLateCard(snapshot: MatchSnapshot, state: MatchAdvantage) {
  if (!state.card) return;
  const offender = [...snapshot.homePlayers, ...snapshot.awayPlayers].find(
    (player) => player.userPlayerId === state.offenderPlayerId,
  );
  if (!offender || offender.card === "red") return;
  const card = getLateCard(offender.card);
  offender.card = card;
  snapshot.highlight.advantage = toNotice("late_card", state, card);
}

function isShotBy(snapshot: MatchSnapshot, side: Side) {
  const event = snapshot.highlight.event;
  return (
    snapshot.highlight.teamSide === side &&
    (event === EMatchEvent.SHOOT ||
      event === EMatchEvent.GOALKEEPER_SAVE ||
      event === EMatchEvent.BLOCK ||
      event === EMatchEvent.GOAL)
  );
}

/** LT5: the other side has it, cleared it, or our side put it out (or was offside). */
function isBallLost(snapshot: MatchSnapshot, side: Side) {
  const { ball } = snapshot;
  if (isOutOfPlayBall(ball) && ball.ownerPlayerId == null) return ball.lastTouchSide === side;
  if (ball.loose) return ball.loose.source === "clearance" && ball.loose.side !== side;
  return snapshot.possession !== side;
}

/** LT6: frames in which the ball is dead and the referee can show a card. The goal itself is not disturbed. */
const DEAD_BALL_EVENTS: ReadonlySet<EMatchEvent> = new Set([
  EMatchEvent.FIRST_HALF_STOPPAGE,
  EMatchEvent.FIRST_HALF_END,
  EMatchEvent.HALF_TIME_TUNNEL,
  EMatchEvent.SECOND_HALF_STOPPAGE,
  EMatchEvent.SECOND_HALF_END,
  EMatchEvent.MATCH_END,
  EMatchEvent.OFFSIDE,
  EMatchEvent.FOUL,
  EMatchEvent.FREE_KICK,
  EMatchEvent.PENALTY,
  EMatchEvent.THROW_IN,
  EMatchEvent.CORNER_KICK,
  EMatchEvent.GOAL_KICK,
  EMatchEvent.GOAL_RESET,
]);

function isDeadBall(snapshot: MatchSnapshot) {
  const event = snapshot.highlight.event;
  return event != null && DEAD_BALL_EVENTS.has(event);
}
