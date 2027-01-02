/**
 * logic.md 30 (BL1–BL3): who, beyond the one designated presser, may challenge
 * the player on the ball. Everything here is a chance scaled by attributes;
 * what a challenge leads to (won, loose ball, foul, beaten) stays with the
 * tackle model (logic.md 25.22).
 */
import {
  applyAggressionRisk,
  getPlayerAggression,
  getPlayerEngagementShare,
} from "./match-engagement.util";
import { resolveDefenseAwareness } from "src/modules/player/player-stats.util";
import type { TrajectoryPoint } from "./match-skills.util";
import type { InternalLineupPlayer, PositionState } from "./match-types";
import {
  FOUL_RATE,
  OWN_BOX_DUEL_EDGE,
  PITCH_LENGTH_METERS,
  PITCH_WIDTH_METERS,
} from "./match-constants";
import { clamp, getPlayerPosition, pitchDistanceMeters } from "./match-geometry.util";
import { getClampedPlayerAiTendency } from "./match-player.util";
import { applyInstructionTackleRisk } from "./match-player-instruction.util";
import {
  DOGSO_BALANCE,
  getCoveringPositions,
  getDogsoRestraint,
  getGoalChanceClarity,
} from "./match-dogso.util";
import { isInOwnPenaltyArea } from "./match-pitch.util";
import { getFirstMeeting } from "./match-foul-contact.util";
import { getSprintMetersPerSecond } from "./match-ball-flight.util";
import { toMatchRole } from "./match-roles.util";

/**
 * Every number was set against the 200-match batch (seed 20261216) and the
 * 30-match duel probe of logic.md 30.1: 14.5 challenges, 4.07 fouls and 7.5
 * won tackles a match before; targets 10–25 fouls, 12–26 won tackles. Every
 * foul chance is then × FOUL_RATE (logic.md 25.53: 4–6 fouls a match).
 */
export const CHALLENGE_BALANCE = Object.freeze({
  /** BL1: a defender standing this close to the carry path is already there (metres). */
  stepInReachMeters: 2.35,
  /** BL1: "arrives in time" rises from 0 to 1 over this many spare metres. */
  stepInArriveSoftnessMeters: 2,
  /** BL1: metres per second a defender closes at, speed / acceleration 0 and the gain to 100. */
  stepInPaceBase: 5.2,
  stepInPaceGain: 2.6,
  /**
   * BL1: metres per second of a man running with the ball, likewise. Frames
   * are shown faster than this; the race to the path is run at real pace, or
   * nobody could ever get to a carrier (measured: a defender within reach of
   * the path in 5 of 46 carry frames a match at frame pace).
   */
  stepInCarrierPaceBase: 5.6,
  stepInCarrierPaceGain: 2.4,
  /** BL1: share of that time he really runs (the rest is reading the carry), by defenseAwareness. */
  stepInReactMin: 0.45,
  stepInReactMax: 0.85,
  /** BL1: the path point nearest to him must be at least this far along the carry (share). */
  stepInMinPathShare: 0.08,
  /** BL1: chance to step in once he arrives in time, at average ratings in harmless play. */
  stepInBase: 0.6,
  /** BL1: per unit of defensive danger (0–1, as the tackle model reads it). */
  stepInDanger: 0.3,
  /** BL1: per (tackle − 70) / 100 and per (defenseAwareness − 70) / 100. */
  stepInTackle: 0.25,
  stepInAwareness: 0.25,
  /** BL1: per unit of risk taking above 0.5. */
  stepInRisk: 0.3,
  /** BL1: per unit the carrier's quality is above the defender's (he backs off a better dribbler). */
  stepInCarrierEdge: 0.5,
  stepInMinChance: 0.05,
  stepInMaxChance: 0.9,
  /** BL1 / TF12: in his own box a foul is a penalty: he steps in this much less. */
  stepInOwnBoxFactor: 0.5,
  /** BL1: at most this many defenders weigh a step-in in one frame. */
  stepInCandidates: 2,
  /** BL2: a defender within this distance of the ball may challenge the release (metres). */
  releaseReachMeters: 3.6,
  /** BL2: full closeness at this distance or nearer (metres). */
  releaseTightMeters: 1.2,
  /** BL2: chance to get a foot in before the release, at average ratings and no closeness. */
  releaseBase: 0.47,
  releaseCloseness: 0.3,
  /** BL2: per (tackle − 70) / 100 and per (defenseAwareness − 70) / 100. */
  releaseTackle: 0.25,
  releaseAwareness: 0.15,
  /** BL2: per unit the passer's release quality is above 0.6 (lowPass, dribbling, balance). */
  releasePasserQuality: 0.3,
  releaseMinChance: 0.08,
  releaseMaxChance: 0.85,
  /** BL2 / TF12: likewise in his own box. */
  releaseOwnBoxFactor: 0.6,
  /**
   * BL5: two opponents reach a loose ball together (a 50/50): chance that one
   * of them fouls the other, at average ratings when they arrive apart by the
   * whole duel window.
   */
  // logic.md 25.62 KF1: was 0.1.
  looseBallFoulBase: 0.05,
  /** BL5: added when they arrive at the same instant. */
  looseBallFoulTogether: 0.07,
  /** BL5: per (70 − tackle) / 100 and per (70 − balance) / 100 of the offender (a clumsy one fouls more). */
  looseBallFoulTackle: 0.15,
  looseBallFoulBalance: 0.08,
  looseBallFoulMin: 0.02,
  looseBallFoulMax: 0.25,
  /** BL5: the man who loses the 50/50 is the offender this often. */
  looseBallLoserShare: 0.7,
  /** BL5: a 50/50 foul is booked this often (a second yellow is a red). */
  looseBallYellow: 0.14,
  /** BL5: a booked player, and anyone in his own box, goes in with more care (as TF5 / TF12). */
  looseBallBookedFactor: 0.55,
  looseBallOwnBoxFactor: 0.45,
  /**
   * BL2 (first touch): a marker this close to where a pass arrives may go for
   * the ball as the receiver takes it (metres: about half a second away).
   * Measured with the 30-match duel probe: with a reach of 2.6 m only 2.5
   * such challenges a match.
   */
  receptionReachMeters: 4.2,
  receptionTightMeters: 1.2,
  /** BL2: chance he goes for it, at average ratings from the edge of his reach. */
  receptionBase: 0.17,
  receptionCloseness: 0.38,
  /** BL2: per (tackle − 70) / 100, per (defenseAwareness − 70) / 100, per unit of risk taking above 0.5. */
  receptionTackle: 0.25,
  receptionAwareness: 0.2,
  receptionRisk: 0.2,
  /** BL2: per unit the receiver's first-touch quality is above 0.6 (dribbling, balance, lowPass). */
  receptionReceiverQuality: 0.3,
  receptionMinChance: 0.04,
  receptionMaxChance: 0.75,
  receptionOwnBoxFactor: 0.5,
  /** BL4: such a challenge catches the man this often (average ratings, from the side). */
  // logic.md 25.62 KF1: was 0.2.
  receptionFoulBase: 0.1,
  /** BL4: more through the receiver's back. */
  receptionFoulFromBehind: 0.12,
  /** BL4: per (70 − tackle) / 100, per (70 − defenseAwareness) / 100, per unit of risk taking above 0.5. */
  receptionFoulTackle: 0.2,
  receptionFoulAwareness: 0.1,
  receptionFoulRisk: 0.12,
  receptionFoulMin: 0.02,
  receptionFoulMax: 0.5,
  receptionYellow: 0.14,
  receptionYellowFromBehind: 0.1,
  /** BL2: he gets the ball (not a foul) this often at equal quality, plus this × the quality gap. */
  receptionWinBase: 0.34,
  receptionWinQuality: 1,
  receptionWinMin: 0.1,
  receptionWinMax: 0.65,
  /** BL2: winning it, he comes away with the ball this often (the rest: knocked loose), plus per (tackle − 70) / 100. */
  receptionCleanShare: 0.5,
  receptionCleanTackle: 0.4,
  /** BL2: after going in he needs this many ticks to recover / before the next challenge. */
  receptionRecoveryTicks: 2,
  receptionCooldownTicks: 5,
});

export type ChallengeDefenderStats = {
  tackle: number;
  balance: number;
  speed: number;
  acceleration: number;
  stamina: number;
  defenseAwareness: number;
  /** logic.md 25.66 DE4: share of the challenges he goes into; missing = all. */
  engagement?: number;
};

export type ChallengeCarrierStats = {
  dribbling: number;
  balance: number;
  speed: number;
  acceleration: number;
};

/** The tackle model's defender quality (match-tackle.util.ts), 0–1.25. */
export function getChallengeDefenderQuality(stats: ChallengeDefenderStats): number {
  return clamp(
    (stats.tackle * 0.54 +
      stats.balance * 0.14 +
      stats.speed * 0.12 +
      stats.acceleration * 0.12 +
      stats.stamina * 0.08) /
      100,
    0,
    1.25,
  );
}

/** The tackle model's carrier quality (match-tackle.util.ts), 0–1.25. */
export function getChallengeCarrierQuality(stats: ChallengeCarrierStats): number {
  return clamp(
    (stats.dribbling * 0.5 + stats.balance * 0.22 + stats.speed * 0.16 + stats.acceleration * 0.12) /
      100,
    0,
    1.25,
  );
}

/** Where a defender meets a carry: the path point nearest to him, in metres. */
export function getCarryPathMeeting(
  defender: TrajectoryPoint,
  from: TrajectoryPoint,
  to: TrajectoryPoint,
): { point: TrajectoryPoint; pathShare: number; distanceMeters: number; pathMeters: number } {
  const toMeters = (point: TrajectoryPoint) => ({
    x: (point.x / 100) * PITCH_WIDTH_METERS,
    y: (point.y / 100) * PITCH_LENGTH_METERS,
  });
  const start = toMeters(from);
  const end = toMeters(to);
  const position = toMeters(defender);
  const segment = { x: end.x - start.x, y: end.y - start.y };
  const lengthSquared = segment.x * segment.x + segment.y * segment.y;
  const pathShare =
    lengthSquared > 0.0001
      ? clamp(
          ((position.x - start.x) * segment.x + (position.y - start.y) * segment.y) / lengthSquared,
          0,
          1,
        )
      : 0;
  const point = {
    x: from.x + (to.x - from.x) * pathShare,
    y: from.y + (to.y - from.y) * pathShare,
  };
  return {
    point,
    pathShare,
    distanceMeters: pitchDistanceMeters(defender, point),
    pathMeters: Math.sqrt(lengthSquared),
  };
}

/** BL1: a carrier's pace with the ball (m/s). */
function getCarrierPace(carrier: Pick<ChallengeCarrierStats, "speed" | "acceleration">): number {
  return (
    CHALLENGE_BALANCE.stepInCarrierPaceBase +
    (CHALLENGE_BALANCE.stepInCarrierPaceGain *
      clamp(carrier.speed * 0.7 + carrier.acceleration * 0.3, 0, 100)) /
      100
  );
}

/**
 * BL1: does he get to the carry path before the carrier is past (0–1)? He
 * covers ground for as long as the carrier needs to reach the meeting point,
 * each at his own pace, after reading the carry.
 */
export function getStepInArrival(input: {
  distanceToPathMeters: number;
  pathShare: number;
  pathMeters: number;
  defender: Pick<ChallengeDefenderStats, "speed" | "acceleration" | "defenseAwareness">;
  carrier: Pick<ChallengeCarrierStats, "speed" | "acceleration">;
}): number {
  const balance = CHALLENGE_BALANCE;
  if (input.pathShare < balance.stepInMinPathShare) return 0;
  const pace =
    balance.stepInPaceBase +
    (balance.stepInPaceGain *
      clamp(input.defender.speed * 0.6 + input.defender.acceleration * 0.4, 0, 100)) /
      100;
  const carrierPace = getCarrierPace(input.carrier);
  const react =
    balance.stepInReactMin +
    (balance.stepInReactMax - balance.stepInReactMin) *
      clamp(input.defender.defenseAwareness / 100, 0, 1);
  const seconds = (clamp(input.pathShare, 0, 1) * Math.max(0, input.pathMeters)) / carrierPace;
  const coverMeters = seconds * pace * react;
  return clamp(
    (balance.stepInReachMeters + coverMeters - input.distanceToPathMeters) /
      balance.stepInArriveSoftnessMeters,
    0,
    1,
  );
}

/**
 * BL1: chance that a defender near the carry path steps in to meet the
 * carrier. Rises with his tackling, reading, risk taking and the danger;
 * falls against a better dribbler. Never certain, never impossible in reach.
 */
export function getStepInChance(input: {
  arrival: number;
  danger: number;
  riskTaking: number;
  defender: ChallengeDefenderStats;
  carrier: ChallengeCarrierStats;
  /** TF12: the meeting point is in the defender's own penalty area. */
  inOwnBox?: boolean;
}): number {
  const balance = CHALLENGE_BALANCE;
  const arrival = clamp(input.arrival, 0, 1);
  if (arrival <= 0) return 0;
  const carrierEdge = Math.max(
    0,
    getChallengeCarrierQuality(input.carrier) - getChallengeDefenderQuality(input.defender),
  );
  const willing = clamp(
    balance.stepInBase +
      balance.stepInDanger * clamp(input.danger, 0, 1) +
      (balance.stepInTackle * (input.defender.tackle - 70)) / 100 +
      (balance.stepInAwareness * (input.defender.defenseAwareness - 70)) / 100 +
      balance.stepInRisk * (clamp(input.riskTaking, 0, 1) - 0.5) -
      balance.stepInCarrierEdge * carrierEdge,
    balance.stepInMinChance,
    balance.stepInMaxChance,
  );
  return arrival * willing * (input.defender.engagement ?? 1) * (input.inOwnBox ? balance.stepInOwnBoxFactor : 1);
}

/** BL2: how quickly a passer gets the ball away under a challenge (0–1). */
export function getReleaseQuality(passer: { lowPass: number; dribbling: number; balance: number }) {
  return clamp((passer.lowPass * 0.4 + passer.dribbling * 0.3 + passer.balance * 0.3) / 100, 0, 1);
}

/**
 * BL2: chance that a defender tight on a passer gets a foot in before the
 * release. Any passer usually gets the ball away from a loose marker; a tight,
 * good tackler arrives more often, a clean passer escapes more often.
 */
export function getReleaseChallengeChance(input: {
  distanceMeters: number;
  defender: Pick<ChallengeDefenderStats, "tackle" | "defenseAwareness" | "engagement">;
  passer: { lowPass: number; dribbling: number; balance: number };
  /** TF12: the ball is in the defender's own penalty area. */
  inOwnBox?: boolean;
}): number {
  const balance = CHALLENGE_BALANCE;
  if (input.distanceMeters > balance.releaseReachMeters) return 0;
  const closeness = clamp(
    1 -
      (input.distanceMeters - balance.releaseTightMeters) /
        (balance.releaseReachMeters - balance.releaseTightMeters),
    0,
    1,
  );
  return (
    clamp(
      balance.releaseBase +
        balance.releaseCloseness * closeness +
        (balance.releaseTackle * (input.defender.tackle - 70)) / 100 +
        (balance.releaseAwareness * (input.defender.defenseAwareness - 70)) / 100 -
        balance.releasePasserQuality * (getReleaseQuality(input.passer) - 0.6),
      balance.releaseMinChance,
      balance.releaseMaxChance,
    ) *
    (input.defender.engagement ?? 1) *
    (input.inOwnBox ? balance.releaseOwnBoxFactor : 1)
  );
}

/**
 * BL5: chance that a 50/50 for a loose ball ends in a foul by this player.
 * Anyone can mistime it; a good tackler with good balance does so less often.
 */
export function getLooseBallFoulChance(input: {
  /** How far apart the two arrive (seconds) and the window that makes it a 50/50. */
  secondsApart: number;
  duelSeconds: number;
  offender: { tackle: number; balance: number };
  isBooked?: boolean;
  inOwnBox?: boolean;
}): number {
  const balance = CHALLENGE_BALANCE;
  const together = clamp(1 - Math.abs(input.secondsApart) / Math.max(0.001, input.duelSeconds), 0, 1);
  return (
    FOUL_RATE *
    clamp(
      balance.looseBallFoulBase +
        balance.looseBallFoulTogether * together +
        (balance.looseBallFoulTackle * (70 - input.offender.tackle)) / 100 +
        (balance.looseBallFoulBalance * (70 - input.offender.balance)) / 100,
      balance.looseBallFoulMin,
      balance.looseBallFoulMax,
    ) *
    (input.isBooked ? balance.looseBallBookedFactor : 1) *
    (input.inOwnBox ? balance.looseBallOwnBoxFactor : 1)
  );
}

/** BL2: how cleanly a receiver takes the ball away from a marker with his first touch (0–1). */
export function getFirstTouchQuality(receiver: {
  dribbling: number;
  balance: number;
  lowPass: number;
}) {
  return clamp(
    (receiver.dribbling * 0.4 + receiver.balance * 0.35 + receiver.lowPass * 0.25) / 100,
    0,
    1,
  );
}

/**
 * BL2 (first touch): chance that a tight marker goes for the ball as the
 * receiver takes it. From the edge of his reach it is rare; tighter, a better
 * tackler and reader, or a bolder one does it more; a receiver with a clean
 * first touch invites it less.
 */
export function getReceptionChallengeChance(input: {
  distanceMeters: number;
  riskTaking: number;
  defender: Pick<ChallengeDefenderStats, "tackle" | "defenseAwareness" | "engagement">;
  receiver: { dribbling: number; balance: number; lowPass: number };
  /** TF12: the ball arrives in the defender's own penalty area. */
  inOwnBox?: boolean;
}): number {
  const balance = CHALLENGE_BALANCE;
  if (input.distanceMeters > balance.receptionReachMeters) return 0;
  const closeness = clamp(
    1 -
      (input.distanceMeters - balance.receptionTightMeters) /
        (balance.receptionReachMeters - balance.receptionTightMeters),
    0,
    1,
  );
  return (
    clamp(
      balance.receptionBase +
        balance.receptionCloseness * closeness +
        (balance.receptionTackle * (input.defender.tackle - 70)) / 100 +
        (balance.receptionAwareness * (input.defender.defenseAwareness - 70)) / 100 +
        balance.receptionRisk * (clamp(input.riskTaking, 0, 1) - 0.5) -
        balance.receptionReceiverQuality * (getFirstTouchQuality(input.receiver) - 0.6),
      balance.receptionMinChance,
      balance.receptionMaxChance,
    ) *
    (input.defender.engagement ?? 1) *
    (input.inOwnBox ? balance.receptionOwnBoxFactor : 1)
  );
}

/**
 * BL2 / BL4: what a challenge at the first touch leads to, as chances: a foul
 * (with its booking), else the ball won (cleanly or knocked loose), else the
 * receiver keeps it.
 */
export function getReceptionChallengeOdds(input: {
  defender: ChallengeDefenderStats;
  receiver: ChallengeCarrierStats;
  /** He comes through the receiver's back (the ball arrives from the other side). */
  fromBehind: boolean;
  riskTaking: number;
  isBooked?: boolean;
  inOwnBox?: boolean;
}): { foul: number; yellow: number; win: number; clean: number } {
  const balance = CHALLENGE_BALANCE;
  const foul =
    FOUL_RATE *
    clamp(
      balance.receptionFoulBase +
        (input.fromBehind ? balance.receptionFoulFromBehind : 0) +
        (balance.receptionFoulTackle * (70 - input.defender.tackle)) / 100 +
        (balance.receptionFoulAwareness * (70 - input.defender.defenseAwareness)) / 100 +
        balance.receptionFoulRisk * (clamp(input.riskTaking, 0, 1) - 0.5),
      balance.receptionFoulMin,
      balance.receptionFoulMax,
    ) *
    (input.isBooked ? balance.looseBallBookedFactor : 1) *
    (input.inOwnBox ? balance.looseBallOwnBoxFactor : 1);
  const win = clamp(
    balance.receptionWinBase +
      // logic.md 25.54 VC4.
      (input.inOwnBox ? OWN_BOX_DUEL_EDGE.firstTouch : 0) +
      balance.receptionWinQuality *
        (getChallengeDefenderQuality(input.defender) - getChallengeCarrierQuality(input.receiver)),
    balance.receptionWinMin,
    balance.receptionWinMax,
  );
  const clean = clamp(
    balance.receptionCleanShare + (balance.receptionCleanTackle * (input.defender.tackle - 70)) / 100,
    0.2,
    0.85,
  );
  const yellow = balance.receptionYellow + (input.fromBehind ? balance.receptionYellowFromBehind : 0);
  return { foul, yellow, win, clean };
}

/** TF12: the penalty area on the defender's side (logic.md 16.4). */
export { isInOwnPenaltyArea };

/** The tackle model's danger of a ball at `ball` heading to `ballTarget` (0–1). */
export function getChallengeDanger(
  defenderSide: "home" | "away",
  ball: TrajectoryPoint,
  ballTarget: TrajectoryPoint,
): number {
  const ownGoalY = defenderSide === "home" ? 96 : 4;
  return clamp(
    1 - Math.min(Math.abs(ownGoalY - ball.y), Math.abs(ownGoalY - ballTarget.y)) / 54,
    0,
    1,
  );
}

function toDefenderStats(player: InternalLineupPlayer): ChallengeDefenderStats {
  return {
    tackle: player.raw.stats.tackle,
    balance: player.raw.stats.balance,
    speed: player.raw.stats.speed,
    acceleration: player.raw.stats.acceleration,
    stamina: player.raw.stats.stamina,
    defenseAwareness: resolveDefenseAwareness(player.raw.stats),
    engagement: getPlayerEngagementShare(player),
  };
}

function toCarrierStats(player: InternalLineupPlayer): ChallengeCarrierStats {
  return {
    dribbling: player.raw.stats.dribbling,
    balance: player.raw.stats.balance,
    speed: player.raw.stats.speed,
    acceleration: player.raw.stats.acceleration,
  };
}

/** A defender who can go into a challenge this tick (not the keeper, not getting up). */
function canChallenge(player: InternalLineupPlayer, tick: number): boolean {
  if (toMatchRole(player.role) === "GK") return false;
  const state = player.tackleState;
  if (!state) return true;
  if (state.phase === "commit" || state.phase === "recovery") return false;
  return tick >= state.cooldownUntilTick;
}

export type StepInCandidate = {
  defender: InternalLineupPlayer;
  /** logic.md 25.55 FT2: the first point of the carry he reaches in time, and when (s). */
  meetingPoint: TrajectoryPoint;
  meetingSeconds: number;
  distanceToPathMeters: number;
  /** 0–1: how surely he gets there in time (1 = already on the path). */
  arrival: number;
  chance: number;
};

/**
 * BL1: the defenders who may step into this carry, most likely first. The
 * caller rolls each chance and lets the tackle model settle the duel.
 */
export function findStepInCandidates(input: {
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  ballTarget: TrajectoryPoint;
  positionState: PositionState;
  tick: number;
  /** Defenders who already weighed a challenge in this frame. */
  excludeIds?: ReadonlyArray<number | null | undefined>;
}): StepInCandidate[] {
  const carrier = toCarrierStats(input.actor);
  const candidates: StepInCandidate[] = [];
  for (const defender of input.defending) {
    if (!canChallenge(defender, input.tick)) continue;
    if (input.excludeIds?.includes(defender.userPlayerId)) continue;
    const position = getPlayerPosition(input.positionState, defender);
    const meeting = getCarryPathMeeting(position, input.ball, input.ballTarget);
    const stats = toDefenderStats(defender);
    const arrival = getStepInArrival({
      distanceToPathMeters: meeting.distanceMeters,
      pathShare: meeting.pathShare,
      pathMeters: meeting.pathMeters,
      defender: stats,
      carrier,
    });
    if (arrival <= 0) continue;
    const chance = getStepInChance({
      arrival,
      danger: getChallengeDanger(defender.side, meeting.point, input.ballTarget),
      riskTaking: applyInstructionTackleRisk(
        defender.instructions,
        getClampedPlayerAiTendency(defender, "riskTaking", 0.5, 0, 1),
      ),
      defender: stats,
      carrier,
      inOwnBox: isInOwnPenaltyArea(defender.side, meeting.point),
    });
    // FT2: they meet where both can be, not where the ball would get to alone.
    const met = getFirstMeeting({
      runner: input.ball,
      runnerTo: meeting.point,
      runnerPace: getCarrierPace(carrier),
      chaser: position,
      chaserPace: getSprintMetersPerSecond(defender.raw.stats.speed),
    });
    candidates.push({
      defender,
      meetingPoint: met.point,
      meetingSeconds: met.seconds,
      distanceToPathMeters: meeting.distanceMeters,
      arrival,
      chance,
    });
  }
  return candidates
    .sort(
      (left, right) =>
        right.chance - left.chance || left.defender.userPlayerId - right.defender.userPlayerId,
    )
    .slice(0, CHALLENGE_BALANCE.stepInCandidates);
}

export type ReceptionChallenger = {
  defender: InternalLineupPlayer;
  distanceMeters: number;
  fromBehind: boolean;
  /** logic.md 16.3 DG1: how clear a goal chance the receiver has here (0–1). */
  chanceClarity: number;
  chance: number;
  odds: { foul: number; yellow: number; win: number; clean: number };
};

/**
 * BL2 (first touch): the marker tightest on a receiver where the pass
 * arrives, his chance to go for the ball and what that may lead to; null when
 * nobody is in reach.
 */
export function findReceptionChallenger(input: {
  receiver: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  /** Where the pass arrives and where it was played from. */
  landing: TrajectoryPoint;
  from: TrajectoryPoint;
  positionState: PositionState;
  tick: number;
}): ReceptionChallenger | null {
  let nearest: { defender: InternalLineupPlayer; distanceMeters: number } | null = null;
  for (const defender of input.defending) {
    if (defender.card === "red" || !canChallenge(defender, input.tick)) continue;
    const distanceMeters = pitchDistanceMeters(
      getPlayerPosition(input.positionState, defender),
      input.landing,
    );
    if (distanceMeters > CHALLENGE_BALANCE.receptionReachMeters) continue;
    if (
      !nearest ||
      distanceMeters < nearest.distanceMeters ||
      (distanceMeters === nearest.distanceMeters &&
        defender.userPlayerId < nearest.defender.userPlayerId)
    ) {
      nearest = { defender, distanceMeters };
    }
  }
  if (!nearest) return null;
  const { defender, distanceMeters } = nearest;
  const position = getPlayerPosition(input.positionState, defender);
  // Through his back: the marker stands beyond the receiver along the pass.
  const pass = { x: input.landing.x - input.from.x, y: input.landing.y - input.from.y };
  const toDefender = { x: position.x - input.landing.x, y: position.y - input.landing.y };
  const passLength = Math.hypot(pass.x, pass.y);
  const gap = Math.hypot(toDefender.x, toDefender.y);
  const fromBehind =
    passLength > 0.001 && gap > 0.001
      ? (pass.x * toDefender.x + pass.y * toDefender.y) / (passLength * gap) > 0.3
      : false;
  const riskTaking = applyInstructionTackleRisk(
    defender.instructions,
    applyAggressionRisk(
      getClampedPlayerAiTendency(defender, "riskTaking", 0.5, 0, 1),
      getPlayerAggression(defender),
    ),
  );
  const inOwnBox = isInOwnPenaltyArea(defender.side, input.landing);
  const stats = toDefenderStats(defender);
  const receiverStats = input.receiver.raw.stats;
  // logic.md 16.3 DG1 / DG5: a foul on a man taking the ball clear on goal is a red card.
  const chanceClarity = getGoalChanceClarity({
    attackingSide: input.receiver.side,
    spot: input.landing,
    control: "reception",
    coveringDefenders: getCoveringPositions(input.defending, defender.userPlayerId, (player) =>
      getPlayerPosition(input.positionState, player),
    ),
  });
  const restraint = getDogsoRestraint({
    clarity: chanceClarity,
    defenseAwareness: stats.defenseAwareness,
    tackle: stats.tackle,
    riskTaking,
  });
  const goInShare =
    1 - restraint * (fromBehind ? DOGSO_BALANCE.lessGoInBehind : DOGSO_BALANCE.lessGoInFront);
  const odds = getReceptionChallengeOdds({
    defender: stats,
    receiver: toCarrierStats(input.receiver),
    fromBehind,
    riskTaking,
    isBooked: defender.card === "yellow",
    inOwnBox,
  });
  return {
    defender,
    distanceMeters,
    fromBehind,
    chanceClarity,
    chance: goInShare * getReceptionChallengeChance({
      distanceMeters,
      riskTaking,
      defender: stats,
      receiver: {
        dribbling: receiverStats.dribbling,
        balance: receiverStats.balance,
        lowPass: receiverStats.lowPass,
      },
      inOwnBox,
    }),
    odds: { ...odds, foul: odds.foul * (1 - restraint * DOGSO_BALANCE.lessFoul) },
  };
}

/**
 * BL2: the defender tightest on the passer and his chance to challenge the
 * release; null when nobody is in reach.
 */
export function findReleaseChallenger(input: {
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  positionState: PositionState;
  tick: number;
}): { defender: InternalLineupPlayer; distanceMeters: number; chance: number } | null {
  let nearest: { defender: InternalLineupPlayer; distanceMeters: number } | null = null;
  for (const defender of input.defending) {
    if (!canChallenge(defender, input.tick)) continue;
    const distanceMeters = pitchDistanceMeters(
      getPlayerPosition(input.positionState, defender),
      input.ball,
    );
    if (distanceMeters > CHALLENGE_BALANCE.releaseReachMeters) continue;
    if (
      !nearest ||
      distanceMeters < nearest.distanceMeters ||
      (distanceMeters === nearest.distanceMeters &&
        defender.userPlayerId < nearest.defender.userPlayerId)
    ) {
      nearest = { defender, distanceMeters };
    }
  }
  if (!nearest) return null;
  return {
    ...nearest,
    chance: getReleaseChallengeChance({
      distanceMeters: nearest.distanceMeters,
      defender: toDefenderStats(nearest.defender),
      passer: {
        lowPass: input.actor.raw.stats.lowPass,
        dribbling: input.actor.raw.stats.dribbling,
        balance: input.actor.raw.stats.balance,
      },
      inOwnBox: isInOwnPenaltyArea(nearest.defender.side, input.ball),
    }),
  };
}
