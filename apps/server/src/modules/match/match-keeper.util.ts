/**
 * Goalkeeper: hold positioning, aerial claim, handling, catch chance and reaction frames.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { getKeeperAerialClaimChance, KEEPER_CLAIM_BALANCE, type KeeperRun } from "./match-keeper-claim.util";
import { metersBetween as ballFlightMeters, stepAlong } from "./match-ball-flight.util";
import { TrajectoryPoint } from "./match-skills.util";
import { evaluateAttackingStructure } from "./match-attacking-structure.util";
import { type MatchOutcomeCode, resolveClearanceTarget } from "./match-rebound.util";
import type {
  Side,
  ShotType,
  KeeperReactionAction,
  SetPiecePlayerTarget,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import { KEEPER_HOLD_RETREAT_DEPTH, SHOT_SPEED_UNITS_PER_TICK } from "./match-constants";
import {
  getPlayerPosition,
  distance,
  normalizeRole,
  attackDirection,
  lerp,
  clamp,
} from "./match-geometry.util";

/** logic.md 25.37 LB5: how far his body is from the ball he catches (m). */
const KEEPER_CONTACT_BALANCE = Object.freeze({
  catchBodyMeters: 0.6,
});

/**
 * G1–G3: the keeper holds the ball. His team opens the build-up shape, the
 * opponents leave the box and drop toward their own half.
 */
export function getKeeperHoldTargets(input: {
  keeper: InternalLineupPlayer;
  lineup: InternalLineupPlayer[];
  opponents: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  positionState: PositionState;
}): Map<number, SetPiecePlayerTarget> {
  const targets = new Map<number, SetPiecePlayerTarget>();
  const direction = attackDirection(input.keeper.side) as -1 | 1;
  const toStructurePlayer = (player: InternalLineupPlayer) => ({
    id: player.userPlayerId,
    role: player.role,
    position: getPlayerPosition(input.positionState, player),
    formationAnchor: { ...player.anchors },
  });
  evaluateAttackingStructure({
    side: input.keeper.side,
    ball: input.ball,
    carrierId: input.keeper.userPlayerId,
    carrierRole: input.keeper.role,
    players: input.lineup.map(toStructurePlayer),
    opponents: input.opponents.map(toStructurePlayer),
    pressure: 0,
    compactness: 0.5,
    directness: 0.4,
    isTransition: false,
    defensiveLine: input.keeper.defensiveTactics?.defensiveLine,
  }).assignments.forEach((assignment) => {
    const player = input.lineup.find((item) => item.userPlayerId === assignment.playerId);
    if (!player || normalizeRole(player.role) === "GK") return;
    const isCenterBack = normalizeRole(player.role) === "CB";
    targets.set(player.userPlayerId, {
      target: isCenterBack
        ? {
            x: clamp(50 + Math.sign(player.anchors.x - 50 || 1) * 17, 20, 80),
            y: input.ball.y + direction * 11,
          }
        : assignment.target,
      intent: "support",
      aiState: "MOVE_TO_SPACE",
    });
  });
  input.opponents.forEach((player) => {
    if (normalizeRole(player.role) === "GK") return;
    const position = getPlayerPosition(input.positionState, player);
    const depth = Math.abs(position.y - input.ball.y);
    if (depth > KEEPER_HOLD_RETREAT_DEPTH) return;
    targets.set(player.userPlayerId, {
      target: {
        x: lerp(position.x, player.anchors.x, 0.35),
        y: clamp(input.ball.y + direction * KEEPER_HOLD_RETREAT_DEPTH, 6, 94),
      },
      intent: "recover",
      aiState: "RECOVER_SHAPE",
    });
  });
  return targets;
}

/** A6 / G4: does the keeper come for a high ball, and does he catch or punch it? */
export function resolveKeeperAerialClaim(input: {
  keeper: InternalLineupPlayer;
  keeperPosition: TrajectoryPoint;
  landing: TrajectoryPoint;
  ownGoalY: number;
  crowd: number;
  /** logic.md 25.65 TM1. */
  run?: KeeperRun;
  random: () => number;
}): { caught: boolean; target: TrajectoryPoint; outcome: MatchOutcomeCode } | null {
  const balance = KEEPER_CLAIM_BALANCE;
  const depth = Math.abs(input.landing.y - input.ownGoalY);
  if (depth > balance.maxDepth || Math.abs(input.landing.x - 50) > balance.halfWidth) return null;
  if (normalizeRole(input.keeper.role) !== "GK") return null;
  const stats = input.keeper.raw.stats;
  const reach = (stats.gkReach * 0.6 + stats.gkKeeping * 0.4) / 100;
  const chance = getKeeperAerialClaimChance({
    reach,
    travel: distance(input.keeperPosition, input.landing),
    depth,
    lateral: Math.abs(input.landing.x - 50),
    crowd: input.crowd,
    run: input.run,
  });
  if (input.random() >= chance) return null;
  const punches = input.random() < balance.punchShare + Math.max(0, input.crowd - 2) * 0.06;
  if (!punches) return { caught: true, target: input.landing, outcome: "G4" };
  return {
    caught: false,
    outcome: "A6",
    target: resolveClearanceTarget({
      from: input.landing,
      ownGoalY: input.ownGoalY,
      kind: "punch",
      quality: reach,
      pressure: 0.5,
      random: input.random,
    }).target,
  };
}

/** 0–1 ability to hold a shot rather than push it away. */
export function getKeeperHandling(keeper: InternalLineupPlayer) {
  const stats = keeper.raw.stats;
  return clamp(
    (stats.gkKeeping * 0.5 + stats.gkReflex * 0.2 + stats.gkReach * 0.15 + stats.gkDiving * 0.15) /
      100,
    0,
    1,
  );
}

export function getParryLabel(outcome: MatchOutcomeCode | undefined) {
  if (outcome === "S15") return ", bong bat sang bien";
  if (outcome === "S16") return ", day bong qua vach";
  if (outcome === "S17") return ", bong bat ra truoc khung thanh";
  return "";
}

/** logic.md 25.18 G8–G10. */
export const KEEPER_CATCH_BALANCE = Object.freeze({
  base: 0.54,
  centrality: 0.15,
  /** Shots from further than this (metres) are easier to hold… */
  longShotMeters: 18,
  longShotBonus: 0.12,
  /** …from closer than this harder. */
  closeShotMeters: 10,
  closeShotPenalty: 0.15,
  saveDifficulty: 0.3,
  speedShare: 0.6,
  typeShare: 0.6,
  min: 0.08,
  max: 0.85,
});

export function calculateKeeperCatchChance(input: {
  keeper: InternalLineupPlayer;
  shooterQuality: number;
  keeperQuality: number;
  saveDifficulty: number;
  shotType: ShotType;
  shotSpeed: number;
  finalTarget: TrajectoryPoint;
  /** Metres from the shot to the goal. */
  distanceMeters?: number;
}) {
  const handling =
    input.keeper.raw.stats.gkKeeping * 0.46 +
    input.keeper.raw.stats.gkReflex * 0.24 +
    input.keeper.raw.stats.gkReach * 0.16 +
    input.keeper.raw.stats.gkDiving * 0.14;
  const centrality = clamp((10 - Math.abs(input.finalTarget.x - 50)) / 10, 0, 1);
  const speedPenalty = clamp(input.shotSpeed / (SHOT_SPEED_UNITS_PER_TICK * 1.58), 0, 1) * 0.22;
  const typePenalty =
    input.shotType === "POWER_SHOT"
      ? 0.18
      : input.shotType === "KAISER_SHOT"
        ? 0.24
        : input.shotType === "NORMAL_SHOT"
          ? 0.08
          : input.shotType === "CHIP_SHOT"
            ? -0.08
            : input.shotType === "PLACED_SHOT"
              ? 0.08
              : 0.04;

  const balance = KEEPER_CATCH_BALANCE;
  const meters = input.distanceMeters ?? 14;
  return clamp(
    balance.base +
      centrality * balance.centrality +
      (meters > balance.longShotMeters ? balance.longShotBonus : 0) -
      (meters < balance.closeShotMeters ? balance.closeShotPenalty : 0) +
      clamp((handling - input.shooterQuality) / 190, -0.12, 0.15) +
      clamp((input.keeperQuality - 70) / 210, -0.06, 0.08) -
      input.saveDifficulty * balance.saveDifficulty -
      speedPenalty * balance.speedShare -
      typePenalty * balance.typeShare,
    balance.min,
    balance.max,
  );
}

export function buildKeeperReactionAction(input: {
  keeper: InternalLineupPlayer;
  keeperPosition: TrajectoryPoint;
  shotTarget: TrajectoryPoint;
  possession: Side;
  outcome: KeeperReactionAction["outcome"];
}): KeeperReactionAction {
  // logic.md 25.37 LB5: a catch is made with his hands where the ball is; the
  // ball is then dead in his hands, so where he ends changes nothing after it.
  if (input.outcome === "catch") {
    const contact = { x: clamp(input.shotTarget.x, 3, 97), y: clamp(input.shotTarget.y, 3, 97) };
    return {
      playerId: input.keeper.userPlayerId,
      state: "KEEPER_CATCH",
      target:
        ballFlightMeters(input.keeperPosition, contact) > KEEPER_CONTACT_BALANCE.catchBodyMeters
          ? stepAlong(contact, input.keeperPosition, KEEPER_CONTACT_BALANCE.catchBodyMeters)
          : { ...input.keeperPosition },
      outcome: input.outcome,
      exact: true,
    };
  }
  // A parry keeps his engine position (the rebound race starts from it); the
  // web draws him at the contact when the ball arrives (LB6). A goal or a hold:
  // he goes for it and does not get there.
  const goalY = input.possession === "home" ? 4 : 96;
  const direction = attackDirection(input.possession);
  const targetX = clamp(lerp(input.keeperPosition.x, input.shotTarget.x, 0.68), 34, 66);
  const fieldSideY = goalY - direction * 4.4;

  return {
    playerId: input.keeper.userPlayerId,
    state: "KEEPER_DIVE",
    target: {
      x: targetX,
      y: clamp(lerp(input.keeperPosition.y, fieldSideY, 0.78), 4, 96),
    },
    outcome: input.outcome,
  };
}
