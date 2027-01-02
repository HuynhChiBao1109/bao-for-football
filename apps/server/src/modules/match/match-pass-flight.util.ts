/**
 * Pass flight: break frames, lofted flight and landing, interceptions and keeper interventions.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import {
  resolveAttackAwareness,
  resolveDefenseAwareness,
} from "src/modules/player/player-stats.util";
import {
  canKeeperBeThere,
  getKeeperRunMps,
  KEEPER_RUN_BALANCE,
  KEEPER_SWEEP_BALANCE,
} from "./match-keeper-claim.util";
import {
  BALL_TOUCH_BALANCE,
  getClearanceBounceKeep,
  getClearanceFlightSeconds,
  getCutOutTouch,
  getDeflectionSpeed,
  getHeaderClearanceSpeed,
  getKickFlightScale,
  getKickedClearanceSpeed,
  getLoftedFlightKind,
  getLoftedFlightSeconds,
  getLoftedBounceKeep,
  getLoftedLandingSpeed,
  getPunchClearanceSpeed,
  getSprintMetersPerSecond,
  getTouchBodySpot,
  getTouchRunSeconds,
  metersBetween as ballFlightMeters,
  pathMeters as ballPathMeters,
} from "./match-ball-flight.util";
import { getAerialQuality, getPunchQuality } from "./match-clearance-flight.util";
import { getKeeperStyleSweep } from "./match-player-style.util";
import {
  isLoftedPassStyle,
  resolvePassBlock,
  resolvePassInterception,
} from "./match-pass-interception.util";
import { planLoftedBallDefence, type AerialDuelPlayer } from "./match-aerial-duel.util";
import { getWeakFootShare, sampleLoftedLanding } from "./match-lofted-pass.util";
import { scaleWeakFootPassShare } from "./match-foot.util";
import { getSkillLabel, TrajectoryPoint } from "./match-skills.util";
import { rankArrivals } from "./match-ball-race.util";
import {
  buildReboundPath,
  type MatchOutcomeCode,
  resolveClearanceTarget,
  resolveDeflectedPass,
} from "./match-rebound.util";
import { getMatchActionDurationMs, retargetMatchTrajectory } from "./match-flow.util";
import type {
  Side,
  PassStyle,
  KeeperReactionAction,
  LooseBallState,
  AerialOut,
  BallTouch,
  MatchSnapshot,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import { FRAMES_PER_ACTION } from "./match-constants";
import { getPlayerEngagementShare } from "./match-engagement.util";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  getPlayerPosition,
  distance,
  normalizeRole,
  attackDirection,
  clamp,
} from "./match-geometry.util";
import {
  getActiveStyleOf,
  inferPreferredFoot,
  consumeSkillCharge,
  getChargedSkill,
} from "./match-player.util";
import { isOutOfPlayBall, toRacePlayers } from "./match-ball.util";
import { resolveKeeperAerialClaim } from "./match-keeper.util";

/** An opponent who stops the pass: controlled (P3) or only touched (P2, P4, A3, A6). */
type PassBreak = {
  label: string;
  /** Where the ball ends up. */
  target: TrajectoryPoint;
  /** Where he met it; differs from `target` when the ball comes off him. */
  contact: TrajectoryPoint;
  defender: InternalLineupPlayer;
  isControlled: boolean;
  outcome?: MatchOutcomeCode;
  source: LooseBallState["source"];
  /** logic.md 8.2: a defender's skill used to stop it (Iron Grip claim). */
  skill?: EPlayerSkill | null;
};

/** The part of the snapshot that shows an opponent stopping a pass or a restart. */
export function getPassBreakFrame(input: {
  passBreak: PassBreak;
  possession: Side;
  passer: InternalLineupPlayer;
  passOrigin: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  /** logic.md 25.23 BF1: when the ball meets him and how it runs on. */
  timing?: PassBreakTiming | null;
}) {
  const { passBreak } = input;
  const { defender, isControlled } = passBreak;
  const isKeeper = normalizeRole(defender.role) === "GK";
  const target = input.timing?.target ?? passBreak.target;
  const ball = { x: target.x, y: target.y };
  const rollSpeed = input.timing?.rollSpeed;
  return {
    // A touch does not win the ball: until somebody gets there it stays with
    // the side that was attacking (logic.md 25.4).
    possession: isControlled ? defender.side : input.possession,
    ballOwner: defender,
    ball,
    ballPath: isControlled && !input.timing
      ? retargetMatchTrajectory(input.ballPath, ball)
      : buildReboundPath({
          incoming: [input.passOrigin],
          contact: passBreak.contact,
          target: ball,
          frames: FRAMES_PER_ACTION,
          contactShare: input.timing?.contactShare ?? (passBreak.outcome === "P2" ? 0.25 : 0.6),
        }),
    focusId: defender.userPlayerId,
    pressId: input.passer.userPlayerId,
    forceLooseBall: !isControlled,
    loose: {
      source: passBreak.source,
      side: defender.side,
      ...(rollSpeed != null ? { rollSpeed } : {}),
    } as LooseBallState,
    lastTouchSide: defender.side,
    passCredit: { side: input.possession, attempted: 1, completed: 0 },
    committedIds: [defender.userPlayerId],
    // logic.md 25.51 CB6–CB8: he has the time to get to the ball, so he is there.
    ballTouch: input.timing?.touch ?? null,
    keeperAction: isKeeper
      ? ({
          playerId: defender.userPlayerId,
          state: "KEEPER_CATCH",
          target: passBreak.contact,
          outcome: "catch",
          // LB5: a ball he holds is in his hands at the contact.
          exact: isControlled,
        } as KeeperReactionAction)
      : null,
  };
}

type PassBreakTiming = {
  durationMs: number;
  contactShare: number;
  rollSpeed?: number;
  touch: BallTouch;
  /** CB8: where he takes a ball he keeps. */
  target?: TrajectoryPoint;
};

/** A frame with both legs lasts at most this long (ms). */
const MAX_PASS_BREAK_MS = 4_600;

/**
 * logic.md 25.23 BF11: how the passer's kick stretches or shortens a lofted
 * ball's time in the air. Seeded by the action tick so the pass frame and the
 * aerial duel (BF13) see the same flight.
 */
export function getPassFlightScale(passer: InternalLineupPlayer, seed: number) {
  const stats = passer.raw.stats;
  return getKickFlightScale({
    kickingPower: Number(stats.kickingPower ?? stats.loftedPass ?? 60),
    loftedPass: Number(stats.loftedPass ?? 60),
    random: createDeterministicSkillRandom(seed * 67 + 31, passer.userPlayerId),
  });
}

/** BF10–BF13: seconds a lofted pass is in the air, as the pass frame shows it. */
function getLoftedPassFlightSeconds(input: {
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  passStyle: PassStyle;
  passer: InternalLineupPlayer;
  seed: number;
}) {
  return (
    getMatchActionDurationMs({
      kind: "pass",
      distance: Math.hypot(input.to.x - input.from.x, input.to.y - input.from.y),
      style: input.passStyle,
      meters: ballFlightMeters(input.from, input.to),
      isKeeper: normalizeRole(input.passer.role) === "GK",
      flightScale: getPassFlightScale(input.passer, input.seed),
    }) / 1000
  );
}

/** logic.md 25.23 BF6: m/s a lofted pass still has after it bounces. */
export function getLoftedLandingRollSpeed(input: {
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  durationMs: number;
  passer: InternalLineupPlayer;
  seed: number;
}) {
  const meters = ballFlightMeters(input.from, input.to);
  const flightSpeed = Math.min(
    meters / Math.max(0.2, input.durationMs / 1000),
    getLoftedLandingSpeed(meters),
  );
  return (
    flightSpeed *
    getLoftedBounceKeep(
      Number(input.passer.raw.stats.loftedPass ?? 50),
      createDeterministicSkillRandom(input.seed * 61 + 29, input.passer.userPlayerId),
    )
  );
}

/**
 * logic.md 25.23 BF1–BF2, 25.51 CB1–CB8: a ball that meets a player flies in at
 * the pass's pace, but never before he can be there (CB7), and comes off him at
 * its own: a header or a punch by his strength in the air, a deflection with
 * part of the incoming pace. One he keeps comes in a little slower and goes on
 * with his first step (CB8). Null: a keeper who holds it, drawn as before (LB5).
 */
export function getPassBreakTiming(input: {
  passBreak: PassBreak;
  passOrigin: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  passDurationMs: number;
  positionState: PositionState;
}): PassBreakTiming | null {
  const { passBreak } = input;
  const { defender, contact, isControlled } = passBreak;
  const isKeeper = normalizeRole(defender.role) === "GK";
  if (isControlled && isKeeper) return null;
  const passMeters = ballPathMeters([input.passOrigin, ...input.ballPath]);
  const incomingSpeed = passMeters / Math.max(0.2, input.passDurationMs / 1000);
  const incomingMeters = ballFlightMeters(input.passOrigin, contact);
  const from = getPlayerPosition(input.positionState, defender);
  const isPunch = passBreak.outcome === "A6";
  const bodyMeters = isPunch ? BALL_TOUCH_BALANCE.handsMeters : BALL_TOUCH_BALANCE.bodyMeters;
  const incomingSeconds = Math.max(
    (incomingMeters / Math.max(1, incomingSpeed)) *
      (isControlled ? BALL_TOUCH_BALANCE.cutPaceScale : 1),
    getTouchRunSeconds({
      from,
      point: contact,
      sprintSpeed: isKeeper
        ? getKeeperRunMps(defender.raw.stats.speed)
        : getSprintMetersPerSecond(defender.raw.stats.speed),
      bodyMeters,
    }),
    isControlled ? BALL_TOUCH_BALANCE.minIncomingSeconds : BALL_TOUCH_BALANCE.minDriftSeconds,
  );

  if (isControlled) {
    const touch = getCutOutTouch({
      from,
      point: contact,
      attackDirection: attackDirection(defender.side),
    });
    const seconds = incomingSeconds + BALL_TOUCH_BALANCE.controlSeconds;
    return {
      durationMs: Math.round(seconds * 1000),
      contactShare: incomingSeconds / seconds,
      target: touch.ball,
      touch: {
        playerId: defender.userPlayerId,
        point: contact,
        atMs: Math.round(incomingSeconds * 1000),
        spot: touch.body,
        aiState: "RECEIVE_PASS",
      },
    };
  }

  const random = createDeterministicSkillRandom(
    Math.round(contact.x * 100) * 7 + Math.round(contact.y * 100),
    defender.userPlayerId,
  );
  const isClearance = passBreak.source === "clearance";
  const outgoingSpeed = Math.max(
    3,
    isPunch
      ? getPunchClearanceSpeed(getPunchQuality(defender), random)
      : isClearance && isKeeper
        ? getKickedClearanceSpeed(0.6, random)
        : isClearance
          ? getHeaderClearanceSpeed(getAerialQuality(defender), random)
          : getDeflectionSpeed(incomingSpeed, random),
  );
  const outgoingSeconds = getClearanceFlightSeconds(
    ballFlightMeters(contact, passBreak.target),
    outgoingSpeed,
    isClearance && isOutOfPlayBall(passBreak.target),
  );
  const seconds = clamp(incomingSeconds + outgoingSeconds, 0.4, MAX_PASS_BREAK_MS / 1000);
  const scale = seconds / Math.max(0.01, incomingSeconds + outgoingSeconds);
  const atSeconds = incomingSeconds * Math.min(1, scale);
  return {
    durationMs: Math.round(seconds * 1000),
    contactShare: atSeconds / seconds,
    touch: {
      playerId: defender.userPlayerId,
      point: contact,
      atMs: Math.round(atSeconds * 1000),
      spot: getTouchBodySpot(from, contact, bodyMeters),
      ...(isKeeper ? { aiState: "KEEPER_CATCH" as const } : {}),
    },
    // BF6: a clearance lands and runs on; a deflection rolls on by CB4.
    ...(isClearance ? { rollSpeed: outgoingSpeed * getClearanceBounceKeep(random) } : {}),
  };
}

export function getPasserAccuracy(passer: InternalLineupPlayer, passStyle: PassStyle) {
  const stats = passer.raw.stats;
  return isLoftedPassStyle(passStyle)
    ? stats.loftedPass * 0.6 + stats.vision * 0.4
    : stats.lowPass * 0.6 + stats.vision * 0.4;
}

export function resolveDebugPassInterception(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  ballTarget: TrajectoryPoint;
  passStyle: PassStyle;
  nextTick: number;
  /** logic.md 25.21: receives the attacker's side of an aerial duel (AD4, AD6). */
  aerialOut?: AerialOut;
  /** logic.md 8.5 AC4: logit added to the attacker's aerial-duel odds. */
  aerialAttackBonus?: number;
}): PassBreak | null {
  // Real positions and velocities, ball travel time vs defender reach; see
  // match-pass-interception.util.ts (plan.md 1.5).
  const passerAccuracy = getPasserAccuracy(input.actor, input.passStyle);
  const defenders = input.defending
    .filter((player) => normalizeRole(player.role) !== "GK")
    .map((player) => {
      const state = input.previousPositionState.players.get(player.userPlayerId);
      return {
        id: player.userPlayerId,
        position: state ? { x: state.x, y: state.y } : player.anchors,
        velocity: { x: Number(state?.vx ?? 0), y: Number(state?.vy ?? 0) },
        speed: player.raw.stats.speed,
        acceleration: player.raw.stats.acceleration,
        tackle: player.raw.stats.tackle,
        jumping: player.raw.stats.jumping,
        height: player.raw.stats.height,
        heading: player.raw.stats.heading,
        balance: player.raw.stats.balance,
        // logic.md 25.66 DE2.
        engagement: getPlayerEngagementShare(player),
      };
    });
  const random = createDeterministicSkillRandom(
    input.nextTick * 31 + 7,
    input.actor.userPlayerId * 101 + input.receiver.userPlayerId,
  );
  const reboundRandom = createDeterministicSkillRandom(
    input.nextTick * 59 + 23,
    input.actor.userPlayerId * 7 + input.receiver.userPlayerId * 3,
  );
  const findDefender = (id: number) =>
    input.defending.find((player) => player.userPlayerId === id) ?? null;

  // P2: charged down at the passer's feet.
  const block = resolvePassBlock({
    from: input.ball,
    to: input.ballTarget,
    passStyle: input.passStyle,
    defenders,
    random: reboundRandom,
  });
  const blocker = block ? findDefender(block.defenderId) : null;
  if (block && blocker) {
    const rebound = resolveDeflectedPass({
      from: input.ball,
      contact: block.point,
      atPasser: true,
      random: reboundRandom,
      // logic.md 30 BL6: home attacks toward y = 4, so that is the blocker's goal line.
      ownGoalY: input.actor.side === "home" ? 4 : 96,
    });
    return {
      label: `chan duong chuyen ngay chan ${input.actor.shortName}, bong bat ra`,
      target: rebound.target,
      contact: block.point,
      defender: blocker,
      isControlled: false,
      outcome: rebound.outcome,
      source: "touch",
    };
  }

  const receiverPosition = getPlayerPosition(input.previousPositionState, input.receiver);
  // logic.md 25.21: a lofted pass is settled by the aerial duel where it comes down.
  if (isLoftedPassStyle(input.passStyle)) {
    return resolveLoftedPassLanding({
      ...input,
      defenders,
      receiverPosition,
      random,
      reboundRandom,
    });
  }
  const result = resolvePassInterception({
    from: input.ball,
    to: input.ballTarget,
    receiverPosition,
    passStyle: input.passStyle,
    passerAccuracy,
    defenders,
    random,
  });
  const defender = result ? findDefender(result.defenderId) : null;
  if (!result || !defender) {
    return resolveKeeperPassIntervention({ ...input, receiverPosition, random: reboundRandom });
  }
  const contact = { x: clamp(result.point.x, 3, 97), y: clamp(result.point.y, 3, 97) };

  if (!result.isControlled) {
    const rebound = resolveDeflectedPass({
      from: input.ball,
      contact,
      atPasser: false,
      random: reboundRandom,
      ownGoalY: input.actor.side === "home" ? 4 : 96,
    });
    return {
      label: "cham duoc bong, bong vang ra",
      target: rebound.target,
      contact,
      defender,
      isControlled: false,
      outcome: rebound.outcome,
      source: "touch",
    };
  }

  return {
    label: result.kind === "reception" ? "doc truoc nguoi nhan" : "cat duong chuyen",
    target: contact,
    contact,
    defender,
    isControlled: true,
    source: "touch",
  };
}

/** logic.md 25.21 AD5 / AD7: where the ball goes when the defender wins the duel. */
export const AERIAL_LANDING_BALANCE = Object.freeze({
  /** A team-mate this close (pitch units) can be found with the header. */
  headerToMateRange: 20,
  headerToMateShare: 0.55,
  headerToMateError: 1.6,
  /** AD7: a knock-down drops this far from the duel. */
  knockDownMin: 2,
  knockDownSpread: 2,
  /** A player this close (pitch units, a stride and a jump) is at the ball when it drops. */
  winReach: 3,
  /** A push or a hold needs the two of them this close. */
  foulReach: 4,
});

/** LP2: only for the label and pass statistics; the race decides who gets it. */
export const LOFTED_OFF_AIM_METERS = 5;
/** AD11: further than this short of a dropping ball, he cannot take it where it lands. */
export const LOFTED_SHORT_OF_BALL_METERS = 1;

/** Metres a point lies beyond (+) or short of (−) the landing, along the ball's flight. */
export function getAlongFlightMeters(tick: MatchSnapshot, point: TrajectoryPoint) {
  const landing = { x: tick.ball.x, y: tick.ball.y };
  const from = { x: Number(tick.ball.fromX ?? landing.x), y: Number(tick.ball.fromY ?? landing.y) };
  const dx = (landing.x - from.x) * 0.68;
  const dy = (landing.y - from.y) * 1.05;
  const length = Math.hypot(dx, dy);
  if (length < 0.5) return 0;
  return ((point.x - landing.x) * 0.68 * dx + (point.y - landing.y) * 1.05 * dy) / length;
}

/** logic.md 25.21 LP1: where the lofted pass really comes down. */
export function sampleLoftedPassLanding(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  target: TrajectoryPoint;
  passStyle: PassStyle;
  nextTick: number;
  /** logic.md 8.5 AC3: share of the normal landing error kept. */
  spreadShare?: number;
}) {
  const passerState = input.previousPositionState.players.get(input.actor.userPlayerId);
  const presserGap = Math.min(
    99,
    ...input.defending.map((player) =>
      distance(getPlayerPosition(input.previousPositionState, player), input.ball),
    ),
  );
  return sampleLoftedLanding(
    {
      from: input.ball,
      to: input.target,
      passStyle: input.passStyle,
      loftedPass: input.actor.raw.stats.loftedPass,
      vision: input.actor.raw.stats.vision,
      pressure: clamp((6 - presserGap) / 6, 0, 1),
      // logic.md 25.38 WF4: how bad that is depends on his weak-foot level.
      weakFoot: scaleWeakFootPassShare(
        getWeakFootShare({
          from: input.ball,
          to: input.target,
          preferredFoot: inferPreferredFoot(input.actor),
          attackDirection: attackDirection(input.actor.side),
        }),
        input.actor.raw.feet?.weakFoot,
      ),
      passerSpeed: Math.hypot(Number(passerState?.vx ?? 0), Number(passerState?.vy ?? 0)),
      spreadShare: input.spreadShare,
    },
    createDeterministicSkillRandom(
      input.nextTick * 67 + 29,
      input.actor.userPlayerId * 17 + input.receiver.userPlayerId,
    ),
  );
}

/** AD7: the ball drops off the two heads. */
export function getKnockDownSpot(at: TrajectoryPoint, random: () => number): TrajectoryPoint {
  const balance = AERIAL_LANDING_BALANCE;
  const angle = random() * Math.PI * 2;
  const reach = balance.knockDownMin + random() * balance.knockDownSpread;
  return {
    x: clamp(at.x + Math.cos(angle) * reach, 3, 97),
    y: clamp(at.y + Math.sin(angle) * reach, 3, 97),
  };
}

/**
 * logic.md 25.21 AD1–AD8: who wins a lofted pass where it comes down. The
 * defender's wins come back as pass breaks; the attacker's side (AD4) and
 * fouls (AD6) go out through `aerialOut` and are played in the receive frame.
 */
function resolveLoftedPassLanding(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  ballTarget: TrajectoryPoint;
  passStyle: PassStyle;
  nextTick: number;
  aerialOut?: AerialOut;
  /** logic.md 8.5 AC4. */
  aerialAttackBonus?: number;
  defenders: AerialDuelPlayer[];
  receiverPosition: TrajectoryPoint;
  random: () => number;
  reboundRandom: () => number;
}): PassBreak | null {
  const receiverState = input.previousPositionState.players.get(input.receiver.userPlayerId);
  const stats = input.receiver.raw.stats;
  const receiverDuel: AerialDuelPlayer = {
    id: input.receiver.userPlayerId,
    position: input.receiverPosition,
    velocity: { x: Number(receiverState?.vx ?? 0), y: Number(receiverState?.vy ?? 0) },
    speed: stats.speed,
    acceleration: stats.acceleration,
    heading: stats.heading,
    jumping: stats.jumping,
    height: stats.height,
    balance: stats.balance,
    technique: stats.dribbling * 0.6 + stats.lowPass * 0.4,
  };
  // logic.md 25.23 BF13: the time in the air the pass frame shows.
  const flightSeconds = getLoftedPassFlightSeconds({
    from: input.ball,
    to: input.ballTarget,
    passStyle: input.passStyle,
    passer: input.actor,
    seed: input.nextTick,
  });
  // AD12–AD13: the defenders read the flight; the one best placed attacks it.
  const defencePlan = planLoftedBallDefence(
    {
      from: input.ball,
      landing: input.ballTarget,
      receiver: receiverDuel,
      defenders: input.defenders.map((item) => {
        const player = input.defending.find((other) => other.userPlayerId === item.id);
        return { ...item, awareness: player ? resolveDefenseAwareness(player.raw.stats) : 60 };
      }),
      attackDirection: attackDirection(input.actor.side),
      passStyle: input.passStyle,
      flightSeconds,
      receiverAwareness: resolveAttackAwareness(input.receiver.raw.stats),
    },
    createDeterministicSkillRandom(
      input.nextTick * 71 + 5,
      input.actor.userPlayerId * 13 + input.receiver.userPlayerId,
    ),
  );
  if (input.aerialOut) {
    input.aerialOut.defence = defencePlan;
    input.aerialOut.flightSeconds = flightSeconds;
  }
  // AD16: the duel itself is decided where the ball comes down, from where the
  // flight frame really leaves everybody (resolveAerialDropContest); here only
  // the keeper may come for it (AD8).
  const keeperClaim = resolveKeeperPassIntervention({ ...input, random: input.reboundRandom });
  if (input.aerialOut) {
    input.aerialOut.drop = keeperClaim
      ? null
      : { goerId: defencePlan.goerId, attackBonus: input.aerialAttackBonus ?? 0 };
  }
  return keeperClaim;
}

/** P9 / G4 / G5: the keeper comes for a cross, a long ball or a through pass. */
function resolveKeeperPassIntervention(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ballTarget: TrajectoryPoint;
  ball: TrajectoryPoint;
  passStyle: PassStyle;
  receiverPosition: TrajectoryPoint;
  random: () => number;
}): PassBreak | null {
  const keeper = input.defending.find((player) => normalizeRole(player.role) === "GK");
  if (!keeper) return null;
  const ownGoalY = input.actor.side === "home" ? 4 : 96;
  const landing = input.ballTarget;
  const keeperPosition = getPlayerPosition(input.previousPositionState, keeper);
  const isLofted = isLoftedPassStyle(input.passStyle);
  // logic.md 25.65 TM1: he only comes for a ball he can be at in time.
  const ballMeters = ballFlightMeters(input.ball, landing);
  const keeperRun = {
    meters: ballFlightMeters(keeperPosition, landing),
    seconds: isLofted
      ? getLoftedFlightSeconds(ballMeters, getLoftedFlightKind(input.passStyle, false))
      : ballMeters / KEEPER_RUN_BALANCE.groundBallMps,
    speed: keeper.raw.stats.speed,
  };
  if (!canKeeperBeThere(keeperRun)) return null;
  if (isLofted) {
    const crowd = [...input.defending, input.receiver].filter(
      (player) =>
        player.userPlayerId !== keeper.userPlayerId &&
        distance(getPlayerPosition(input.previousPositionState, player), landing) <= 6,
    ).length;
    const claim = resolveKeeperAerialClaim({
      keeper,
      keeperPosition,
      landing,
      ownGoalY,
      crowd,
      run: keeperRun,
      random: input.random,
    });
    // logic.md 8.2 IG7: with Iron Grip charged he holds the ball he comes for.
    const ironGrip = claim != null && getChargedSkill(keeper, "save") === EPlayerSkill.IRON_GRIP;
    if (ironGrip) {
      consumeSkillCharge(keeper, EPlayerSkill.IRON_GRIP);
      return {
        label: `dung ${getSkillLabel(EPlayerSkill.IRON_GRIP)} bat gon bong bong`,
        target: landing,
        contact: landing,
        defender: keeper,
        isControlled: true,
        outcome: "G4",
        source: "clearance",
        skill: EPlayerSkill.IRON_GRIP,
      };
    }
    if (claim) {
      return {
        label: claim.caught ? "lao ra bat bong bong" : "dam bong ra xa",
        target: claim.target,
        contact: landing,
        defender: keeper,
        isControlled: claim.caught,
        outcome: claim.outcome,
        source: "clearance",
      };
    }
  }

  const balance = KEEPER_SWEEP_BALANCE;
  // logic.md 5.10 PB6 G5: an Offensive Goalkeeper sweeps further out, a
  // Defensive one less (the balance itself without a style).
  const sweep = getKeeperStyleSweep(balance, getActiveStyleOf(keeper), keeper.raw.stats.speed);
  const depth = Math.abs(landing.y - ownGoalY);
  if (depth > sweep.maxDepth || Math.abs(landing.x - 50) > sweep.halfWidth) return null;
  const racers = toRacePlayers([[keeper, input.receiver]], input.previousPositionState);
  const arrivals = rankArrivals(racers, landing);
  const keeperSeconds = arrivals.find((item) => item.player.id === keeper.userPlayerId)?.seconds;
  const receiverSeconds = arrivals.find(
    (item) => item.player.id === input.receiver.userPlayerId,
  )?.seconds;
  if (keeperSeconds == null || receiverSeconds == null) return null;
  if (keeperSeconds + balance.marginSeconds > receiverSeconds) return null;
  // logic.md 25.33 WG5: a high ball is decided where it comes down. A receiver
  // who is there before it drops makes it a contest (the A6 claim above and the
  // aerial duel, 25.21), not the keeper's sweep.
  if (
    isLofted &&
    receiverSeconds <=
      getLoftedFlightSeconds(
        ballFlightMeters(input.ball, landing),
        getLoftedFlightKind(input.passStyle, false),
      ) +
        balance.marginSeconds
  ) {
    return null;
  }
  if (input.random() >= sweep.chance) return null;
  if (depth <= balance.handsDepth) {
    // logic.md 8.2 IG7: a charged Iron Grip also shows when he beats the forward to it.
    const ironGrip = getChargedSkill(keeper, "save") === EPlayerSkill.IRON_GRIP;
    if (ironGrip) consumeSkillCharge(keeper, EPlayerSkill.IRON_GRIP);
    return {
      label: ironGrip
        ? `dung ${getSkillLabel(EPlayerSkill.IRON_GRIP)} lao ra om bong truoc tien dao`
        : "lao ra om bong truoc tien dao",
      target: landing,
      contact: landing,
      defender: keeper,
      isControlled: true,
      outcome: "G5",
      source: "touch",
      skill: ironGrip ? EPlayerSkill.IRON_GRIP : null,
    };
  }
  const clearance = resolveClearanceTarget({
    from: landing,
    ownGoalY,
    kind: "foot",
    quality: 0.6,
    pressure: 0.4,
    random: input.random,
  });
  return {
    label: "lao ra khoi vong cam pha bong",
    target: clearance.target,
    contact: landing,
    defender: keeper,
    isControlled: false,
    outcome: "C5",
    source: "clearance",
  };
}
