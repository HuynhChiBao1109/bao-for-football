/**
 * Shot model: target zones, accuracy, error, speed, save difficulty, xG and shot trajectory.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import { EMatchEvent } from "./enums";
import { getCrescentCurve, TrajectoryPoint } from "./match-skills.util";
import { getShotMovementAccuracyPenalty } from "./match-flow.util";
import type {
  Side,
  ShotType,
  ShotTrajectoryStyle,
  ShotTargetZone,
  ShotHeightProfile,
  ShotMetadata,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import {
  PITCH_LENGTH_METERS,
  PITCH_WIDTH_METERS,
  PITCH_COORDINATE_MAX,
  SHOT_SPEED_UNITS_PER_TICK,
  FRAMES_PER_ACTION,
} from "./match-constants";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  distance,
  distanceToSegment,
  type normalizeRole,
  attackDirection,
  lerp,
  clamp,
} from "./match-geometry.util";

export const SHOT_CONVERSION_BALANCE = Object.freeze({
  /** Expected share of non-blocked shots on target; P(goal | on target) = xG / share. */
  expectedOnTargetShare: 0.47,
  /**
   * logic.md 25.64 QD5: goals per xG of a shot the AI chose. With the ball kept
   * and played back there are fewer, longer attacks (2.04 goals a match at 1).
   */
  goalsPerXg: 1.2,
  /** Floor for the on-target probability used to scale the goal chance. */
  minOnTargetShare: 0.15,
  /** Block chance when a defender stands in the shooting lane, rising as he gets tighter. */
  blockChanceBase: 0.25,
  blockChanceTight: 0.45,
  maxBlockChance: 0.75,
  /** logic.md 25.15: how strongly the open-goal factor moves the real chance. */
  openGoalExponent: 0.6,
  /** D12: chance of hitting a defender per unit of goal he covers. */
  // logic.md 25.61 SB9: was 1.4; fewer balls change hands, so fewer attacks.
  blockPerCoverage: 1,
  /** Shooter-vs-keeper rating gap (points) that moves the chance by 100 %. */
  qualityScale: 120,
  /** logic.md 25.20 C5: sum of the shooter-quality weights (finish, dribbling, vision). */
  shooterQualityWeight: 0.74,
  /** Share of the old power-shot skill bonus kept on top of xG. */
  // logic.md 8.2 SK8: skill shots score clearly more again (SK7 had 0.25).
  skillBonusShare: 0.6,
  maxGoalChance: 0.92,
  /** Aim error added per metre of distance (pitch units). */
  errorPerMeter: 0.1,
  /**
   * logic.md 30 BL12: the aim error in height as a share of the error radius,
   * for a shot from heightErrorFullMeters; it grows with the distance (the
   * same error of angle climbs further) between the two bounds. 0.9 at every
   * distance before, when only over-hit power shots went over: 61.5 % of all
   * shots were on target. The same radius, so pressure, accuracy and the shot
   * type move it; a shot aimed high has less room under the bar. Measured
   * with a flat 2.6: 54 % of the shots from 8-12 m missed, so close shots
   * keep the old share. 2.6 at 20 m (cap 4): 46.2 % on target; 3.1 (cap 4.5):
   * 44-45.5 %; 3.8 (cap 5): 43.3 % and 44.3 % on the two seeds; 4.2 (cap 5.5)
   * was the value kept until 25.61.
   */
  // logic.md 25.61 SB9: was 4.2 (cap 5.5): with the ball kept better 46 % were on target.
  heightErrorShare: 5.2,
  heightErrorFullMeters: 20,
  /** SB9: above 1 the extra error is for shots from range; close in it stays as it was. */
  heightErrorCurve: 1.25,
  heightErrorShareMin: 0.9,
  heightErrorShareMax: 6.2,
});

/** BL12: share of the error radius that the height error spans, by distance. */
export function getShotHeightErrorShare(distanceToGoal: number) {
  const balance = SHOT_CONVERSION_BALANCE;
  return clamp(
    balance.heightErrorShare *
      (distanceToGoal / balance.heightErrorFullMeters) ** balance.heightErrorCurve,
    balance.heightErrorShareMin,
    balance.heightErrorShareMax,
  );
}

export function getRoleMaxShotDistance(
  role: ReturnType<typeof normalizeRole>,
  hasPowerShotSkill: boolean,
) {
  const normal =
    role === "ST"
      ? 25
      : role === "W"
        ? 23
        : role === "CM"
          ? 22
          : role === "DM"
            ? 20
            : role === "FB"
              ? 19
              : role === "CB"
                ? 18
                : 10;

  return hasPowerShotSkill ? Math.min(29.5, normal + 4.5) : normal;
}

export function chooseShotTarget(ball: TrajectoryPoint, possession: Side, nextTick: number) {
  const random = createDeterministicSkillRandom(nextTick, Math.round(ball.x * 100 + ball.y));
  const goalY = possession === "home" ? 4 : 96;
  const isLeft = ball.x < 50;
  const zones = getShotTargetZones(ball, possession, isLeft ? "FAR_POST_SHOT" : "PLACED_SHOT");
  const picked = weightedPickTopTargets(
    zones.map((zone) => ({
      ...zone,
      score:
        (zone.zone.includes("corner") ? 0.72 : 0.48) +
        (zone.zone === "far post" || zone.zone === "across-goal finish" ? 0.24 : 0) +
        random() * 0.08,
    })),
    random,
  );

  return {
    x: clamp(picked.point.x + (random() - 0.5) * 1.8, 36, 64),
    y: goalY,
  };
}

export function chooseShotType(input: {
  shooter: InternalLineupPlayer;
  role: ReturnType<typeof normalizeRole>;
  ball: TrajectoryPoint;
  possession: Side;
  keeperPosition: TrajectoryPoint;
  pressure: { distance: number; score: number };
  distanceToGoal: number;
  angleScore: number;
  latestEvent: EMatchEvent | null;
  hasThunderShot: boolean;
  hasKaiserShot: boolean;
  /** logic.md 25.56 ST1: room to swing the leg. */
  hasRoomToStrike: boolean;
  random: () => number;
  /** logic.md 5.10 PB6: chips against an Offensive Goalkeeper (1 = as before). */
  chipExposure?: number;
}): ShotType {
  if (input.hasKaiserShot) return "KAISER_SHOT";
  if (input.hasThunderShot) return "POWER_SHOT";

  const goalY = input.possession === "home" ? 4 : 96;
  const wide = Math.abs(input.ball.x - 50) > 18;
  const close = input.distanceToGoal <= 14;
  const keeperAdvanced = Math.abs(input.keeperPosition.y - goalY) > 12;
  const firstTimeWindow =
    input.latestEvent === EMatchEvent.PASS || input.latestEvent === EMatchEvent.CORNER_KICK;
  const scores: Array<{ type: ShotType; score: number }> = [
    {
      type: "POWER_SHOT",
      score: input.hasRoomToStrike
        ? 0.28 +
          clamp((input.distanceToGoal - 16) / 18, 0, 0.28) +
          (input.role === "CM" || input.role === "ST" ? 0.1 : 0)
        : 0,
    },
    {
      type: "PLACED_SHOT",
      score:
        0.42 +
        input.angleScore * 0.24 +
        clamp((24 - input.distanceToGoal) / 22, 0, 0.18) +
        (input.role === "ST" || input.role === "W" ? 0.06 : 0),
    },
    {
      type: "NORMAL_SHOT",
      score: 0.36 + (close ? 0.2 : 0) + input.pressure.score * 0.2,
    },
    {
      type: "CHIP_SHOT",
      score:
        (keeperAdvanced && input.distanceToGoal <= 22 ? 0.5 * (input.chipExposure ?? 1) : 0.04) -
        (input.pressure.score > 0.65 ? 0.16 : 0),
    },
    {
      type: "FAR_POST_SHOT",
      score: 0.26 + (wide ? 0.34 : 0) + input.angleScore * 0.08,
    },
    {
      type: "FIRST_TIME_SHOT",
      score: (firstTimeWindow ? 0.34 : 0.06) + (close ? 0.16 : 0) + input.pressure.score * 0.08,
    },
  ];

  return weightedPickTopTargets(scores, input.random, 3).type;
}

export function chooseShotTargetPlan(input: {
  shooter: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  possession: Side;
  ball: TrajectoryPoint;
  previousPositionState: PositionState;
  keeperPosition: TrajectoryPoint;
  shotType: ShotType;
  pressure: { distance: number; score: number };
  distanceToGoal: number;
  angleScore: number;
  random: () => number;
  /** KS4: skill shots are aimed more precisely. */
  errorScale?: number;
  /** TV4: the aim moves this far toward the middle of the goal (units). */
  aimInsetUnits?: number;
  /** logic.md 25.38 WF3: a weak-foot strike is hit softer. */
  speedScale?: number;
}): {
  zone: ShotTargetZone;
  /** logic.md 25.40 GK2: how high the chosen zone is; read off the pick, no draw of its own. */
  height: ShotHeightProfile;
  score: number;
  lane: ReturnType<typeof evaluateShotLane>;
  metadata: ShotMetadata;
} {
  const candidates = getShotTargetZones(input.ball, input.possession, input.shotType).map(
    (candidate) => {
      const lane = evaluateShotLane({
        from: input.ball,
        to: candidate.point,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const score =
        candidate.baseScore +
        scoreTargetForShooterPosition(candidate.zone, input.ball) +
        scoreTargetForShotType(candidate.zone, input.shotType) +
        (input.shotType === "NORMAL_SHOT"
          ? scoreNormalShotHeight(
              candidate.height,
              input.distanceToGoal,
              input.shooter.raw.stats.finish,
            )
          : 0) +
        scoreTargetAgainstKeeper({
          zone: candidate.zone,
          point: candidate.point,
          ball: input.ball,
          possession: input.possession,
          keeperPosition: input.keeperPosition,
          shotType: input.shotType,
        }) +
        lane.score * 0.22 +
        input.angleScore * candidate.angleWeight -
        input.pressure.score * candidate.pressurePenalty -
        clamp((input.distanceToGoal - 24) / 22, 0, 0.2) * candidate.longRangePenalty;

      return { ...candidate, lane, score: clamp(score, 0.01, 1.5) };
    },
  );
  // logic.md 25.56 ST2: a plain shot goes low, at body height or high: more of the aims stay open.
  const selected = weightedPickTopTargets(
    candidates,
    input.random,
    input.shotType === "NORMAL_SHOT" ? 5 : 3,
  );
  const aimInset = input.aimInsetUnits ?? 0;
  const aimPoint = aimInset
    ? {
        ...selected.point,
        x: selected.point.x + Math.sign(50 - selected.point.x) * Math.min(aimInset, Math.abs(50 - selected.point.x)),
      }
    : selected.point;
  const shooterMotion = input.previousPositionState.players.get(input.shooter.userPlayerId);
  const accuracy = calculateShotAccuracy({
    shooter: input.shooter,
    ball: input.ball,
    possession: input.possession,
    distanceToGoal: input.distanceToGoal,
    pressure: input.pressure,
    shotType: input.shotType,
    angleScore: input.angleScore,
    shooterVelocity: {
      x: Number(shooterMotion?.vx ?? 0),
      y: Number(shooterMotion?.vy ?? 0),
    },
  });
  const finalTarget = applyShotError({
    originalTarget: aimPoint,
    ball: input.ball,
    possession: input.possession,
    distanceToGoal: input.distanceToGoal,
    pressure: input.pressure,
    shotType: input.shotType,
    accuracy,
    random: input.random,
    errorScale: input.errorScale,
  });
  const shotSpeed =
    calculateShotSpeed(input.shotType, input.distanceToGoal) * (input.speedScale ?? 1);
  const saveDifficulty = calculateSaveDifficulty({
    finalTarget,
    ball: input.ball,
    possession: input.possession,
    keeperPosition: input.keeperPosition,
    shotType: input.shotType,
    shotSpeed,
    distanceToGoal: input.distanceToGoal,
    keeper: input.defending.find((player) => player.role === "GK") ?? input.defending[0],
  });
  const isOnTarget = isShotOnTarget(finalTarget, input.possession);
  const onTargetProbability = estimateShotOnTargetProbability({
    // KS4: the skill's smaller aim error counts here too, or the anchored goal
    // chance below is divided by a share of shots on target that is too low.
    errorScale: input.errorScale,
    originalTarget: aimPoint,
    ball: input.ball,
    possession: input.possession,
    distanceToGoal: input.distanceToGoal,
    pressure: input.pressure,
    shotType: input.shotType,
    accuracy,
  });
  const expectedGoalValue = calculateExpectedGoalValue({
    isOnTarget,
    saveDifficulty,
    shotType: input.shotType,
    distanceToGoal: input.distanceToGoal,
    angleScore: input.angleScore,
    pressure: input.pressure,
  });

  return {
    zone: selected.zone,
    height: selected.height,
    score: selected.score,
    lane: selected.lane,
    metadata: {
      shooterId: input.shooter.userPlayerId,
      shotType: input.shotType,
      targetZone: selected.zone,
      originalTarget: selected.point,
      finalTargetAfterError: finalTarget,
      shotSpeed,
      accuracy,
      difficulty: clamp(saveDifficulty * 0.72 + (1 - accuracy) * 0.28, 0, 1),
      expectedGoalValue,
      isOnTarget,
      onTargetProbability,
      isSaveable: isOnTarget,
      saveDifficulty,
      missReason: isOnTarget ? null : getShotMissReason(finalTarget, input.possession),
      goalkeeperPosition: input.keeperPosition,
      goalkeeperReactionDifficulty: saveDifficulty,
      goalkeeperAction: "none",
      goalkeeperTarget: null,
    },
  };
}

function getShotTargetZones(
  ball: TrajectoryPoint,
  possession: Side,
  shotType: ShotType,
): Array<{
  zone: ShotTargetZone;
  point: TrajectoryPoint;
  height: ShotHeightProfile;
  baseScore: number;
  angleWeight: number;
  pressurePenalty: number;
  longRangePenalty: number;
}> {
  const goalY = possession === "home" ? 4 : 96;
  const leftPostX = 41.5;
  const rightPostX = 58.5;
  const nearPostX = ball.x < 50 ? leftPostX : rightPostX;
  const farPostX = ball.x < 50 ? rightPostX : leftPostX;
  const farCornerX = ball.x < 50 ? 57.8 : 42.2;
  const nearCornerX = ball.x < 50 ? 42.2 : 57.8;
  const highY = clamp(goalY - attackDirection(possession) * 0.9, 2, 98);
  const lowY = clamp(goalY + attackDirection(possession) * 0.4, 2, 98);
  const chipY = clamp(goalY - attackDirection(possession) * 1.5, 1, 99);
  const zones: Array<{
    zone: ShotTargetZone;
    point: TrajectoryPoint;
    height: ShotHeightProfile;
    baseScore: number;
    angleWeight: number;
    pressurePenalty: number;
    longRangePenalty: number;
  }> = [
    {
      zone: "top-left corner",
      point: { x: leftPostX + 1.2, y: highY },
      height: "high",
      baseScore: 0.42,
      angleWeight: 0.16,
      pressurePenalty: 0.18,
      longRangePenalty: 0.35,
    },
    {
      zone: "top-right corner",
      point: { x: rightPostX - 1.2, y: highY },
      height: "high",
      baseScore: 0.42,
      angleWeight: 0.16,
      pressurePenalty: 0.18,
      longRangePenalty: 0.35,
    },
    {
      zone: "bottom-left corner",
      point: { x: leftPostX + 0.9, y: lowY },
      height: "low",
      baseScore: 0.48,
      angleWeight: 0.18,
      pressurePenalty: 0.12,
      longRangePenalty: 0.24,
    },
    {
      zone: "bottom-right corner",
      point: { x: rightPostX - 0.9, y: lowY },
      height: "low",
      baseScore: 0.48,
      angleWeight: 0.18,
      pressurePenalty: 0.12,
      longRangePenalty: 0.24,
    },
    {
      zone: "center-low",
      point: { x: 50, y: lowY },
      height: "low",
      baseScore: 0.16,
      angleWeight: 0.08,
      pressurePenalty: -0.04,
      longRangePenalty: 0.08,
    },
    {
      zone: "center-high",
      point: { x: 50, y: highY },
      height: "high",
      baseScore: 0.12,
      angleWeight: 0.06,
      pressurePenalty: -0.02,
      longRangePenalty: 0.18,
    },
    {
      zone: "near post",
      point: { x: nearPostX, y: lowY },
      height: "mid",
      baseScore: 0.24,
      angleWeight: 0.1,
      pressurePenalty: 0.06,
      longRangePenalty: 0.22,
    },
    {
      zone: "far post",
      point: { x: farPostX, y: lowY },
      height: "mid",
      baseScore: 0.36,
      angleWeight: 0.12,
      pressurePenalty: 0.08,
      longRangePenalty: 0.18,
    },
    {
      zone: "across-goal finish",
      point: { x: farCornerX, y: lowY },
      height: "low",
      baseScore: 0.34,
      angleWeight: 0.14,
      pressurePenalty: 0.08,
      longRangePenalty: 0.22,
    },
    {
      zone: "low driven shot",
      point: { x: farCornerX, y: lowY },
      height: "low",
      baseScore: 0.22,
      angleWeight: 0.12,
      pressurePenalty: 0.06,
      longRangePenalty: 0.32,
    },
    {
      zone: "high powerful shot",
      point: { x: Math.abs(ball.x - 50) > 12 ? nearCornerX : farCornerX, y: chipY },
      height: shotType === "CHIP_SHOT" ? "chip" : "high",
      baseScore:
        shotType === "POWER_SHOT" || shotType === "KAISER_SHOT" || shotType === "CHIP_SHOT"
          ? 0.5
          : 0.2,
      angleWeight: 0.08,
      pressurePenalty: 0.2,
      longRangePenalty: shotType === "POWER_SHOT" || shotType === "KAISER_SHOT" ? 0.12 : 0.3,
    },
  ];

  return zones;
}

function weightedPickTopTargets<T extends { score: number }>(
  candidates: T[],
  random: () => number,
  topCount = 3,
): T {
  const ranked = [...candidates]
    .filter((candidate) => Number.isFinite(candidate.score) && candidate.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, Math.max(1, topCount));
  const total = ranked.reduce((sum, candidate) => sum + candidate.score, 0);
  let roll = random() * total;

  for (const candidate of ranked) {
    roll -= candidate.score;
    if (roll <= 0) return candidate;
  }

  return ranked[0] ?? candidates[0];
}

function scoreTargetForShooterPosition(zone: ShotTargetZone, ball: TrajectoryPoint) {
  const lateral = Math.abs(ball.x - 50);
  const wide = lateral > 18;
  const central = lateral <= 12;

  if (wide && (zone === "far post" || zone === "across-goal finish")) return 0.3;
  if (wide && zone === "near post") return 0.14;
  if (wide && zone === "low driven shot") return 0.12;
  if (central && zone.includes("corner")) return 0.26;
  if (central && (zone === "center-low" || zone === "center-high")) return -0.12;
  if (lateral > 28 && zone.includes("top")) return -0.08;
  return 0;
}

/**
 * logic.md 25.56 ST2: how high a plain shot is aimed. Close in, and by a good
 * finisher, more often along the ground; from further out it climbs.
 */
function scoreNormalShotHeight(height: ShotHeightProfile, distanceToGoal: number, finish: number) {
  const far = clamp((distanceToGoal - 10) / 20, 0, 1);
  const finishing = clamp((finish - 70) / 100, -0.2, 0.3);
  if (height === "low") return 0.12 - far * 0.16 + finishing * 0.2;
  if (height === "mid") return 0.3;
  return -0.12 + far * 0.14 - finishing * 0.2;
}

function scoreTargetForShotType(zone: ShotTargetZone, shotType: ShotType) {
  if (shotType === "POWER_SHOT") {
    return zone === "high powerful shot" ? 0.34 : zone.includes("top") ? 0.12 : -0.02;
  }
  if (shotType === "KAISER_SHOT") {
    return zone === "high powerful shot"
      ? 0.42
      : zone.includes("top")
        ? 0.18
        : zone === "center-high"
          ? 0.12
          : -0.08;
  }
  if (shotType === "PLACED_SHOT") {
    return zone.includes("corner") ? 0.22 : zone.includes("center") ? -0.18 : 0.04;
  }
  if (shotType === "NORMAL_SHOT") return 0;
  if (shotType === "CHIP_SHOT") {
    return zone === "high powerful shot" || zone === "center-high" ? 0.28 : -0.16;
  }
  if (shotType === "FAR_POST_SHOT") {
    return zone === "far post" || zone === "across-goal finish"
      ? 0.34
      : zone === "near post"
        ? -0.04
        : 0;
  }
  if (shotType === "FIRST_TIME_SHOT") {
    return zone.includes("bottom") || zone === "center-low"
      ? 0.12
      : zone.includes("top")
        ? -0.08
        : 0;
  }
  if (shotType === "HEADER_SHOT") {
    return zone.includes("top") || zone === "far post" || zone === "across-goal finish"
      ? 0.2
      : zone.includes("center")
        ? 0.08
        : -0.04;
  }
  return zone.includes("center") || zone === "near post" ? 0.12 : -0.06;
}

function scoreTargetAgainstKeeper(input: {
  zone: ShotTargetZone;
  point: TrajectoryPoint;
  ball: TrajectoryPoint;
  possession: Side;
  keeperPosition: TrajectoryPoint;
  shotType: ShotType;
}) {
  const goalY = input.possession === "home" ? 4 : 96;
  const keeperOffLine = clamp(Math.abs(input.keeperPosition.y - goalY) / 16, 0, 1);
  const openSide = clamp(Math.abs(input.point.x - input.keeperPosition.x) / 17, 0, 0.34);
  const centralPenalty = Math.abs(input.point.x - 50) < 4 ? -0.18 : 0;
  const shotFromLeft = input.ball.x < 50;
  const targetFarSide =
    (shotFromLeft && input.point.x > input.keeperPosition.x + 4) ||
    (!shotFromLeft && input.point.x < input.keeperPosition.x - 4);
  const farSideBonus = targetFarSide ? 0.11 : 0;
  const keeperCoversNearPost =
    Math.sign(input.ball.x - 50) === Math.sign(input.keeperPosition.x - 50) &&
    Math.abs(input.keeperPosition.x - input.ball.x) <= 18;
  const nearPostPenalty = keeperCoversNearPost && input.zone === "near post" ? -0.1 : 0;
  const chipBonus =
    input.shotType === "CHIP_SHOT" || input.zone === "center-high" ? keeperOffLine * 0.2 : 0;
  const cornerBonus = input.zone.includes("corner") ? openSide * 0.35 : 0;

  return openSide + farSideBonus + chipBonus + cornerBonus + centralPenalty + nearPostPenalty;
}

function calculateShotAccuracy(input: {
  shooter: InternalLineupPlayer;
  ball: TrajectoryPoint;
  possession: Side;
  distanceToGoal: number;
  pressure: { distance: number; score: number };
  shotType: ShotType;
  angleScore: number;
  shooterVelocity: TrajectoryPoint;
}) {
  const stat = clamp(
    (input.shotType === "HEADER_SHOT"
      ? input.shooter.raw.stats.heading
      : input.shooter.raw.stats.finish) / 100,
    0.35,
    1.15,
  );
  const widePenalty = clamp(Math.abs(input.ball.x - 50) / 42, 0, 0.32);
  const distancePenalty = clamp((input.distanceToGoal - 16) / 30, 0, 0.38);
  const typeModifier =
    input.shotType === "PLACED_SHOT"
      ? 0.07
      : input.shotType === "NORMAL_SHOT"
        ? -0.03
        : input.shotType === "POWER_SHOT"
          ? -0.12
          : input.shotType === "KAISER_SHOT"
            ? -0.08
            : input.shotType === "FIRST_TIME_SHOT"
              ? -0.16
              : input.shotType === "HEADER_SHOT"
                ? -0.12
                : input.shotType === "CHIP_SHOT"
                  ? -0.1
                  : 0;
  const movementPenalty = getShotMovementAccuracyPenalty({
    velocity: input.shooterVelocity,
    balance: input.shooter.raw.stats.balance,
    shotType: input.shotType,
  });

  return clamp(
    0.54 +
      stat * 0.34 +
      input.angleScore * 0.12 +
      typeModifier -
      input.pressure.score * 0.24 -
      widePenalty -
      distancePenalty -
      movementPenalty,
    0.18,
    0.96,
  );
}

function getShotErrorRadius(input: {
  ball: TrajectoryPoint;
  distanceToGoal: number;
  pressure: { distance: number; score: number };
  shotType: ShotType;
  accuracy: number;
}) {
  const wideFactor = clamp(Math.abs(input.ball.x - 50) / 42, 0, 1);
  const typeError =
    input.shotType === "PLACED_SHOT"
      ? 0.8
      : input.shotType === "NORMAL_SHOT"
        ? 1
        : input.shotType === "POWER_SHOT"
          ? 1.22
          : input.shotType === "KAISER_SHOT"
            ? 0.92
            : input.shotType === "FIRST_TIME_SHOT"
              ? 1.35
              : input.shotType === "HEADER_SHOT"
                ? 1.2
                : input.shotType === "CHIP_SHOT"
                  ? 1.18
                  : 1;
  const errorRadius =
    (0.8 +
      input.distanceToGoal * SHOT_CONVERSION_BALANCE.errorPerMeter +
      wideFactor * 1.6 +
      input.pressure.score * 2.2 +
      (1 - input.accuracy) * 4.2) *
    typeError;
  return errorRadius;
}

function applyShotError(input: {
  originalTarget: TrajectoryPoint;
  ball: TrajectoryPoint;
  possession: Side;
  distanceToGoal: number;
  pressure: { distance: number; score: number };
  shotType: ShotType;
  accuracy: number;
  random: () => number;
  errorScale?: number;
}) {
  const goalY = input.possession === "home" ? 4 : 96;
  const direction = attackDirection(input.possession);
  const wideFactor = clamp(Math.abs(input.ball.x - 50) / 42, 0, 1);
  const errorScale = input.errorScale ?? 1;
  const errorRadius = getShotErrorRadius(input) * errorScale;
  const lateralSign = input.ball.x < 50 ? -1 : 1;
  // The same angular error lands further along the goal line on an oblique
  // shot, so tight angles miss more often (plan.md Phase 7).
  const xError =
    (input.random() - 0.5) * errorRadius * 2.1 * getObliqueShotFactor(input.ball, input.possession) +
    lateralSign * wideFactor * 0.45;
  const yError =
    (input.random() - 0.5) * errorRadius * getShotHeightErrorShare(input.distanceToGoal);
  const overHit =
    input.shotType === "POWER_SHOT" ||
    input.shotType === "KAISER_SHOT"
      ? input.random() < clamp((1 - input.accuracy) * 0.45, 0, 0.28) * errorScale
      : false;

  return {
    x: clamp(input.originalTarget.x + xError, 28, 72),
    y: clamp(
      input.originalTarget.y + yError + (overHit ? direction * -3 : 0),
      goalY - 8,
      goalY + 8,
    ),
  };
}

function calculateShotSpeed(shotType: ShotType, distanceToGoal: number) {
  const base =
    shotType === "POWER_SHOT"
      ? 1.28
      : shotType === "KAISER_SHOT"
        ? 1.34
        : shotType === "NORMAL_SHOT"
          ? 1.12
          : shotType === "FAR_POST_SHOT"
            ? 1.06
            : shotType === "FIRST_TIME_SHOT"
              ? 1.14
              : shotType === "HEADER_SHOT"
                ? 0.94
                : shotType === "CHIP_SHOT"
                  ? 0.8
                  : // logic.md 25.56 ST3: curled, not struck: slower than a plain shot.
                    0.94;
  const rangeBoost = clamp(distanceToGoal / 34, 0, 0.16);
  return Number((SHOT_SPEED_UNITS_PER_TICK * (base + rangeBoost)).toFixed(2));
}

function calculateSaveDifficulty(input: {
  finalTarget: TrajectoryPoint;
  ball: TrajectoryPoint;
  possession: Side;
  keeperPosition: TrajectoryPoint;
  shotType: ShotType;
  shotSpeed: number;
  distanceToGoal: number;
  keeper: InternalLineupPlayer;
}) {
  const keeperStat =
    input.keeper.raw.stats.gkKeeping * 0.36 +
    input.keeper.raw.stats.gkReflex * 0.34 +
    input.keeper.raw.stats.gkDiving * 0.2 +
    input.keeper.raw.stats.gkReach * 0.1;
  const cornerDistance = clamp(Math.abs(input.finalTarget.x - 50) / 9, 0, 1);
  const keeperTravel = clamp(distance(input.keeperPosition, input.finalTarget) / 18, 0, 1);
  const closeReaction = clamp((20 - input.distanceToGoal) / 18, 0, 1);
  const speedFactor = clamp(input.shotSpeed / (SHOT_SPEED_UNITS_PER_TICK * 1.45), 0, 1);
  const typeDifficulty =
    input.shotType === "NORMAL_SHOT"
      ? 0.08
      : input.shotType === "POWER_SHOT"
        ? 0.12
        : input.shotType === "KAISER_SHOT"
          ? 0.2
          : input.shotType === "CHIP_SHOT"
            ? Math.abs(input.keeperPosition.y - (input.possession === "home" ? 4 : 96)) > 12
              ? 0.18
              : -0.18
            : input.shotType === "PLACED_SHOT"
              ? 0.18
              : 0;

  return clamp(
    0.18 +
      cornerDistance * 0.26 +
      keeperTravel * 0.22 +
      closeReaction * 0.2 +
      speedFactor * 0.18 +
      typeDifficulty -
      clamp((keeperStat - 58) / 220, -0.08, 0.18),
    0.04,
    0.96,
  );
}

function calculateExpectedGoalValue(input: {
  isOnTarget: boolean;
  saveDifficulty: number;
  shotType: ShotType;
  distanceToGoal: number;
  angleScore: number;
  pressure: { distance: number; score: number };
}) {
  if (!input.isOnTarget) return 0;

  const closeBonus = clamp((22 - input.distanceToGoal) / 24, 0, 0.22);
  const typeBonus =
    input.shotType === "NORMAL_SHOT"
      ? 0.03
      : input.shotType === "PLACED_SHOT"
        ? 0.08
        : input.shotType === "KAISER_SHOT"
          ? 0.08
          : input.shotType === "CHIP_SHOT"
            ? 0.03
            : 0;
  return clamp(
    0.04 +
      input.saveDifficulty * 0.36 +
      input.angleScore * 0.08 +
      closeBonus +
      typeBonus -
      input.pressure.score * 0.08,
    0.01,
    input.distanceToGoal <= 12 ? 0.52 : input.distanceToGoal <= 22 ? 0.38 : 0.2,
  );
}

function getObliqueShotFactor(ball: TrajectoryPoint, possession: Side) {
  const goalY = possession === "home" ? 4 : 96;
  const lateral = Math.abs(ball.x - 50) * 0.68;
  const depth = Math.abs(ball.y - goalY) * 1.05;
  const cosine = depth / Math.max(0.5, Math.hypot(lateral, depth));
  return 1 / Math.max(0.4, cosine);
}

/**
 * Probability that applyShotError keeps the shot on target, from the same
 * uniform error model: across the goal, and under the bar (BL12).
 */
function estimateShotOnTargetProbability(input: {
  originalTarget: TrajectoryPoint;
  ball: TrajectoryPoint;
  possession: Side;
  distanceToGoal: number;
  pressure: { distance: number; score: number };
  shotType: ShotType;
  accuracy: number;
  /** KS4: share of the normal aim error (skill shots). */
  errorScale?: number;
}) {
  const halfRange =
    getShotErrorRadius(input) *
    (input.errorScale ?? 1) *
    1.05 *
    getObliqueShotFactor(input.ball, input.possession);
  const wideFactor = clamp(Math.abs(input.ball.x - 50) / 42, 0, 1);
  const centre = input.originalTarget.x + (input.ball.x < 50 ? -1 : 1) * wideFactor * 0.45;
  const overlap = Math.max(
    0,
    Math.min(59.5, centre + halfRange) - Math.max(40.5, centre - halfRange),
  );
  // logic.md 30 BL12: and it has to stay under the bar; an over-hit shot
  // (applyShotError) starts 3 units higher.
  const shortOfLine =
    (input.originalTarget.y - (input.possession === "home" ? 4 : 96)) *
    -attackDirection(input.possession);
  const errorRadius = getShotErrorRadius(input) * (input.errorScale ?? 1);
  const overHitChance =
    input.shotType === "POWER_SHOT" ||
    input.shotType === "KAISER_SHOT"
      ? clamp(clamp((1 - input.accuracy) * 0.45, 0, 0.28) * (input.errorScale ?? 1), 0, 1)
      : 0;
  const underBar =
    (1 - overHitChance) *
      estimateShotUnderBarShare({ shortOfLine, errorRadius, distanceToGoal: input.distanceToGoal }) +
    overHitChance *
      estimateShotUnderBarShare({
        shortOfLine: shortOfLine + 3,
        errorRadius,
        distanceToGoal: input.distanceToGoal,
      });
  return clamp(overlap / Math.max(0.01, 2 * halfRange), 0, 1) * underBar;
}

/**
 * logic.md 30 BL12: share of shots that stay under the bar. The aim sits
 * `shortOfLine` units short of the goal line (higher = further short); a shot
 * more than 3.6 units short has gone over (M5). The height error is uniform
 * over ± errorRadius × getShotHeightErrorShare(distance) / 2, as
 * applyShotError draws it.
 */
export function estimateShotUnderBarShare(input: {
  shortOfLine: number;
  errorRadius: number;
  distanceToGoal: number;
}) {
  const halfRange =
    (Math.max(0, input.errorRadius) * getShotHeightErrorShare(input.distanceToGoal)) / 2;
  if (halfRange <= 0) return input.shortOfLine <= 3.6 ? 1 : 0;
  return clamp(0.5 + (3.6 - input.shortOfLine) / (2 * halfRange), 0, 1);
}

function isShotOnTarget(target: TrajectoryPoint, possession: Side) {
  const goalY = possession === "home" ? 4 : 96;
  const reachesGoalLine = possession === "home" ? target.y <= goalY + 3.6 : target.y >= goalY - 3.6;
  return target.x >= 40.5 && target.x <= 59.5 && reachesGoalLine;
}

function getShotMissReason(target: TrajectoryPoint, possession: Side) {
  if (target.x < 40.5) return "wide-left";
  if (target.x > 59.5) return "wide-right";
  const goalY = possession === "home" ? 4 : 96;
  if (possession === "home" ? target.y > goalY + 3.6 : target.y < goalY - 3.6) return "under-hit";
  return "off-target";
}

export function buildShotBallPath(input: {
  from: TrajectoryPoint;
  aimTarget: TrajectoryPoint;
  impactTarget?: TrajectoryPoint;
  endTarget: TrajectoryPoint;
  possession: Side;
  outcome: "goal" | "save" | "miss";
  shotType: ShotType;
  skill: EPlayerSkill | null;
  random: () => number;
  /** logic.md 25.56 ST3: how much a curled shot bends (1 = average). */
  curl?: number;
}): TrajectoryPoint[] {
  const direction = attackDirection(input.possession);
  const isThunder = input.skill === EPlayerSkill.SHOOT_THUNDER;
  const isKaiser = input.skill === EPlayerSkill.KAISER_SHOT || input.shotType === "KAISER_SHOT";
  const trajectory = resolveShotTrajectory({
    from: input.from,
    aimTarget: input.aimTarget,
    shotType: input.shotType,
    isThunder,
    isKaiser,
    isCrescent: input.skill === EPlayerSkill.CRESCENT_SHOT,
    curl: input.curl ?? 1,
  });

  if (input.outcome === "save") {
    const impactTarget = input.impactTarget ?? input.aimTarget;
    const impactFrames = Math.max(2, FRAMES_PER_ACTION - 2);
    const reboundFrames = Math.max(1, FRAMES_PER_ACTION - impactFrames);

    return Array.from({ length: FRAMES_PER_ACTION }, (_, index) => {
      if (index < impactFrames) {
        const progress = (index + 1) / impactFrames;
        const arc = Math.sin(Math.PI * progress);
        return {
          x: clamp(
            lerp(input.from.x, impactTarget.x, progress) +
              trajectory.curveSide * arc * trajectory.curveStrength,
            3.2,
            96.8,
          ),
          y: clamp(
            lerp(input.from.y, impactTarget.y, progress) -
              direction * arc * trajectory.longitudinalArc,
            3.2,
            96.8,
          ),
        };
      }

      const reboundProgress = (index - impactFrames + 1) / reboundFrames;
      return {
        x: clamp(lerp(impactTarget.x, input.endTarget.x, reboundProgress), 4.1, 95.9),
        y: clamp(lerp(impactTarget.y, input.endTarget.y, reboundProgress), 4.1, 95.9),
      };
    });
  }

  return Array.from({ length: FRAMES_PER_ACTION }, (_, index) => {
    const progress = (index + 1) / FRAMES_PER_ACTION;
    const arc = Math.sin(Math.PI * progress);
    return {
      x: clamp(
        lerp(input.from.x, input.aimTarget.x, progress) +
          trajectory.curveSide * arc * trajectory.curveStrength,
        3.2,
        96.8,
      ),
      y: clamp(
        lerp(input.from.y, input.aimTarget.y, progress) -
          direction * arc * trajectory.longitudinalArc,
        3.2,
        96.8,
      ),
    };
  });
}

function resolveShotTrajectory(input: {
  from: TrajectoryPoint;
  aimTarget: TrajectoryPoint;
  shotType: ShotType;
  isThunder: boolean;
  isKaiser: boolean;
  /** logic.md 8.5 TV4: outside-of-the-foot curler. */
  isCrescent?: boolean;
  curl: number;
}): {
  style: ShotTrajectoryStyle;
  curveSide: number;
  curveStrength: number;
  longitudinalArc: number;
} {
  const shotDistance = distance(input.from, input.aimTarget);
  const lateralTravel = Math.abs(input.aimTarget.x - input.from.x);
  const shooterWidth = Math.abs(input.from.x - 50);

  if (input.isCrescent) {
    // TV4: it bulges out beyond the far post, then bends back in (a "D").
    const curve = getCrescentCurve({ from: input.from, aim: input.aimTarget });
    return { style: "curve", ...curve, longitudinalArc: 0 };
  }

  if (input.shotType === "CHIP_SHOT") {
    return {
      style: "chip",
      curveSide: 0,
      curveStrength: 0,
      longitudinalArc: clamp(shotDistance * 0.2, 3.8, 7.2),
    };
  }

  const shouldCurve =
    !input.isThunder &&
    !input.isKaiser &&
    (input.shotType === "FAR_POST_SHOT" ||
      (input.shotType === "PLACED_SHOT" && shotDistance >= 6));

  if (!shouldCurve) {
    return {
      style: "straight",
      curveSide: 0,
      curveStrength: 0,
      longitudinalArc: 0,
    };
  }

  const lateralDirection = Math.sign(input.aimTarget.x - input.from.x);
  const curveSide = lateralDirection === 0 ? (input.from.x <= 50 ? 1 : -1) : -lateralDirection;
  const baseCurve = input.shotType === "FAR_POST_SHOT" ? 2.2 : 1.6 * input.curl;
  const maximumCurve = input.shotType === "FAR_POST_SHOT" ? 4.8 : 4.2 * input.curl;

  return {
    style: "curve",
    curveSide,
    curveStrength: clamp(
      baseCurve + lateralTravel * 0.08 + shooterWidth * 0.035 + shotDistance * 0.018,
      baseCurve,
      maximumCurve,
    ),
    longitudinalArc: 0,
  };
}

/** logic.md 25.19: how far behind the goal line a missed shot comes to rest. */
const MISSED_SHOT_BEHIND_LINE_UNITS = 2;

/** logic.md 25.56: how far outside the post (metres) a miss crosses the goal line at most. */
export const MISS_WIDTH_BALANCE = Object.freeze({
  shotMeters: 12,
  headerMeters: 8,
  /** Share of that width left alone; what is wider is squeezed into the rest. */
  freeShare: 0.6,
  /** Units it may drift further behind the line. */
  driftUnits: 4,
});
const POST_FROM_CENTRE_UNITS = 3.66 / 0.68;

/** A ball that goes past the post does so near the goal, not by the corner flag. */
function limitMissWidth(x: number, maximumMeters: number): number {
  const wide = (Math.abs(x - 50) - POST_FROM_CENTRE_UNITS) * 0.68;
  const free = maximumMeters * MISS_WIDTH_BALANCE.freeShare;
  if (wide <= free) return x;
  const rest = maximumMeters - free;
  const over = wide - free;
  const meters = free + (rest * over) / (over + rest);
  return 50 + Math.sign(x - 50) * (POST_FROM_CENTRE_UNITS + meters / 0.68);
}

/**
 * logic.md 25.19 M1–M3: the depth error of a shot is height, so a miss never
 * stops short in the box: it flies on along its line until it is behind the
 * goal line (over the bar, or wide).
 */
export function carryMissBehindGoalLine(
  from: TrajectoryPoint,
  aim: TrajectoryPoint,
  possession: Side,
  shotType?: ShotType,
): TrajectoryPoint {
  const direction = attackDirection(possession);
  const goalY = possession === "home" ? 4 : 96;
  const behindY = goalY + direction * MISSED_SHOT_BEHIND_LINE_UNITS;
  const endY = (aim.y - behindY) * direction >= 0 ? aim.y : behindY;
  const maximumMeters =
    shotType === "HEADER_SHOT" ? MISS_WIDTH_BALANCE.headerMeters : MISS_WIDTH_BALANCE.shotMeters;
  const deltaY = aim.y - from.y;
  const toLine = (goalY - from.y) * direction;
  if (deltaY * direction <= 0.01 || toLine <= 0.01) {
    return { x: limitMissWidth(aim.x, maximumMeters), y: endY };
  }
  const lineX = from.x + ((aim.x - from.x) * (goalY - from.y)) / deltaY;
  const crossX = limitMissWidth(lineX, maximumMeters);
  const drift = ((crossX - from.x) * (endY - goalY)) / (goalY - from.y);
  return {
    x: clamp(
      crossX + clamp(drift, -MISS_WIDTH_BALANCE.driftUnits, MISS_WIDTH_BALANCE.driftUnits),
      2,
      98,
    ),
    y: endY,
  };
}

/** M5: a miss aimed between the posts that did not reach the line went over the bar. */
export function isOverTheBar(aim: TrajectoryPoint) {
  return aim.x >= 40.5 && aim.x <= 59.5;
}

export function getShotLabel(
  shotType: ShotType,
  outcome: "goal" | "save" | "catch" | "miss",
  distanceToGoal: number,
  overTheBar = false,
) {
  const prefix =
    shotType === "POWER_SHOT"
      ? "sut cang"
      : shotType === "KAISER_SHOT"
        ? "cu sut Kaiser"
        : shotType === "PLACED_SHOT"
          ? "cua long"
          : shotType === "CHIP_SHOT"
            ? "lob bong"
            : shotType === "FAR_POST_SHOT"
              ? "sut cheo goc xa"
              : shotType === "FIRST_TIME_SHOT"
                ? "dut diem mot cham"
                : shotType === "HEADER_SHOT"
                  ? "danh dau"
                  : "sut";

  if (outcome === "goal")
    return distanceToGoal > 28 ? `${prefix} tu xa ghi ban` : `${prefix} ghi ban`;
  if (outcome === "catch") return `${prefix}, thu mon bat gon`;
  if (outcome === "save") return `${prefix}, thu mon cuu thua`;
  return overTheBar ? `${prefix} vot xa ngang` : `${prefix} ra ngoai`;
}

export function evaluateShotLane(input: {
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const blockers = input.defending
    .filter((player) => player.role !== "GK")
    .map((defender) => {
      const position =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      return {
        distance: distanceToSegment(position, input.from, input.to),
        blockerDistanceToBall: distance(position, input.from),
      };
    })
    .sort(
      (left, right) =>
        left.distance - right.distance || left.blockerDistanceToBall - right.blockerDistanceToBall,
    );
  const closest = blockers[0];

  if (!closest) {
    return { score: 1, distance: Number.POSITIVE_INFINITY, blockerDistanceToBall: 99 };
  }

  return {
    score: clamp((closest.distance - 3) / 15, 0, 1),
    distance: closest.distance,
    blockerDistanceToBall: closest.blockerDistanceToBall,
  };
}

export function evaluateShotAngle(ball: TrajectoryPoint, possession: Side) {
  const goalY = possession === "home" ? 4 : 96;
  const distanceY =
    (Math.max(1, Math.abs(ball.y - goalY)) / PITCH_COORDINATE_MAX) * PITCH_LENGTH_METERS;
  const lateral = (Math.abs(ball.x - 50) / PITCH_COORDINATE_MAX) * PITCH_WIDTH_METERS;

  return clamp(1 - lateral / (distanceY * 0.8 + 12), 0, 1);
}
