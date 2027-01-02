/**
 * Shot action: shoot-or-pass decision and the full shot resolution.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import { applyKeeperStyleCloseSave, getKeeperStyleChipExposure } from "./match-player-style.util";
import { EMatchEvent } from "./enums";
import { getShotRangeMeters } from "./match-shot-range.util";
import { getDefenderCoverage, getOpenGoalFactor } from "./match-keeper-angle.util";
import { resolveDefenseAwareness } from "src/modules/player/player-stats.util";
import { getCloseDownBlockChance } from "./match-shot-selection.util";
import { getTowardWeakSide, resolveShotFoot } from "./match-foot.util";
import {
  CRESCENT_SHOT_BALANCE,
  getIronGripCatchChance,
  getIronGripRescueChance,
  IRON_GRIP_BALANCE,
  isCrescentShotSpot,
  isSkillShotWorthIt,
  getSkillLabel,
  resolveSkillActivation,
  TrajectoryPoint,
} from "./match-skills.util";
import {
  buildReboundPath,
  type MatchOutcomeCode,
  resolveBlockedShot,
  resolveKeeperParry,
  resolveWoodwork,
} from "./match-rebound.util";
import { type AttackingShotStyle, ATTACKING_AI_BALANCE } from "./match-attacking-ai.util";
import { getMatchActionDurationMs } from "./match-flow.util";
import type {
  Side,
  ShotType,
  ShotMetadata,
  MatchShotHeight,
  KeeperReactionAction,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import { SHOT_CADENCE_TICKS, FRAMES_PER_ACTION } from "./match-constants";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  getPlayerPosition,
  distance,
  distanceToSegment,
  closestPointOnSegment,
  moveToward,
  pitchDistanceMeters,
  normalizeRole,
  attackDirection,
  lerp,
  clamp,
} from "./match-geometry.util";
import {
  getActiveStyleOf,
  getClampedPlayerAiTendency,
  inferPreferredFoot,
  createSkillContext,
  addSkillCharge,
  getChargedSkill,
} from "./match-player.util";
import {
  getKeeperHandling,
  getParryLabel,
  calculateKeeperCatchChance,
  buildKeeperReactionAction,
} from "./match-keeper.util";
import {
  SHOT_CONVERSION_BALANCE,
  getRoleMaxShotDistance,
  chooseShotType,
  chooseShotTargetPlan,
  buildShotBallPath,
  carryMissBehindGoalLine,
  isOverTheBar,
  getShotLabel,
  evaluateShotLane,
  evaluateShotAngle,
} from "./match-shot.util";
import {
  evaluatePassLane,
  evaluateTeammateAvailability,
  evaluateBallPressure,
} from "./match-pass.util";
import { evaluateForwardCarrySpace } from "./match-duel.util";
import { getCurlQuality, hasRoomToStrike } from "./match-shot-type.util";

export function resolveDebugShotAction(
  input: {
    shooter: InternalLineupPlayer;
    attacking: InternalLineupPlayer[];
    defending: InternalLineupPlayer[];
    possession: Side;
    ball: TrajectoryPoint;
    previousPositionState: PositionState;
    nextTick: number;
    latestEvent: EMatchEvent | null;
    forcedShotStyle?: AttackingShotStyle;
    /** xG the utility AI estimated for this shot; anchors the goal chance (plan.md 1.3). */
    forcedExpectedGoal?: number;
  },
  canReleaseBall = true,
): {
  event: EMatchEvent;
  label: string;
  target: TrajectoryPoint;
  ballPath: TrajectoryPoint[];
  shotQuality: number;
  distanceToGoal: number;
  isGoal: boolean;
  keeper: InternalLineupPlayer;
  skill: EPlayerSkill | null;
  skillLabel: string | null;
  /** logic.md 8.5 IG6: the keeper used Iron Grip on this shot. */
  keeperSkill?: EPlayerSkill | null;
  shotMetadata: ShotMetadata;
  /** logic.md 25.40 GK2: how high the shot is drawn (`over`: a miss over the bar). */
  shotHeight: MatchShotHeight;
  keeperAction: KeeperReactionAction | null;
  forceAttachBall?: boolean;
  forceLooseBall?: boolean;
  durationMsOverride?: number;
  outcome?: MatchOutcomeCode;
  /** The defender in the way and where he met the ball. */
  blocker?: { player: InternalLineupPlayer; contact: TrajectoryPoint };
} | null {
  if (!canReleaseBall) {
    return null;
  }

  if (normalizeRole(input.shooter.role) === "GK") {
    return null;
  }

  const keeper = input.defending.find((player) => player.role === "GK") ?? input.defending[0];
  const attackDirectionValue = attackDirection(input.possession);
  const goalY = input.possession === "home" ? 4 : 96;
  const role = normalizeRole(input.shooter.role);
  const shootBias = getClampedPlayerAiTendency(input.shooter, "shootBias", 1, 0.65, 1.8);
  const passBias = getClampedPlayerAiTendency(input.shooter, "passBias", 1, 0.45, 1.4);
  const riskTaking = getClampedPlayerAiTendency(input.shooter, "riskTaking", 0.5, 0, 1);
  const goalCenter = { x: 50, y: goalY };
  const distanceToGoal = pitchDistanceMeters(input.ball, goalCenter);
  const keeperPosition = getPlayerPosition(input.previousPositionState, keeper);
  const pressure = evaluateBallPressure({
    actor: input.shooter,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const forwardCarrySpace = evaluateForwardCarrySpace({
    actor: input.shooter,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const angleScore = evaluateShotAngle(input.ball, input.possession);
  const baseMaxShotDistance = getRoleMaxShotDistance(role, false);
  const centralPenalty = clamp(Math.abs(input.ball.x - goalCenter.x) / 40, 0, 0.22);
  const composurePenalty = pressure.distance <= 2.5 ? 0.18 : pressure.score * 0.08;
  const pressureUrgency = pressure.distance <= 3.2 && distanceToGoal <= 24 ? 0.08 : 0;
  const roleConfidence = role === "ST" ? 0.16 : role === "W" ? 0.1 : role === "CM" ? 0.05 : 0;
  const aiShotConfidence = clamp((shootBias - 1) * 0.12 + (riskTaking - 0.5) * 0.06, -0.05, 0.14);
  const closeRangeBonus = distanceToGoal <= 18 ? 0.22 : distanceToGoal <= 26 ? 0.14 : 0;
  const decisionRoll =
    ((input.nextTick * 23 + input.shooter.userPlayerId * 17 + Math.round(input.ball.x * 3)) % 100) /
    100;
  const skillRandom = createDeterministicSkillRandom(input.nextTick, input.shooter.userPlayerId);
  const shootSkillChargeMultiplier = getClampedPlayerAiTendency(
    input.shooter,
    "shootSkillChargeMultiplier",
    1,
    0.6,
    2,
  );
  // logic.md 8.3 KS1: a charged shooting skill is kept for a shot worth it.
  const defenderCoverage = getDefenderCoverage({
    shooter: input.ball,
    goal: { x: 50, y: goalY },
    defenders: input.defending
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => getPlayerPosition(input.previousPositionState, player)),
  });
  const chargedShotSkill = getChargedSkill(input.shooter, "shoot");
  // logic.md 8.5 TV1: the curler is played from the inside channel or the flank.
  const isCrescentCharged = chargedShotSkill === EPlayerSkill.CRESCENT_SHOT;
  const crescentSpotOk =
    !isCrescentCharged ||
    isCrescentShotSpot({ ballX: input.ball.x, goalMeters: distanceToGoal });
  const skill =
    chargedShotSkill &&
    // logic.md 25.56 ST5: a shooting skill is struck with the foot.
    input.forcedShotStyle !== "header" &&
    crescentSpotOk &&
    distanceToGoal <= SHOT_SKILL_BALANCE.maxMeters &&
    // TV1: the curler bends round bodies, so it tolerates a tighter angle and more cover.
    angleScore >=
      (isCrescentCharged ? CRESCENT_SHOT_BALANCE.minAngleScore : SHOT_SKILL_BALANCE.minAngleScore) &&
    defenderCoverage <=
      (isCrescentCharged ? CRESCENT_SHOT_BALANCE.maxCoverage : SHOT_SKILL_BALANCE.maxCoverage) &&
    // logic.md 8.2 SK9: only on a shot good enough; otherwise a plain shot and the bar is kept.
    isSkillShotWorthIt({
      skill: chargedShotSkill,
      expectedGoal: input.forcedExpectedGoal ?? 0,
      distanceToGoal,
      coverage: defenderCoverage,
    })
      ? chargedShotSkill
      : null;
  const hasThunderShot = skill === EPlayerSkill.SHOOT_THUNDER;
  const hasKaiserShot = skill === EPlayerSkill.KAISER_SHOT;
  const hasPowerShotSkill = hasThunderShot || hasKaiserShot;
  const hasCrescentShot = skill === EPlayerSkill.CRESCENT_SHOT;
  const unmarkedSpace = clamp((pressure.distance - 6) / 12, 0, 1);
  const tightMarkPenalty = clamp((3.2 - pressure.distance) / 3.2, 0, 1);
  const crowdPenalty = clamp((pressure.nearbyCount - 1) * 0.05, 0, 0.16);
  const effectivePressure = {
    ...pressure,
    distance: pressure.distance + (hasThunderShot ? 1.8 : hasKaiserShot ? 1.2 : 0),
    score: clamp(
      pressure.score * (hasThunderShot ? 0.68 : hasKaiserShot ? 0.76 : 1) -
        unmarkedSpace * 0.1 +
        crowdPenalty,
      0,
      1,
    ),
  };
  const technicalRangeAdjustment = clamp((input.shooter.raw.stats.finish - 72) / 14, -2, 2);
  const tendencyRangeAdjustment = clamp((shootBias - 1) * 1.8 + (riskTaking - 0.5) * 0.8, -1, 2);
  const maxShotDistance = clamp(
    getRoleMaxShotDistance(role, hasPowerShotSkill) +
      technicalRangeAdjustment +
      tendencyRangeAdjustment,
    10,
    hasPowerShotSkill ? 30 : 27,
  );
  const distanceScore = getShotDistanceDecisionScore(distanceToGoal, maxShotDistance);
  const locationScore = clamp(distanceScore * 0.78 + angleScore * 0.22, 0, 1);
  // logic.md 25.56 ST1: a driven shot needs room for the back-swing.
  const roomToStrike = hasRoomToStrike(
    input.ball,
    input.defending
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => {
        const motion = input.previousPositionState.players.get(player.userPlayerId);
        return {
          position: getPlayerPosition(input.previousPositionState, player),
          velocity: { x: Number(motion?.vx ?? 0), y: Number(motion?.vy ?? 0) },
          speed: player.raw.stats.speed,
          acceleration: player.raw.stats.acceleration,
        };
      }),
  );
  // TV3: the curler always goes for the far corner.
  const plannedShotType: ShotType = hasCrescentShot
    ? "FAR_POST_SHOT"
    : input.forcedShotStyle
      ? mapUtilityShotType(input.forcedShotStyle, hasThunderShot, hasKaiserShot, roomToStrike)
      : chooseShotType({
          shooter: input.shooter,
          role,
          ball: input.ball,
          possession: input.possession,
          keeperPosition,
          pressure: effectivePressure,
          distanceToGoal,
          angleScore,
          latestEvent: input.latestEvent,
          hasThunderShot,
          hasKaiserShot,
          hasRoomToStrike: roomToStrike,
          random: skillRandom,
          chipExposure: getKeeperStyleChipExposure(getActiveStyleOf(keeper)),
        });
  // logic.md 5.10 PB6 15: an Offensive Goalkeeper caught off his line invites
  // the chip (no draw without that style).
  const chipExposure = keeper.playStyle ? getKeeperStyleChipExposure(getActiveStyleOf(keeper)) : 1;
  const shotType: ShotType =
    chipExposure > 1 &&
    input.forcedShotStyle &&
    !hasCrescentShot &&
    !hasThunderShot &&
    !hasKaiserShot &&
    (plannedShotType === "PLACED_SHOT" ||
      plannedShotType === "NORMAL_SHOT" ||
      plannedShotType === "FIRST_TIME_SHOT") &&
    Math.abs(keeperPosition.y - (input.possession === "home" ? 4 : 96)) > 12 &&
    distanceToGoal <= 22 &&
    skillRandom() < chipExposure - 1
      ? "CHIP_SHOT"
      : plannedShotType;
  // logic.md 25.38 WF1–WF3: which foot strikes it. Headers and skill shots
  // (the skill's own strike, always on the strong foot) are left out.
  const strike =
    shotType === "HEADER_SHOT" || skill != null
      ? null
      : resolveShotFoot({
          weakFoot: input.shooter.raw.feet?.weakFoot,
          pressure: effectivePressure.score,
          firstTime: shotType === "FIRST_TIME_SHOT",
          towardWeak: getTowardWeakSide({
            from: input.ball,
            to: { x: 50, y: goalY },
            preferredFoot: inferPreferredFoot(input.shooter),
            attackDirection: attackDirectionValue,
          }),
          dribbling: input.shooter.raw.stats.dribbling,
          composure: (input.shooter.raw.stats.finish + input.shooter.raw.stats.balance) / 2,
          random: createDeterministicSkillRandom(
            input.nextTick * 61 + 13,
            input.shooter.userPlayerId * 5 + 3,
          ),
        });
  // ST3: how much a curled shot bends: the man and the foot it falls to.
  const curl = getCurlQuality({
    finish: input.shooter.raw.stats.finish,
    technique:
      input.shooter.raw.stats.dribbling * 0.45 +
      input.shooter.raw.stats.lowPass * 0.35 +
      input.shooter.raw.stats.balance * 0.2,
    footFit: strike?.powerScale ?? 1,
  });
  const targetSelection = chooseShotTargetPlan({
    shooter: input.shooter,
    defending: input.defending,
    possession: input.possession,
    ball: input.ball,
    previousPositionState: input.previousPositionState,
    keeperPosition,
    shotType,
    pressure: effectivePressure,
    distanceToGoal,
    angleScore,
    random: skillRandom,
    errorScale:
      (hasPowerShotSkill
        ? SHOT_SKILL_BALANCE.errorShare
        : hasCrescentShot
          ? CRESCENT_SHOT_BALANCE.errorShare
          : 1) * (strike?.errorScale ?? 1),
    // logic.md 8.5 TV4: the banana bends back inside the far post.
    aimInsetUnits: hasCrescentShot ? CRESCENT_SHOT_BALANCE.aimInsetUnits : 0,
    speedScale: strike?.powerScale ?? 1,
  });
  if (strike) {
    targetSelection.metadata.strikingFoot = strike.foot;
    targetSelection.metadata.footShift = strike.shifted;
  }
  const lane = targetSelection.lane;
  const targetScoreBonus = clamp((targetSelection.score - 0.45) * 0.16, -0.04, 0.08);
  const unmarkedShotBonus = clamp(unmarkedSpace * (distanceToGoal <= 24 ? 0.16 : 0.1), 0, 0.16);
  const closePressureShotPenalty = clamp(tightMarkPenalty * 0.14 + crowdPenalty * 0.7, 0, 0.22);
  const rawShotQuality = clamp(
    distanceScore * 0.38 +
      angleScore * 0.28 +
      lane.score * 0.22 +
      targetScoreBonus +
      roleConfidence +
      aiShotConfidence +
      closeRangeBonus -
      centralPenalty -
      closePressureShotPenalty -
      composurePenalty * (hasPowerShotSkill ? 0.62 : 1) +
      unmarkedShotBonus +
      (hasThunderShot ? 0.07 : hasKaiserShot ? 0.06 : 0) +
      pressureUrgency,
    0,
    1,
  );
  const shotQuality = clamp(rawShotQuality * (0.28 + locationScore * 0.72), 0, 1);
  const betterChance = evaluateBetterShotPass({
    shooter: input.shooter,
    attacking: input.attacking,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
    currentShotQuality: shotQuality,
  });
  const betterPassMargin = 0.2 + clamp((shootBias - passBias) * 0.12, -0.08, 0.16);
  const betterPassAvailable = betterChance.score > shotQuality + betterPassMargin;
  const blockedLane =
    lane.distance < (hasThunderShot ? 3.1 : 4.1) &&
    lane.blockerDistanceToBall < (hasThunderShot ? 13 : 17);
  const emergencyShot =
    pressure.distance <= 2.6 && distanceToGoal <= 18 && lane.score >= 0.2 && angleScore >= 0.3;
  const cadenceWindow = input.nextTick % SHOT_CADENCE_TICKS === 0;
  const closeRangeShot =
    distanceToGoal <= 17 &&
    locationScore >= 0.5 &&
    (shotQuality >= 0.3 || decisionRoll < shotQuality * 0.9 * shootBias);
  const standardShot =
    distanceToGoal <= 20.5 &&
    locationScore >= 0.48 &&
    lane.score >= 0.28 &&
    (shotQuality >= 0.54 || decisionRoll < shotQuality * 0.42 * shootBias);
  const selectiveLongShot =
    distanceToGoal > 20.5 &&
    distanceToGoal <= Math.min(maxShotDistance, 24) &&
    locationScore >= 0.5 &&
    angleScore >= 0.58 &&
    lane.score >= 0.62 &&
    pressure.distance >= 5 &&
    shotQuality >= 0.65 &&
    decisionRoll < shotQuality * 0.08 * shootBias;
  const powerSkillLongShot =
    hasPowerShotSkill &&
    distanceToGoal > 21 &&
    distanceToGoal <= maxShotDistance &&
    locationScore >= 0.42 &&
    angleScore >= 0.52 &&
    lane.score >= 0.5 &&
    pressure.distance >= 4 &&
    shotQuality >= 0.58 &&
    decisionRoll < shotQuality * (distanceToGoal <= 24 ? 0.18 : 0.08) * shootBias;
  const positionAllowsShot =
    emergencyShot ||
    closeRangeShot ||
    (cadenceWindow && (standardShot || selectiveLongShot || powerSkillLongShot));
  const preferredFinishingDistance =
    (role === "ST" ? 13.5 : role === "W" ? 15 : 14.5) + (hasPowerShotSkill ? 2.5 : 0);
  const openPathToBetterShot =
    !emergencyShot &&
    distanceToGoal > preferredFinishingDistance + 1.5 &&
    forwardCarrySpace >= 0.46 &&
    pressure.frontDistance >= 6 &&
    pressure.frontNearbyCount <= 1;
  // The utility AI decides when to shoot; the resolver only re-checks the
  // shared role range (match-shot-range.util.ts) with a small margin for
  // ratings the AI derives differently.
  const sharedShotRange = getShotRangeMeters({
    role: input.shooter.role,
    longShots:
      input.shooter.raw.stats.finish * 0.5 +
      input.shooter.raw.stats.kickingPower * 0.35 +
      input.shooter.raw.stats.loftedPass * 0.15,
    hasPowerShotSkill,
  });
  // A defender in the lane blocks the shot with a probability that grows the
  // tighter he stands to it, not every time (plan.md Phase 7). The goal
  // chance below is divided by the chance of getting past him, so blockers
  // are not counted twice (xG already accounts for them).
  // logic.md 25.17 D9–D12: defenders cover part of the goal, height included;
  // the shot is aimed at the rest. KS2: a skill shot goes through bodies.
  const skillBlockShare = hasThunderShot
    ? SHOT_SKILL_BALANCE.thunderBlockShare
    : hasKaiserShot
      ? SHOT_SKILL_BALANCE.kaiserBlockShare
      : 1;
  const coverageBlockChance = clamp(
    defenderCoverage * SHOT_CONVERSION_BALANCE.blockPerCoverage * skillBlockShare,
    0,
    SHOT_CONVERSION_BALANCE.maxBlockChance,
  );
  // logic.md 30 BL13: a defender close in front of the shooter may throw
  // himself at the shot: a chance from where he stands and both players'
  // attributes. Part of the block chance, so the anchor below still gives xG.
  const shotAim = targetSelection.metadata.finalTargetAfterError;
  const closeDown =
    input.defending
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((player) => {
        const position = getPlayerPosition(input.previousPositionState, player);
        const toDefender = {
          x: (position.x - input.ball.x) * 0.68,
          y: (position.y - input.ball.y) * 1.05,
        };
        const toAim = { x: (shotAim.x - input.ball.x) * 0.68, y: (shotAim.y - input.ball.y) * 1.05 };
        const defenderMeters = Math.hypot(toDefender.x, toDefender.y);
        const aimMeters = Math.hypot(toAim.x, toAim.y);
        return {
          player,
          chance:
            getCloseDownBlockChance({
              distanceMeters: defenderMeters,
              lineCosine:
                defenderMeters > 0.05 && aimMeters > 0.05
                  ? (toDefender.x * toAim.x + toDefender.y * toAim.y) / (defenderMeters * aimMeters)
                  : 1,
              defender: {
                tackle: player.raw.stats.tackle,
                defenseAwareness: resolveDefenseAwareness(player.raw.stats),
              },
              shooter: {
                finish: input.shooter.raw.stats.finish,
                dribbling: input.shooter.raw.stats.dribbling,
                balance: input.shooter.raw.stats.balance,
              },
              shotType,
            }) * skillBlockShare,
        };
      })
      .sort(
        (left, right) =>
          right.chance - left.chance || left.player.userPlayerId - right.player.userPlayerId,
      )[0] ?? null;
  const blockChance = clamp(
    coverageBlockChance + (1 - coverageBlockChance) * (closeDown?.chance ?? 0),
    0,
    SHOT_CONVERSION_BALANCE.maxBlockChance,
  );
  const blockRoll = createDeterministicSkillRandom(
    input.nextTick * 29 + 13,
    input.shooter.userPlayerId * 5 + 3,
  )();
  const isBlocked = blockChance > 0 && blockRoll < blockChance;
  // Q1: the AI chose the shot, the role range is only a comfort range for it.
  const shouldShoot = input.forcedShotStyle
    ? distanceToGoal <= Math.max(sharedShotRange, ATTACKING_AI_BALANCE.shotMaximumDistance) + 3
    : distanceToGoal <= maxShotDistance &&
      positionAllowsShot &&
      !openPathToBetterShot &&
      (!blockedLane || hasThunderShot) &&
      (!betterPassAvailable ||
        emergencyShot ||
        shotQuality >= betterChance.score + 0.08 - clamp((shootBias - 1) * 0.08, 0, 0.1));

  const blockedInRange =
    Boolean(input.forcedShotStyle) &&
    distanceToGoal <= Math.max(sharedShotRange, ATTACKING_AI_BALANCE.shotMaximumDistance) + 3 &&
    isBlocked;
  if (blockedInRange) {
    // A shot into a defender is a blocked shot, not a cancelled one: it counts
    // as an attempt and the deflection becomes a loose ball (plan.md 1.3).
    addSkillCharge(input.shooter, EPlayerSkill.SHOOT_THUNDER, Math.round(12 * shootSkillChargeMultiplier));
    addSkillCharge(input.shooter, EPlayerSkill.KAISER_SHOT, Math.round(10 * shootSkillChargeMultiplier));
    // BL13: the roll above the lane's own block chance is the man closing down.
    const blocker =
      closeDown && closeDown.chance > 0 && blockRoll >= coverageBlockChance
        ? closeDown.player
        : findShotBlocker({
            defending: input.defending,
            previousPositionState: input.previousPositionState,
            from: input.ball,
            to: targetSelection.metadata.finalTargetAfterError,
          });
    const aim = targetSelection.metadata.finalTargetAfterError;
    const contact = blocker
      ? closestPointOnSegment(
          getPlayerPosition(input.previousPositionState, blocker),
          input.ball,
          aim,
        )
      : moveToward(input.ball, aim, 4);
    // S11–S13 (logic.md 25.3): back into play, behind for a corner, or held.
    const rebound = resolveBlockedShot({ blocker: contact, goalY, random: skillRandom });
    const isHeld = rebound.outcome === "S13" && blocker != null;
    return {
      event: EMatchEvent.BLOCK,
      outcome: rebound.outcome,
      label: `${blocker ? `bi ${blocker.shortName} chan` : "bi chan"}${
        isHeld ? " gon" : rebound.outcome === "S12" ? " ra ngoai duong bien ngang" : ", bong bat ra"
      }`,
      target: rebound.target,
      ballPath: buildReboundPath({
        incoming: [input.ball],
        contact,
        target: rebound.target,
        frames: FRAMES_PER_ACTION,
        contactShare: 0.55,
      }),
      blocker: blocker ? { player: blocker, contact } : undefined,
      forceAttachBall: isHeld,
      shotQuality,
      distanceToGoal,
      isGoal: false,
      keeper,
      skill: null,
      skillLabel: null,
      shotMetadata: {
        ...targetSelection.metadata,
        isOnTarget: false,
        isSaveable: false,
        missReason: "blocked",
        goalkeeperAction: "none",
        goalkeeperTarget: null,
      },
      shotHeight: targetSelection.height,
      keeperAction: null,
      forceLooseBall: !isHeld,
    };
  }

  if (!shouldShoot) {
    return null;
  }

  addSkillCharge(
    input.shooter,
    EPlayerSkill.SHOOT_THUNDER,
    Math.round(25 * shootSkillChargeMultiplier),
  );
  addSkillCharge(
    input.shooter,
    EPlayerSkill.KAISER_SHOT,
    Math.round(22 * shootSkillChargeMultiplier),
  );
  addSkillCharge(
    input.shooter,
    EPlayerSkill.CRESCENT_SHOT,
    Math.round(22 * shootSkillChargeMultiplier),
  );

  const shooterQuality =
    input.shooter.raw.stats.finish * 0.5 +
    input.shooter.raw.stats.dribbling * 0.16 +
    input.shooter.raw.stats.vision * 0.08;
  const keeperQuality =
    keeper.raw.stats.gkKeeping * 0.44 +
    keeper.raw.stats.gkReflex * 0.34 +
    keeper.raw.stats.gkDiving * 0.22;
  const activation = skill
    ? resolveSkillActivation(skill, createSkillContext(input.shooter, keeper, keeper, skillRandom))
    : null;
  const longShotPenalty = clamp((distanceToGoal - baseMaxShotDistance + 4) / 18, 0, 0.42);
  // D13: a shot that gets past the defenders goes into the open part of the
  // goal; it is not marked down again for them.
  const blockedPenalty = 0;
  const unmarkedGoalBonus =
    clamp(
      unmarkedSpace * (distanceToGoal <= 18 ? 0.18 : distanceToGoal <= 26 ? 0.12 : 0.06),
      0,
      0.18,
    ) + (pressure.nearbyCount === 0 && distanceToGoal <= 24 ? 0.05 : 0);
  const pressureGoalPenalty = clamp(tightMarkPenalty * 0.12 + crowdPenalty * 0.85, 0, 0.24);
  const skillGoalBonus =
    skill === EPlayerSkill.SHOOT_THUNDER
      ? 0.16 + clamp((activation?.attackBonus ?? 0) / 260, 0, 0.08)
      : skill === EPlayerSkill.KAISER_SHOT
        ? 0.14 + clamp((activation?.attackBonus ?? 0) / 280, 0, 0.08)
        : 0;
  const qualityEdge = clamp(
    (shooterQuality + (activation?.attackBonus ?? 0) - keeperQuality + 20) / 140,
    0,
    hasPowerShotSkill ? 0.38 : 0.24,
  );
  // logic.md 25.15: the keeper who has closed the angle saves more, one caught
  // out of position less. The AI weighs shots with the same factor.
  // Softened (^0.6): the keeper's quality and the save difficulty below already
  // count part of what the angle measures.
  // KS3: the keeper reads a skill shot much less well.
  const openGoalFactor = Math.pow(
    getOpenGoalFactor({ shooter: input.ball, keeper: keeperPosition, goal: goalCenter }),
    hasThunderShot
      ? SHOT_SKILL_BALANCE.thunderOpenGoalExponent
      : hasKaiserShot
        ? SHOT_SKILL_BALANCE.kaiserOpenGoalExponent
        : hasCrescentShot
          ? CRESCENT_SHOT_BALANCE.openGoalExponent
          : SHOT_CONVERSION_BALANCE.openGoalExponent,
  );
  const goalChance = clamp(
    openGoalFactor *
      (targetSelection.metadata.expectedGoalValue +
        shotQuality * 0.18 +
      qualityEdge +
      unmarkedGoalBonus +
      skillGoalBonus -
      pressureGoalPenalty -
      composurePenalty * (hasPowerShotSkill ? 0.24 : 0.42) -
      longShotPenalty * (hasPowerShotSkill ? 0.5 : 0.9) -
      blockedPenalty * (hasThunderShot ? 0.72 : hasKaiserShot ? 0.65 : 1.12)),
    targetSelection.metadata.isOnTarget ? 0.02 : 0,
    hasThunderShot
      ? distanceToGoal > 38
        ? 0.22
        : distanceToGoal > 28
          ? 0.42
          : 0.72
      : hasKaiserShot
        ? distanceToGoal > 36
          ? 0.2
          : distanceToGoal > 28
            ? 0.38
            : 0.68
        : distanceToGoal > 30
          ? 0.08
          : distanceToGoal > 24
            ? 0.18 + unmarkedGoalBonus * 0.35
            : 0.46 + unmarkedGoalBonus * 0.45,
  );
  const goalRoll =
    ((input.nextTick * 31 + input.shooter.userPlayerId * 29 + keeper.userPlayerId * 13) % 100) /
    100;
  // When the utility AI chose the shot, the goal chance comes from its xG so
  // decisions and outcomes agree: P(goal) ≈ xG over many shots. Only on-target
  // shots can score, hence the division by the expected on-target share.
  const anchoredGoalChance =
    input.forcedExpectedGoal != null
      ? clamp(
          // Divide by this shot's own on-target probability (angle, distance,
          // pressure) so that, over many shots, P(goal) matches xG.
          ((input.forcedExpectedGoal * SHOT_CONVERSION_BALANCE.goalsPerXg) /
            (Math.max(
              SHOT_CONVERSION_BALANCE.minOnTargetShare,
              targetSelection.metadata.onTargetProbability ??
                SHOT_CONVERSION_BALANCE.expectedOnTargetShare,
            ) *
              Math.max(0.25, 1 - blockChance))) *
            // C5: the shooter's weights add up to less than the keeper's, so
            // rescale before comparing, or equal players lose ~20 points.
            clamp(
              1 +
                (shooterQuality / SHOT_CONVERSION_BALANCE.shooterQualityWeight - keeperQuality) /
                  SHOT_CONVERSION_BALANCE.qualityScale,
              0.75,
              1.3,
            ) +
            // KS5 / SK8: the AI's xG knows nothing of the skill: a skill shot beats
            // the keeper far more often than the plain shot it was rated as, less so from far.
            getSkillShotRangeShare(distanceToGoal, skill) *
              (skillGoalBonus * SHOT_CONVERSION_BALANCE.skillBonusShare +
                (hasThunderShot
                  ? SHOT_SKILL_BALANCE.thunderGoalBonus
                  : hasKaiserShot
                    ? SHOT_SKILL_BALANCE.kaiserGoalBonus
                    : hasCrescentShot
                      ? CRESCENT_SHOT_BALANCE.goalBonus
                      : 0)),
          0.02,
          hasThunderShot ? SHOT_SKILL_BALANCE.thunderMaxGoalChance : SHOT_CONVERSION_BALANCE.maxGoalChance,
        )
      : goalChance;
  // logic.md 5.10 PB6 15: a Defensive Goalkeeper's close-range reflexes (none without the style).
  const effectiveGoalChance = targetSelection.metadata.isOnTarget
    ? keeper.playStyle
      ? applyKeeperStyleCloseSave({
          goalChance: anchoredGoalChance,
          active: getActiveStyleOf(keeper),
          distanceMeters: distanceToGoal,
          reflex: keeper.raw.stats.gkReflex,
        })
      : anchoredGoalChance
    : 0;
  const kaiserFreezeChance =
    hasKaiserShot && targetSelection.metadata.isOnTarget
      ? clamp(
          0.08 +
            targetSelection.metadata.saveDifficulty * 0.18 +
            clamp((shooterQuality - keeperQuality + 12) / 240, 0, 0.1),
          0.08,
          0.34,
        )
      : 0;
  const kaiserFreezeRoll =
    ((input.nextTick * 47 + input.shooter.userPlayerId * 19 + keeper.userPlayerId * 17) % 100) /
    100;
  const keeperFrozenByKaiser =
    hasKaiserShot && goalRoll >= effectiveGoalChance && kaiserFreezeRoll < kaiserFreezeChance;
  // logic.md 8.5 IG2–IG5: a charged keeper goes for a dangerous shot on target;
  // a shot that would have gone in is stopped with a stat-based chance.
  const ironGrip =
    targetSelection.metadata.isOnTarget &&
    (effectiveGoalChance >= IRON_GRIP_BALANCE.minGoalChance ||
      distanceToGoal <= IRON_GRIP_BALANCE.maxMeters) &&
    getChargedSkill(keeper, "save") === EPlayerSkill.IRON_GRIP;
  const ironGripSaves =
    ironGrip &&
    createDeterministicSkillRandom(input.nextTick * 71 + 13, keeper.userPlayerId)() <
      getIronGripRescueChance({ keeperQuality, shotSkill: skill });
  const isGoal = (goalRoll < effectiveGoalChance || keeperFrozenByKaiser) && !ironGripSaves;
  // IG1: every shot on target he faces builds the skill up.
  if (targetSelection.metadata.isOnTarget && !ironGrip) {
    addSkillCharge(keeper, EPlayerSkill.IRON_GRIP, IRON_GRIP_BALANCE.chargePerShotFaced);
  }
  const keeperSkill = ironGrip ? EPlayerSkill.IRON_GRIP : null;
  const goalKeeperAction = buildKeeperReactionAction({
    keeper,
    keeperPosition,
    shotTarget: targetSelection.metadata.finalTargetAfterError,
    possession: input.possession,
    outcome: "dive",
  });

  if (isGoal) {
    return {
      event: EMatchEvent.GOAL,
      label: getShotLabel(shotType, "goal", distanceToGoal),
      target: targetSelection.metadata.finalTargetAfterError,
      ballPath: buildShotBallPath({
        from: input.ball,
        aimTarget: targetSelection.metadata.finalTargetAfterError,
        endTarget: targetSelection.metadata.finalTargetAfterError,
        possession: input.possession,
        outcome: "goal",
        shotType,
        skill,
        random: skillRandom,
        curl,
      }),
      shotQuality,
      distanceToGoal,
      isGoal: true,
      keeper,
      skill,
      skillLabel: skill ? getSkillLabel(skill) : null,
      keeperSkill,
      shotHeight: targetSelection.height,
      keeperAction: keeperFrozenByKaiser ? null : goalKeeperAction,
      durationMsOverride: getMatchActionDurationMs({
        kind: "shot",
        distance: distanceToGoal,
        style: shotType,
        hasSkill: skill != null,
        outcome: "goal",
      }),
      shotMetadata: {
        ...targetSelection.metadata,
        expectedGoalValue: effectiveGoalChance,
        difficulty: clamp(targetSelection.metadata.difficulty + qualityEdge * 0.35, 0, 1),
        goalkeeperAction: keeperFrozenByKaiser ? "none" : "dive",
        goalkeeperTarget: keeperFrozenByKaiser ? keeperPosition : goalKeeperAction.target,
      },
    };
  }

  const savePoint = {
    x: clamp(
      lerp(targetSelection.metadata.finalTargetAfterError.x, keeperPosition.x, 0.22),
      36,
      64,
    ),
    y: clamp(goalY - attackDirectionValue * 4.8, 5, 95),
  };
  const reboundRandom = createDeterministicSkillRandom(
    input.nextTick * 41 + 17,
    input.shooter.userPlayerId * 3 + keeper.userPlayerId,
  );
  const isKeeperSave = targetSelection.metadata.isOnTarget;
  const catchRoll =
    ((input.nextTick * 43 + input.shooter.userPlayerId * 7 + keeper.userPlayerId * 31) % 100) / 100;
  const keeperCatchChance =
    calculateKeeperCatchChance({
      keeper,
      shooterQuality,
      keeperQuality,
      saveDifficulty: targetSelection.metadata.saveDifficulty,
      shotType,
      shotSpeed: targetSelection.metadata.shotSpeed,
      finalTarget: targetSelection.metadata.finalTargetAfterError,
      distanceMeters: distanceToGoal,
    }) *
    (hasThunderShot
      ? 0.55
      : hasKaiserShot
        ? 0.45
        : hasCrescentShot
          ? CRESCENT_SHOT_BALANCE.catchShare
          : 1);
  const isCaught =
    isKeeperSave &&
    catchRoll <
      (ironGrip
        ? getIronGripCatchChance(keeperCatchChance, keeper.raw.stats.gkKeeping)
        : keeperCatchChance);
  // S15–S17: where the ball goes depends on the shot and the keeper's hands.
  const parry =
    isKeeperSave && !isCaught
      ? resolveKeeperParry({
          shotTarget: targetSelection.metadata.finalTargetAfterError,
          savePoint,
          goalY,
          handling: getKeeperHandling(keeper),
          random: reboundRandom,
        })
      : null;
  // S18 / S19: some of the shots that beat the keeper hit the frame.
  const woodwork = isKeeperSave
    ? null
    : resolveWoodwork({
        aim: targetSelection.metadata.finalTargetAfterError,
        goalY,
        random: reboundRandom,
      });
  // logic.md 25.19 M1–M3: a shot that misses always carries over the goal line.
  const missEnd =
    isKeeperSave || woodwork
      ? null
      : carryMissBehindGoalLine(
          input.ball,
          targetSelection.metadata.finalTargetAfterError,
          input.possession,
          shotType,
        );
  const target = isKeeperSave
    ? (parry?.target ?? savePoint)
    : (woodwork?.target ?? missEnd ?? targetSelection.metadata.finalTargetAfterError);
  const keeperAction = isKeeperSave
    ? buildKeeperReactionAction({
        keeper,
        keeperPosition,
        shotTarget: savePoint,
        possession: input.possession,
        outcome: isCaught ? "catch" : "parry",
      })
    : goalKeeperAction;

  return {
    event: isKeeperSave ? EMatchEvent.GOALKEEPER_SAVE : EMatchEvent.SHOOT,
    outcome: parry?.outcome ?? woodwork?.outcome,
    label: isCaught
      ? getShotLabel(shotType, "catch", distanceToGoal)
      : woodwork
        ? `sut trung cot doc${woodwork.outcome === "S18" ? ", bong doi ra" : " roi ra ngoai"}`
        : `${getShotLabel(
            shotType,
            isKeeperSave ? "save" : "miss",
            distanceToGoal,
            missEnd != null && isOverTheBar(targetSelection.metadata.finalTargetAfterError),
          )}${getParryLabel(parry?.outcome)}`,
    target,
    ballPath: buildShotBallPath({
      from: input.ball,
      aimTarget: woodwork?.post ?? missEnd ?? targetSelection.metadata.finalTargetAfterError,
      impactTarget: isKeeperSave ? savePoint : woodwork?.post,
      endTarget: target,
      possession: input.possession,
      outcome: isKeeperSave || woodwork ? "save" : "miss",
      shotType,
      skill,
      random: skillRandom,
      curl,
    }),
    shotQuality,
    distanceToGoal,
    isGoal: false,
    keeper,
    skill,
    skillLabel: skill ? getSkillLabel(skill) : null,
    keeperSkill,
    // GK2: a miss between the posts went over the bar (M5) and is drawn that high.
    shotHeight:
      missEnd != null && isOverTheBar(targetSelection.metadata.finalTargetAfterError)
        ? "over"
        : targetSelection.height,
    keeperAction,
    forceAttachBall: isCaught,
    durationMsOverride: getMatchActionDurationMs({
      kind: "shot",
      distance: distanceToGoal,
      style: shotType,
      hasSkill: skill != null,
      outcome: isCaught ? "catch" : isKeeperSave ? "save" : "miss",
    }),
    shotMetadata: {
      ...targetSelection.metadata,
      expectedGoalValue: effectiveGoalChance,
      isSaveable: isKeeperSave,
      ...(woodwork ? { missReason: "woodwork" } : {}),
      goalkeeperAction: isCaught ? "catch" : isKeeperSave ? "parry" : "dive",
      goalkeeperTarget: keeperAction.target,
    },
  };
}

/** logic.md 8.3 KS1–KS4: when a shooting skill fires and what it does. */
export const SHOT_SKILL_BALANCE = Object.freeze({
  maxMeters: 36,
  /** logic.md 8.2 SK5: windows wide enough for 2+ uses a match (were 0.28 / 0.6). */
  minAngleScore: 0.15,
  /** Not into a wall of defenders. */
  maxCoverage: 0.85,
  thunderBlockShare: 0.4,
  kaiserBlockShare: 0.5,
  // logic.md 8.2 SK8: the keeper reads a skill shot badly (SK7 had 0.45 / 0.5).
  thunderOpenGoalExponent: 0.25,
  kaiserOpenGoalExponent: 0.35,
  /** KS4: aim error of a skill shot. */
  errorShare: 0.5,
  /** KS5 / SK8: extra goal chance of an on-target skill shot, and the Thunder ceiling. */
  thunderGoalBonus: 0.3,
  kaiserGoalBonus: 0.18,
  thunderMaxGoalChance: 0.85,
  /** SK8: the bonus is full up to ~20 m and fades to 35 % from ~33 m. */
  bonusRangeMeters: 20,
  minBonusRangeShare: 0.35,
});

/** SK8: share of a skill shot's goal bonus kept at this distance. */
function getSkillShotRangeShare(distanceToGoal: number, skill?: EPlayerSkill | null): number {
  // The curler from the edge of the box keeps its full bonus further out.
  const fullMeters =
    skill === EPlayerSkill.CRESCENT_SHOT
      ? CRESCENT_SHOT_BALANCE.rangeFullMeters
      : SHOT_SKILL_BALANCE.maxMeters + 4;
  return clamp(
    (fullMeters - distanceToGoal) / SHOT_SKILL_BALANCE.bonusRangeMeters,
    SHOT_SKILL_BALANCE.minBonusRangeShare,
    1,
  );
}

function findShotBlocker(input: {
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
}): InternalLineupPlayer | null {
  return (
    input.defending
      .filter((player) => player.role !== "GK")
      .map((player) => {
        const position = getPlayerPosition(input.previousPositionState, player);
        return {
          player,
          lane: distanceToSegment(position, input.from, input.to),
          ball: distance(position, input.from),
        };
      })
      .filter((item) => item.ball < 17)
      .sort((left, right) => left.lane - right.lane || left.ball - right.ball)[0]?.player ?? null
  );
}

function getShotDistanceDecisionScore(distanceToGoal: number, maxShotDistance: number) {
  const closeRangeMeters = 14;
  const range = Math.max(8, maxShotDistance - closeRangeMeters + 3);
  const rangeProgress = clamp((distanceToGoal - closeRangeMeters) / range, 0, 1);

  return clamp(1 - Math.pow(rangeProgress, 1.15), 0, 1);
}

function evaluateBetterShotPass(input: {
  shooter: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
  currentShotQuality: number;
}) {
  const goalY = input.possession === "home" ? 4 : 96;
  const goalCenter = { x: 50, y: goalY };
  const candidates = input.attacking.filter(
    (player) =>
      player.userPlayerId !== input.shooter.userPlayerId && normalizeRole(player.role) !== "GK",
  );

  return candidates.reduce(
    (best, teammate) => {
      const teammatePosition =
        input.previousPositionState.players.get(teammate.userPlayerId) ?? teammate.anchors;
      const role = normalizeRole(teammate.role);
      const teammateDistance = pitchDistanceMeters(teammatePosition, goalCenter);
      const maxDistance = getRoleMaxShotDistance(role, false) + 1.5;
      if (teammateDistance > maxDistance) return best;

      const passLane = evaluatePassLane({
        from: input.ball,
        to: teammatePosition,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const shotLane = evaluateShotLane({
        from: teammatePosition,
        to: goalCenter,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const availability = evaluateTeammateAvailability({
        receiver: teammate,
        target: teammatePosition,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const angle = evaluateShotAngle(teammatePosition, input.possession);
      const distanceValue = clamp((maxDistance + 4 - teammateDistance) / maxDistance, 0, 1);
      const centralBonus = clamp((18 - Math.abs(teammatePosition.x - 50)) / 18, 0, 0.16);
      const value = clamp(
        distanceValue * 0.34 +
          angle * 0.24 +
          shotLane.score * 0.18 +
          passLane.score * 0.14 +
          availability * 0.16 +
          centralBonus,
        0,
        1,
      );

      return value > best.score ? { score: value, receiver: teammate } : best;
    },
    { score: 0, receiver: null as InternalLineupPlayer | null },
  );
}

function mapUtilityShotType(
  style: AttackingShotStyle,
  hasThunderShot: boolean,
  hasKaiserShot: boolean,
  roomToStrike: boolean,
): ShotType {
  if (style === "header") return "HEADER_SHOT";
  // A skill shot is always the skill's own strike.
  if (hasKaiserShot) return "KAISER_SHOT";
  if (hasThunderShot) return "POWER_SHOT";
  if (style === "placed") return "PLACED_SHOT";
  if (style === "first_time") return "FIRST_TIME_SHOT";
  // logic.md 25.56 ST1–ST2: hit hard only with room, a plain shot otherwise.
  return (style === "long_range" || style === "power") && roomToStrike ? "POWER_SHOT" : "NORMAL_SHOT";
}
