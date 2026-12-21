/**
 * Passing decisions: pass action, pass evaluation, combinations, eagle-eye and through balls.
 * Split out of match-simulation.util.ts (plan.md Phase 4.2); that file re-exports the public names.
 */
import { toMatchRole } from "./match-roles.util";
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import { isLoftedPassStyle } from "./match-pass-interception.util";
import { getDefenderCoverage, getOpenGoalFactor } from "./match-keeper-angle.util";
import {
  ARC_CROSS_BALANCE,
  getArcCrossSpreadShare,
  isArcCrossSpot,
  getSkillLabel,
  TrajectoryPoint,
} from "./match-skills.util";
import { MOVEMENT, PlayerAIState, SIM_TICK_SECONDS } from "./match-movement.util";
import {
  type AttackingDecision,
  type AttackingPassStyle,
  estimateShotExpectedGoal,
} from "./match-attacking-ai.util";
import type { AttackingRunDecision } from "./match-attacking-runs.util";
import { getDifficultPassDistancePenalty } from "./match-flow.util";
import type {
  Side,
  PassStyle,
  PassTargetIntent,
  PassingPhase,
  OffsideSnapshot,
  AerialOut,
  InternalLineupPlayer,
  PositionState,
} from "./match-types";
import {
  PASS_SPEED_UNITS_PER_TICK,
  PLAYER_MOVEMENT_TEMPO_MULTIPLIER,
  PASS_RECEIVE_WINDOW_SECONDS,
} from "./match-constants";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  getPlayerPosition,
  distance,
  distanceToSegment,
  moveToward,
  pitchDistanceMeters,
  distanceToAttackingGoal,
  isFinalThird,
  normalizeRole,
  attackDirection,
  isSameFlank,
  getWideLaneX,
  getWideLaneDirection,
  lerp,
  clamp,
} from "./match-geometry.util";
import { getClampedPlayerAiTendency, addSkillCharge, getChargedSkill } from "./match-player.util";
import { evaluateOffside, applyRunMistiming, captureOffsideSnapshot } from "./match-offside.util";
import { getRoleMaxShotDistance, evaluateShotLane } from "./match-shot.util";
import { resolveDebugPassInterception, sampleLoftedPassLanding } from "./match-pass-flight.util";

export function applyControlledPassError(input: {
  target: TrajectoryPoint;
  decision: AttackingDecision;
  nextTick: number;
  playerId: number;
}): TrajectoryPoint {
  const error = input.decision.selected.executionError;
  const passDistance = input.decision.selected.pass?.distance ?? 14;
  const random = createDeterministicSkillRandom(input.nextTick + 131, input.playerId);
  const missRadius = error * (1.1 + Math.min(3.2, passDistance * 0.065));
  const angle = random() * Math.PI * 2;
  const magnitude = missRadius * (0.3 + random() * 0.7);
  return {
    x: clamp(input.target.x + Math.cos(angle) * magnitude, 3, 97),
    y: clamp(input.target.y + Math.sin(angle) * magnitude, 3, 97),
  };
}

function getAttackingProgress(possession: Side, ball: TrajectoryPoint) {
  return clamp(possession === "home" ? 100 - ball.y : ball.y, 0, 100);
}

function resolvePassingPhase(input: {
  possession: Side;
  ball: TrajectoryPoint;
  preferProgressive: boolean;
  carrierPressure: ReturnType<typeof evaluateBallPressure>;
}): PassingPhase {
  const progress = getAttackingProgress(input.possession, input.ball);

  if (input.carrierPressure.frontDistance <= 4.2 || input.carrierPressure.score >= 0.72) {
    return "pressure_escape";
  }
  if (
    input.preferProgressive &&
    progress >= 34 &&
    progress <= 76 &&
    input.carrierPressure.frontDistance >= 6
  ) {
    return "transition";
  }
  if (progress < 58) return "build_up";
  if (progress < 73) return "combination";
  return "chance_creation";
}

function evaluatePassDistanceSuitability(
  passDistance: number,
  phase: PassingPhase,
  passStyle: PassStyle,
) {
  if (passStyle === "one_two") {
    return clamp(1 - Math.abs(passDistance - 11) / 14, 0, 1);
  }

  const idealDistance =
    phase === "pressure_escape"
      ? 9
      : phase === "build_up"
        ? 14
        : phase === "combination"
          ? 16
          : phase === "transition"
            ? 22
            : 18;
  const tolerance = phase === "transition" ? 24 : phase === "chance_creation" ? 20 : 18;

  return clamp(1 - Math.abs(passDistance - idealDistance) / tolerance, 0, 1);
}

function evaluatePassCompletionProbability(input: {
  actor: InternalLineupPlayer;
  passDistance: number;
  passStyle: PassStyle;
  targetIntent: PassTargetIntent;
  laneScore: number;
  availability: number;
  receiverPressure: number;
}) {
  const isLongPass =
    input.passStyle === "lob" ||
    input.passStyle === "long" ||
    input.passStyle === "switch" ||
    input.passStyle === "cross" ||
    input.passDistance >= 27;
  const technique = isLongPass
    ? input.actor.raw.stats.loftedPass * 0.44 +
      input.actor.raw.stats.lowPass * 0.31 +
      input.actor.raw.stats.vision * 0.25
    : input.actor.raw.stats.lowPass * 0.58 +
      input.actor.raw.stats.vision * 0.27 +
      input.actor.raw.stats.loftedPass * 0.15;
  const distancePenalty =
    clamp((input.passDistance - 18) / 52, 0, 0.4) *
    (input.passStyle === "lob" ||
    input.passStyle === "long" ||
    input.passStyle === "switch" ||
    input.passStyle === "cross"
      ? 0.72
      : 1);
  const stylePenalty =
    input.targetIntent === "through"
      ? 0.08
      : input.passStyle === "one_two"
        ? -0.04
        : input.passStyle === "short" || input.passStyle === "one_touch"
          ? -0.02
          : input.passStyle === "cross" || input.passStyle === "cut_back"
            ? 0.05
            : 0.03;
  const difficultDeliveryPenalty =
    input.passStyle === "cross"
      ? 0.025 +
        getDifficultPassDistancePenalty(input.passStyle, input.passDistance) +
        input.receiverPressure * 0.055 +
        (1 - input.laneScore) * 0.04
      : input.passStyle === "long" || input.passStyle === "switch" || input.passStyle === "lob"
        ? getDifficultPassDistancePenalty(input.passStyle, input.passDistance)
        : 0;

  return clamp(
    0.3 +
      (technique / 100) * 0.38 +
      input.laneScore * 0.22 +
      input.availability * 0.12 -
      input.receiverPressure * 0.14 -
      distancePenalty -
      stylePenalty -
      difficultDeliveryPenalty,
    0.05,
    0.98,
  );
}

export function resolveDebugPassingAction(input: {
  lineup: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  actor: InternalLineupPlayer;
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  tick: number;
  nextTick: number;
  possession: Side;
  preferProgressive: boolean;
  preferredReceiverIds?: number[];
  forcedPassStyle?: PassStyle;
  forcedSelection?: {
    receiverId: number;
    passStyle: AttackingPassStyle;
    target: TrajectoryPoint;
    estimatedCompletion: number;
    runTiming?: AttackingRunDecision;
  };
}) {
  const candidates = input.lineup.filter(
    (player) => player.userPlayerId !== input.actor.userPlayerId && player.role !== "GK",
  );

  if (!candidates.length) {
    return {
      receiver: input.actor,
      ballTarget: moveToward(input.ball, input.actor.anchors, PASS_SPEED_UNITS_PER_TICK),
      pressDefender: input.defending[0],
      passStyle: "short" as PassStyle,
      targetIntent: "feet" as PassTargetIntent,
      skill: null,
      skillLabel: null,
      interception: null,
    };
  }

  addSkillCharge(input.actor, EPlayerSkill.EAGLE_EYE, 18);
  const buildUpSkill = getChargedSkill(input.actor, "build_up");
  const carrierPressure = evaluateBallPressure({
    actor: input.actor,
    defending: input.defending,
    ball: input.ball,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const passingPhase = resolvePassingPhase({
    possession: input.possession,
    ball: input.ball,
    preferProgressive: input.preferProgressive,
    carrierPressure,
  });

  const ranked = candidates
    .map((player) => {
      const previous =
        input.previousPositionState.players.get(player.userPlayerId) ?? player.anchors;
      const passTarget = getDebugPassTarget({
        receiver: player,
        receiverPreviousPosition: previous,
        ball: input.ball,
        tick: input.tick,
        possession: input.possession,
        preferProgressive: input.preferProgressive,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const ballTarget = passTarget.target;
      const lane = evaluatePassLane({
        from: input.ball,
        to: ballTarget,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const availability = evaluateTeammateAvailability({
        receiver: player,
        target: ballTarget,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const tacticalAdvantage = evaluateTacticalAdvantage({
        receiver: player,
        from: input.ball,
        to: ballTarget,
        possession: input.possession,
      });
      const pressureProfile = evaluateReceiverPressureProfile({
        receiver: player,
        receiverPosition: previous,
        target: ballTarget,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const chanceCreation = evaluatePassChanceCreation({
        actor: input.actor,
        receiver: player,
        receiverPosition: previous,
        from: input.ball,
        to: ballTarget,
        possession: input.possession,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const supportGeometry = evaluateSupportGeometry({
        actor: input.actor,
        receiver: player,
        receiverPosition: previous,
        from: input.ball,
        to: ballTarget,
        possession: input.possession,
      });
      const combinationValue = evaluateCombinationPattern({
        actor: input.actor,
        receiver: player,
        receiverPosition: previous,
        from: input.ball,
        to: ballTarget,
        possession: input.possession,
      });
      const oneTwoValue = evaluateOneTwoPattern({
        actor: input.actor,
        receiver: player,
        receiverPosition: previous,
        from: input.ball,
        to: ballTarget,
        possession: input.possession,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const trianglePattern = evaluateTrianglePattern({
        lineup: input.lineup,
        actor: input.actor,
        receiver: player,
        actorPosition: input.ball,
        receiverPosition: previous,
        possession: input.possession,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const preferredReceiverIndex =
        input.preferredReceiverIds?.findIndex((playerId) => playerId === player.userPlayerId) ?? -1;
      const passStyle =
        preferredReceiverIndex >= 0 && input.forcedPassStyle
          ? input.forcedPassStyle
          : resolvePassStyle({
              actor: input.actor,
              receiver: player,
              receiverPosition: previous,
              from: input.ball,
              to: ballTarget,
              possession: input.possession,
              laneScore: lane.score,
              oneTwoValue,
              targetIntent: passTarget.intent,
              defending: input.defending,
              previousPositionState: input.previousPositionState,
            });
      const offside = evaluateOffside({
        receiver: player,
        receiverPosition: previous,
        ball: input.ball,
        defending: input.defending,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
      });
      const receiverPositionAtPass = projectReceiverPositionAtPass(
        previous,
        passTarget.intent,
        ballTarget,
      );
      const passReleaseTimeSeconds = getPassReleaseProjectionSeconds(previous, passTarget.intent);
      const passerPosition =
        input.previousPositionState.players.get(input.actor.userPlayerId) ?? input.actor.anchors;
      const offsideSnapshot = captureOffsideSnapshot({
        passer: input.actor,
        receiver: player,
        receiverPosition: receiverPositionAtPass,
        passStartTick: input.nextTick,
        ball: input.ball,
        defending: input.defending,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
        passReleaseTimeSeconds,
        predictedBallPosition: projectBallPositionAtPass(
          input.ball,
          passerPosition,
          passReleaseTimeSeconds,
        ),
      });
      const throughRunScore = evaluateThroughRun({
        receiver: player,
        receiverPosition: previous,
        ball: input.ball,
        target: ballTarget,
        possession: input.possession,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const role = normalizeRole(player.role);
      const offBallRunBias = getClampedPlayerAiTendency(player, "offBallRunBias", 1, 0.6, 2);
      const infiltrationBias = getClampedPlayerAiTendency(player, "boxInfiltrationBias", 0, 0, 1);
      const infiltratingReceiverBonus = clamp(
        (offBallRunBias - 1) * 0.18 + infiltrationBias * 0.22,
        0,
        0.38,
      );
      const forwardProgress = (ballTarget.y - input.ball.y) * attackDirection(input.possession);
      const passDistance = distance(input.ball, ballTarget);
      const distanceSuitability = evaluatePassDistanceSuitability(
        passDistance,
        passingPhase,
        passStyle,
      );
      const completionProbability = evaluatePassCompletionProbability({
        actor: input.actor,
        passDistance,
        passStyle,
        targetIntent: passTarget.intent,
        laneScore: lane.score,
        availability,
        receiverPressure: pressureProfile.pressureScore,
      });
      const localSupportValue = clamp(1 - Math.max(0, passDistance - 8) / 22, 0, 1);
      const lineBreakValue = clamp(forwardProgress / 25, 0, 1);
      const impactValue = clamp(
        chanceCreation * 0.48 + tacticalAdvantage * 0.3 + lineBreakValue * 0.22,
        0,
        1,
      );
      const roleFit =
        passingPhase === "build_up" || passingPhase === "pressure_escape"
          ? role === "CM" || role === "DM"
            ? 0.16
            : role === "FB" || role === "CB"
              ? 0.1
              : role === "W"
                ? 0.04
                : 0
          : role === "ST"
            ? 0.12
            : role === "W"
              ? 0.1
              : role === "CM"
                ? 0.08
                : 0.03;
      const styleWeight =
        passStyle === "switch"
          ? 0.04
          : passStyle === "lob"
            ? 0.06
            : passStyle === "through"
              ? 0.1 + throughRunScore * 0.14
              : passStyle === "one_two"
                ? 0.32 + oneTwoValue * 0.32
                : 0;
      const offsidePenalty = offside.isOffside ? 2.2 : offside.warning ? 0.24 : 0;
      const legalRunBonus =
        !offside.isOffside && (passStyle === "through" || passStyle === "lob")
          ? throughRunScore * 0.12
          : 0;
      const pressurePenalty =
        pressureProfile.nearbyCount >= 3
          ? 0.38
          : pressureProfile.nearestDistance <= 3.2
            ? 0.22
            : pressureProfile.nearestDistance <= 5
              ? 0.1
              : 0;
      const pressureEscapeBonus =
        pressureProfile.nearestDistance <= 5 && (passStyle === "one_two" || passStyle === "short")
          ? oneTwoValue * 0.16 + supportGeometry * 0.06
          : 0;
      const trapBreakBonus =
        passStyle === "through" && !offside.isOffside && offside.warning
          ? throughRunScore * 0.24
          : 0;
      const progressiveTransitionBonus =
        passingPhase === "transition" ? clamp((forwardProgress + 2) / 24, 0, 1) * 0.3 : 0;
      const backwardPassPenalty =
        forwardProgress < -2
          ? input.preferProgressive
            ? carrierPressure.frontDistance <= 4
              ? 0.12
              : 0.46
            : carrierPressure.frontDistance <= 4
              ? 0.04
              : 0.16
          : 0;
      const longDistance = clamp((passDistance - 24) / 22, 0, 1);
      const longPassIsJustified =
        impactValue >= 0.62 && completionProbability >= 0.62 && lane.score >= 0.5;
      const longPassPenalty = longPassIsJustified
        ? longDistance * 0.08
        : longDistance *
          (passingPhase === "build_up" || passingPhase === "pressure_escape" ? 0.72 : 0.48);
      const excessiveDistancePenalty = clamp((passDistance - 40) / 16, 0, 1) * 0.6;
      const phaseBonus =
        passingPhase === "pressure_escape"
          ? distanceSuitability * 0.24 +
            localSupportValue * 0.18 +
            oneTwoValue * 0.26 +
            supportGeometry * 0.14
          : passingPhase === "build_up"
            ? distanceSuitability * 0.3 +
              localSupportValue * 0.16 +
              oneTwoValue * 0.2 +
              combinationValue * 0.12
            : passingPhase === "combination"
              ? distanceSuitability * 0.18 +
                oneTwoValue * 0.3 +
                combinationValue * 0.18 +
                chanceCreation * 0.12
              : passingPhase === "transition"
                ? impactValue * 0.28 +
                  progressiveTransitionBonus +
                  throughRunScore * 0.16 +
                  distanceSuitability * 0.08
                : impactValue * 0.34 +
                  chanceCreation * 0.2 +
                  throughRunScore * 0.12 +
                  distanceSuitability * 0.08;

      return {
        player,
        ballTarget,
        lane,
        passStyle,
        targetIntent: passTarget.intent,
        offside,
        offsideSnapshot,
        triangleRunner: trianglePattern.thirdRunner,
        completionProbability,
        passingPhase,
        score:
          completionProbability * 0.42 +
          lane.score * 0.18 +
          availability * 0.12 +
          tacticalAdvantage * 0.08 +
          chanceCreation * 0.08 +
          supportGeometry * 0.08 +
          combinationValue * 0.06 +
          oneTwoValue * 0.08 +
          trianglePattern.score * 0.2 +
          phaseBonus +
          styleWeight +
          legalRunBonus +
          pressureEscapeBonus +
          trapBreakBonus +
          infiltratingReceiverBonus *
            (passingPhase === "transition" || passingPhase === "chance_creation" ? 1 : 0.25) +
          (preferredReceiverIndex >= 0 ? 1.35 - preferredReceiverIndex * 0.12 : 0) +
          roleFit -
          pressurePenalty -
          backwardPassPenalty -
          longPassPenalty -
          excessiveDistancePenalty -
          offsidePenalty,
      };
    })
    .sort((left, right) => right.score - left.score);

  // EE2: when Eagle Eye sees a pass the forward can finish first time, it
  // replaces the pass the AI chose; EE4: otherwise it does not fire.
  const eagleEyePass =
    !input.forcedPassStyle && buildUpSkill === EPlayerSkill.EAGLE_EYE
      ? resolveEagleEyePassAction({
          lineup: input.lineup,
          defending: input.defending,
          actor: input.actor,
          previousPositionState: input.previousPositionState,
          ball: input.ball,
          nextTick: input.nextTick,
          possession: input.possession,
        })
      : null;
  const onsideRanked = ranked.filter((item) => !item.offside.isOffside);
  const forcedBase = input.forcedSelection
    ? ranked.find((item) => item.player.userPlayerId === input.forcedSelection?.receiverId)
    : null;
  const forcedTargetIntent: PassTargetIntent =
    // logic.md 25.31 TB2: a ball over the top is played into space like a through ball.
    input.forcedSelection?.passStyle === "through" || input.forcedSelection?.passStyle === "lob"
      ? "through"
      : "lead";
  const forcedPrevious = forcedBase
    ? (input.previousPositionState.players.get(forcedBase.player.userPlayerId) ??
      forcedBase.player.anchors)
    : null;
  const forcedPassReleaseTime =
    input.forcedSelection?.runTiming?.passReleaseTime ??
    (forcedPrevious ? getPassReleaseProjectionSeconds(forcedPrevious, forcedTargetIntent) : 0);
  const carrierAtRelease = input.previousPositionState.players.get(input.actor.userPlayerId);
  const forcedPredictedBallPosition = projectBallPositionAtPass(
    input.ball,
    carrierAtRelease ?? input.actor.anchors,
    forcedPassReleaseTime,
  );
  const forcedOffsideSnapshot =
    forcedBase && forcedPrevious && input.forcedSelection
      ? captureOffsideSnapshot({
          passer: input.actor,
          receiver: forcedBase.player,
          receiverPosition: applyRunMistiming({
            position:
              input.forcedSelection.runTiming?.predictedRunnerPosition ??
              projectReceiverPositionAtPass(
                forcedPrevious,
                forcedTargetIntent,
                input.forcedSelection.target,
              ),
            receiver: forcedBase.player,
            runState: input.forcedSelection.runTiming?.state ?? null,
            predictedOffsideRisk: input.forcedSelection.runTiming?.predictedOffsideRisk ?? 0,
            possession: input.possession,
            nextTick: input.nextTick,
          }),
          passStartTick: input.nextTick,
          ball: input.ball,
          defending: input.defending,
          possession: input.possession,
          previousPositionState: input.previousPositionState,
          passReleaseTimeSeconds: forcedPassReleaseTime,
          predictedBallPosition: forcedPredictedBallPosition,
        })
      : null;
  // The AI's chosen pass is played even when the receiver has strayed
  // offside: the referee then calls it (checkOffsideOnReceive). Swapping to an
  // onside teammate here meant no offside was ever given (plan.md Phase 7).
  const forcedSelected =
    forcedBase && input.forcedSelection
      ? {
          ...forcedBase,
          ballTarget: input.forcedSelection.target,
          lane: evaluatePassLane({
            from: input.ball,
            to: input.forcedSelection.target,
            defending: input.defending,
            previousPositionState: input.previousPositionState,
          }),
          passStyle: input.forcedSelection.passStyle as PassStyle,
          targetIntent: forcedTargetIntent,
          completionProbability: input.forcedSelection.estimatedCompletion,
          offsideSnapshot: forcedOffsideSnapshot,
        }
      : null;
  const selected = eagleEyePass ??
    forcedSelected ??
    onsideRanked[0] ??
    ranked[0] ?? {
      player: candidates[0],
      ballTarget: getDebugPassTarget({
        receiver: candidates[0],
        receiverPreviousPosition:
          input.previousPositionState.players.get(candidates[0].userPlayerId) ??
          candidates[0].anchors,
        ball: input.ball,
        tick: input.tick,
        possession: input.possession,
        preferProgressive: false,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      }).target,
      lane: evaluatePassLane({
        from: input.ball,
        to: candidates[0].anchors,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      }),
      passStyle: "short" as PassStyle,
      targetIntent: "feet" as PassTargetIntent,
      offside: { isOffside: false, warning: false, lineY: 50 },
      offsideSnapshot: null as OffsideSnapshot | null,
      triangleRunner: null as InternalLineupPlayer | null,
      score: 0,
    };
  const pressDefender = selected.lane.defender ?? input.defending[0];
  // plan.md 1.2: with the utility AI choosing every pass, Eagle Eye upgrades
  // the chosen pass when it is worth it (a line-breaking, long or switching
  // ball): it cannot be intercepted and uses the skill trajectory.
  // logic.md 8.3 EE7: Eagle Eye always finds the best-placed forward (EE2);
  // the former EE6 upgrade of any chance pass is retired.
  const eagleEyeUpgradesChosenPass = false;
  const eagleEyeActive = Boolean(eagleEyePass) || eagleEyeUpgradesChosenPass;
  // logic.md 8.5 AC1–AC2: a charged Arc Cross whips a lofted ball in from the flank.
  const isLoftedSelection = !eagleEyeActive && isLoftedPassStyle(selected.passStyle);
  const arcCross =
    isLoftedSelection &&
    isArcCrossSpot({
      ballX: input.ball.x,
      goalMeters: distanceToAttackingGoal(input.possession, input.ball),
      targetGoalMeters: distanceToAttackingGoal(input.possession, selected.ballTarget),
    }) &&
    getChargedSkill(input.actor, "cross") === EPlayerSkill.ARC_CROSS;
  if (isLoftedSelection && !arcCross) {
    addSkillCharge(input.actor, EPlayerSkill.ARC_CROSS, ARC_CROSS_BALANCE.chargePerLoftedPass);
  }
  const activeSkill = eagleEyeActive
    ? EPlayerSkill.EAGLE_EYE
    : arcCross
      ? EPlayerSkill.ARC_CROSS
      : null;
  const estimatedCompletion = eagleEyeUpgradesChosenPass
    ? Math.max(0.95, Number(forcedSelected?.completionProbability ?? 0.95))
    : "completionProbability" in selected
      ? Number(selected.completionProbability)
      : eagleEyePass
        ? 0.98
        : 0.5;
  // logic.md 25.21 LP1: a lofted ball comes down around its aim, not on it.
  const loftedLanding =
    !eagleEyeActive && isLoftedPassStyle(selected.passStyle)
      ? sampleLoftedPassLanding({
          actor: input.actor,
          receiver: selected.player,
          defending: input.defending,
          previousPositionState: input.previousPositionState,
          ball: input.ball,
          target: selected.ballTarget,
          passStyle: selected.passStyle,
          nextTick: input.nextTick,
          // AC3: the skill keeps only part of the normal landing error.
          spreadShare: arcCross ? getArcCrossSpreadShare(input.actor.raw.stats.loftedPass) : 1,
        })
      : null;
  const ballTarget = loftedLanding?.point ?? selected.ballTarget;
  // logic.md 25.21: the attacker's side of an aerial duel comes back here.
  const aerialOut: AerialOut = {};
  const interception = eagleEyeActive
    ? null
    : resolveDebugPassInterception({
        actor: input.actor,
        receiver: selected.player,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
        ball: input.ball,
        ballTarget,
        passStyle: selected.passStyle,
        nextTick: input.nextTick,
        aerialOut,
        // AC4: the whipped ball favours the attacker's run.
        aerialAttackBonus: arcCross ? ARC_CROSS_BALANCE.duelBonus : 0,
      });

  return {
    receiver: selected.player,
    ballTarget,
    loftedErrorMeters: loftedLanding?.errorMeters ?? null,
    pressDefender,
    passStyle: selected.passStyle,
    targetIntent: selected.targetIntent,
    skill: activeSkill,
    skillLabel: activeSkill ? getSkillLabel(activeSkill) : null,
    selectionPhase: passingPhase,
    estimatedCompletion,
    offside: selected.offside,
    offsideSnapshot: selected.offsideSnapshot,
    receiverWasOffsideAtPass: Boolean(selected.offsideSnapshot?.wasReceiverOffsideAtPass),
    passWasLegal: !Boolean(selected.offsideSnapshot?.wasReceiverOffsideAtPass),
    triangleRunner:
      "triangleRunner" in selected
        ? (selected.triangleRunner as InternalLineupPlayer | null)
        : null,
    interception,
    aerialDrop: aerialOut.drop ?? null,
    loftedDefence: aerialOut.defence ?? null,
    loftedFlightSeconds: aerialOut.flightSeconds ?? null,
  };
}

/** EE1: best first-time finishing spot for this forward, or null when none is good enough. */
function findEagleEyeFinishSpot(input: {
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  offsideLineY: number;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  possession: Side;
}): { point: TrajectoryPoint; expectedGoal: number } | null {
  const balance = EAGLE_EYE_BALANCE;
  const direction = attackDirection(input.possession);
  const goal = { x: 50, y: input.possession === "home" ? 4 : 96 };
  const position = input.receiverPosition;
  const keeper = input.defending.find((player) => normalizeRole(player.role) === "GK");
  const keeperPosition = keeper ? getPlayerPosition(input.previousPositionState, keeper) : null;
  const outfield = input.defending
    .filter((player) => normalizeRole(player.role) !== "GK")
    .map((player) => getPlayerPosition(input.previousPositionState, player));
  void input.offsideLineY;
  // To his feet or a step ahead of him: he must be first to the ball, and it
  // must not drop where the keeper comes out to claim it.
  const spots: TrajectoryPoint[] = [
    { x: position.x, y: position.y },
    { x: lerp(position.x, 50, 0.15), y: position.y + direction * balance.leadUnits },
    // EE8: into his run in behind.
    { x: lerp(position.x, 50, 0.25), y: position.y + direction * balance.runLeadUnits },
    { x: lerp(position.x, 50, 0.3), y: position.y + direction * balance.deepRunLeadUnits },
  ].map((spot) => ({ x: clamp(spot.x, 20, 80), y: clamp(spot.y, 6, 94) }));
  const finishing = clamp(
    (input.receiver.raw.stats.finish * 0.62 +
      input.receiver.raw.stats.balance * 0.22 +
      input.receiver.raw.stats.dribbling * 0.16) /
      100,
    0,
    1,
  );
  let best: { point: TrajectoryPoint; expectedGoal: number } | null = null;
  for (const spot of spots) {
    if (distance(position, spot) > balance.maxRunUnits) continue;
    const goalMeters = pitchDistanceMeters(spot, goal);
    if (goalMeters > balance.maxGoalMeters) continue;
    if (Math.abs(spot.y - goal.y) < balance.minGoalLineUnits) continue;
    if (
      keeperPosition &&
      distance(keeperPosition, spot) < distance(position, spot) + balance.keeperMarginUnits
    ) {
      continue;
    }
    // Nor where a defender is first to the ball.
    const nearest = Math.min(99, ...outfield.map((point) => distance(point, spot)));
    if (nearest < distance(position, spot) + balance.defenderMarginUnits) continue;
    const expectedGoal =
      estimateShotExpectedGoal({
        distanceToGoal: goalMeters,
        lateralMeters: Math.abs(spot.x - goal.x) * 0.68,
        depthMeters: Math.abs(spot.y - goal.y) * 1.05,
        sight: 1 - getDefenderCoverage({ shooter: spot, goal, defenders: outfield }),
        pressure: clamp((7 - nearest) / 7, 0, 1),
        finishing,
        keeperExposure: 0.5,
        footFit: 0.85,
        style: "first_time",
      }) * getOpenGoalFactor({ shooter: spot, keeper: keeperPosition, goal });
    if (expectedGoal >= balance.minFirstTimeXg && (!best || expectedGoal > best.expectedGoal)) {
      best = { point: spot, expectedGoal };
    }
  }
  return best;
}

function resolveEagleEyePassAction(input: {
  lineup: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  actor: InternalLineupPlayer;
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  nextTick: number;
  possession: Side;
}) {
  type EagleEyePassCandidate = {
    player: InternalLineupPlayer;
    ballTarget: TrajectoryPoint;
    lane: ReturnType<typeof evaluatePassLane>;
    passStyle: PassStyle;
    targetIntent: PassTargetIntent;
    offside: ReturnType<typeof evaluateOffside>;
    offsideSnapshot: OffsideSnapshot | null;
    score: number;
  };
  const candidates: EagleEyePassCandidate[] = input.lineup
    .filter((player) => {
      if (player.userPlayerId === input.actor.userPlayerId || normalizeRole(player.role) === "GK") {
        return false;
      }
      const role = toMatchRole(player.role);
      return role === "ST" || role === "W" || role === "AM";
    })
    .map((player): EagleEyePassCandidate | null => {
      const previous =
        input.previousPositionState.players.get(player.userPlayerId) ?? player.anchors;
      const offside = evaluateOffside({
        receiver: player,
        receiverPosition: previous,
        ball: input.ball,
        defending: input.defending,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
      });
      if (offside.isOffside) return null;

      // EE1: the spot in front of goal where he can finish first time best.
      const target = findEagleEyeFinishSpot({
        receiver: player,
        receiverPosition: previous,
        offsideLineY: offside.lineY,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
        possession: input.possession,
      });
      if (!target) return null;
      const lane = evaluatePassLane({
        from: input.ball,
        to: target.point,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      // EE8: played at once, so he is judged where he stands now.
      const passReleaseTimeSeconds = EAGLE_EYE_BALANCE.releaseSeconds;
      const passerPosition =
        input.previousPositionState.players.get(input.actor.userPlayerId) ?? input.actor.anchors;
      const offsideSnapshot = captureOffsideSnapshot({
        passer: input.actor,
        receiver: player,
        receiverPosition: { x: previous.x, y: previous.y },
        passStartTick: input.nextTick,
        ball: input.ball,
        defending: input.defending,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
        passReleaseTimeSeconds,
        predictedBallPosition: projectBallPositionAtPass(
          input.ball,
          passerPosition,
          passReleaseTimeSeconds,
        ),
      });
      // EE8: the skill sees the line: never a man offside when it is played.
      if (offsideSnapshot?.wasReceiverOffsideAtPass) return null;
      return {
        player,
        ballTarget: target.point,
        lane: {
          ...lane,
          score: clamp(lane.score + 0.34, 0, 1),
          distance: lane.distance + 5,
        },
        passStyle: "lob" as PassStyle,
        targetIntent: "through" as PassTargetIntent,
        offside,
        offsideSnapshot,
        score: target.expectedGoal,
      };
    })
    .filter((item): item is EagleEyePassCandidate => item !== null)
    .sort((left, right) => right.score - left.score);

  return candidates[0] ?? null;
}

/**
 * logic.md 8.3 EE7: with Eagle Eye charged, the forward the skill would find
 * (best first-time shot after the pass), for the carrier's decision.
 */
export function getEagleEyeTarget(input: {
  actor: InternalLineupPlayer;
  attacking: InternalLineupPlayer[];
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
  ball: TrajectoryPoint;
  possession: Side;
  nextTick: number;
}): { receiverId: number; expectedGoal: number } | null {
  if (getChargedSkill(input.actor, "build_up") !== EPlayerSkill.EAGLE_EYE) return null;
  const best = resolveEagleEyePassAction({
    lineup: input.attacking,
    defending: input.defending,
    actor: input.actor,
    previousPositionState: input.previousPositionState,
    ball: input.ball,
    nextTick: input.nextTick,
    possession: input.possession,
  });
  return best ? { receiverId: best.player.userPlayerId, expectedGoal: best.score } : null;
}

function resolvePassStyle(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
  laneScore: number;
  oneTwoValue: number;
  targetIntent: PassTargetIntent;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}): PassStyle {
  const anchorDistance = distance(input.actor.anchors, input.receiver.anchors);
  const offside = evaluateOffside({
    receiver: input.receiver,
    receiverPosition: input.receiverPosition,
    ball: input.from,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const switchFlank =
    Math.abs(input.actor.anchors.x - input.receiver.anchors.x) >= 34 &&
    anchorDistance >= 24 &&
    input.laneScore >= 0.45;
  const oneTwoThreshold = isFinalThird(input.possession, input.from.y) ? 0.16 : 0.23;

  if (input.targetIntent === "through" && !offside.isOffside) {
    return input.laneScore < 0.48 || anchorDistance >= 28 ? "lob" : "through";
  }
  if (switchFlank) return "switch";
  if (input.oneTwoValue >= oneTwoThreshold && input.laneScore >= 0.08) return "one_two";
  return "short";
}

export function getPassStyleLabel(style: PassStyle, behindLastDefender = true) {
  switch (style) {
    case "one_two":
      return "bat tuong";
    case "one_touch":
      return "chuyen mot cham";
    case "lob":
      // TB4: over the top into the space behind the line, or just a lofted ball.
      return behindLastDefender ? "choc khe bong qua dau hau ve" : "chuyen bong bong";
    case "long":
      return "chuyen dai";
    case "switch":
      return "phat bong doi canh";
    case "through":
      // TB4: "choc khe" only when it splits the line; in front of it, a ball into space.
      return behindLastDefender ? "choc khe" : "chuyen vao khoang trong";
    case "cross":
      return "cang ngang";
    case "cut_back":
      return "tra nguoc cut-back";
    case "back":
      return "chuyen ve";
    default:
      return "chuyen ngan";
  }
}

export function evaluatePassLane(input: {
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const defenders = input.defending.filter((player) => player.role !== "GK");
  const ranked = defenders
    .map((defender) => {
      const position =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      return {
        defender,
        distance: distanceToSegment(position, input.from, input.to),
        ballDistance: distance(position, input.from),
      };
    })
    .sort(
      (left, right) => left.distance - right.distance || left.ballDistance - right.ballDistance,
    );
  const closest = ranked[0];

  if (!closest) {
    return { score: 1, distance: Number.POSITIVE_INFINITY, defender: null };
  }

  const score = clamp((closest.distance - 4) / 22, 0, 1);
  return { score, distance: closest.distance, defender: closest.defender };
}

export function evaluateTeammateAvailability(input: {
  receiver: InternalLineupPlayer;
  target: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const receiverPosition =
    input.previousPositionState.players.get(input.receiver.userPlayerId) ?? input.receiver.anchors;
  const nearestMarker = input.defending
    .filter((player) => player.role !== "GK")
    .map((defender) => {
      const defenderPosition =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      return Math.min(
        distance(defenderPosition, receiverPosition),
        distance(defenderPosition, input.target),
      );
    })
    .sort((left, right) => left - right)[0];
  const markerDistance = nearestMarker ?? 28;
  const role = normalizeRole(input.receiver.role);
  const roleAvailability = role === "CM" ? 0.08 : role === "W" || role === "ST" ? 0.04 : 0;

  return clamp((markerDistance - 5) / 24 + roleAvailability, 0, 1);
}

function evaluateReceiverPressureProfile(input: {
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  target: TrajectoryPoint;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const defenders = input.defending
    .filter((player) => player.role !== "GK")
    .map((defender) => {
      const defenderPosition =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      return {
        defender,
        distanceToReceiver: distance(defenderPosition, input.receiverPosition),
        distanceToTarget: distance(defenderPosition, input.target),
      };
    });
  const nearestDistance =
    defenders
      .map((item) => Math.min(item.distanceToReceiver, item.distanceToTarget))
      .sort((left, right) => left - right)[0] ?? 99;
  const nearbyCount = defenders.filter(
    (item) => item.distanceToReceiver <= 8 || item.distanceToTarget <= 7,
  ).length;
  const receiverRole = normalizeRole(input.receiver.role);
  const canReceiveUnderPressure =
    receiverRole === "ST" || receiverRole === "CM" || receiverRole === "DM";

  return {
    nearestDistance,
    nearbyCount,
    pressureScore: clamp((9 - nearestDistance) / 8 + nearbyCount * 0.18, 0, 1),
    canReceiveUnderPressure,
  };
}

function getNearestDefenderDistance(
  point: TrajectoryPoint,
  defending: InternalLineupPlayer[],
  previousPositionState: PositionState,
) {
  return (
    defending
      .filter((player) => player.role !== "GK")
      .map((defender) => {
        const defenderPosition =
          previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
        return distance(defenderPosition, point);
      })
      .sort((left, right) => left - right)[0] ?? 99
  );
}

export function evaluateTacticalAdvantage(input: {
  receiver: InternalLineupPlayer;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
}) {
  const direction = attackDirection(input.possession);
  const forwardProgress = (input.to.y - input.from.y) * direction;
  const goalY = input.possession === "home" ? 4 : 96;
  const goalDistance = Math.abs(input.to.y - goalY);
  const role = normalizeRole(input.receiver.role);
  const forwardScore = clamp((forwardProgress + 8) / 28, 0, 1);
  const goalThreat = clamp((62 - goalDistance) / 54, 0, 1);
  const widthValue = role === "W" ? clamp(Math.abs(input.to.x - 50) / 38, 0, 1) : 0.5;

  return clamp(forwardScore * 0.5 + goalThreat * 0.32 + widthValue * 0.18, 0, 1);
}

function evaluatePassChanceCreation(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const direction = attackDirection(input.possession);
  const role = normalizeRole(input.receiver.role);
  const goalY = input.possession === "home" ? 4 : 96;
  const goal = { x: 50, y: goalY };
  const forwardProgress = (input.to.y - input.from.y) * direction;
  const receiveDistanceToGoal = pitchDistanceMeters(input.to, goal);
  const centrality = clamp((24 - Math.abs(input.to.x - 50)) / 24, 0, 1);
  const finalThird = isFinalThird(input.possession, input.to.y);
  const laneToGoal = evaluateShotLane({
    from: input.to,
    to: goal,
    defending: input.defending,
    previousPositionState: input.previousPositionState,
  });
  const nearestDefenderDistance = getNearestDefenderDistance(
    input.to,
    input.defending,
    input.previousPositionState,
  );
  const cutbackLane =
    finalThird && Math.abs(input.to.x - 50) >= 18
      ? clamp((input.possession === "home" ? input.to.y : 100 - input.to.y) / 35, 0, 1)
      : 0;
  const betweenLines =
    role === "CM" || role === "DM" || role === "ST"
      ? clamp((18 - nearestDefenderDistance) / 18, 0, 1)
      : 0;
  const receiverShotWindow =
    receiveDistanceToGoal <= getRoleMaxShotDistance(role, false) + 2.5
      ? clamp((getRoleMaxShotDistance(role, false) + 4 - receiveDistanceToGoal) / 18, 0, 1)
      : 0;

  return clamp(
    clamp(forwardProgress / 26, 0, 1) * 0.28 +
      centrality * 0.14 +
      laneToGoal.score * 0.2 +
      receiverShotWindow * 0.22 +
      cutbackLane * 0.12 +
      betweenLines * 0.1,
    0,
    1,
  );
}

function evaluateSupportGeometry(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
}) {
  const direction = attackDirection(input.possession);
  const passDistance = distance(input.from, input.to);
  const forwardProgress = (input.to.y - input.from.y) * direction;
  const lateralSeparation = Math.abs(input.to.x - input.from.x);
  const receiverReach = distance(input.receiverPosition, input.to);
  const actorRole = normalizeRole(input.actor.role);
  const receiverRole = normalizeRole(input.receiver.role);
  const triangleDistance = clamp(1 - Math.abs(passDistance - 22) / 30, 0, 1);
  const diagonalLane =
    clamp(lateralSeparation / 28, 0, 1) * clamp((forwardProgress + 8) / 24, 0, 1);
  const reachableSpace = clamp(
    (getReceiverReachForTick(input.receiver) * 1.6 - receiverReach) / 10,
    0,
    1,
  );
  const safetyOutlet =
    forwardProgress < -2 && (actorRole === "CB" || actorRole === "FB" || receiverRole === "CM")
      ? 0.18
      : 0;
  const widthRelief =
    receiverRole === "W" || receiverRole === "FB"
      ? clamp(Math.abs(input.to.x - 50) / 42, 0, 1) * 0.14
      : 0;

  return clamp(
    triangleDistance * 0.3 +
      diagonalLane * 0.26 +
      reachableSpace * 0.24 +
      clamp(forwardProgress / 28, 0, 1) * 0.18 +
      safetyOutlet +
      widthRelief,
    0,
    1,
  );
}

function evaluateCombinationPattern(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
}) {
  const actorRole = normalizeRole(input.actor.role);
  const receiverRole = normalizeRole(input.receiver.role);
  const direction = attackDirection(input.possession);
  const forwardProgress = (input.to.y - input.from.y) * direction;
  const sameFlank = isSameFlank(input.actor.anchors.x, input.receiver.anchors.x);
  const lateralGap = Math.abs(input.actor.anchors.x - input.receiver.anchors.x);
  const receiverHalfSpace = input.to.x >= 24 && input.to.x <= 76;
  const receiverWide = Math.abs(input.to.x - 50) >= 28;
  const finalThird = isFinalThird(input.possession, input.from.y);
  const actorIsForward = actorRole === "ST" || actorRole === "W";
  const receiverIsForward = receiverRole === "ST" || receiverRole === "W";
  let score = 0;

  if (actorIsForward && receiverIsForward) {
    score += finalThird ? 0.42 : 0.28;
    if (forwardProgress >= -5 && forwardProgress <= 12) score += 0.14;
    if (lateralGap >= 6 && lateralGap <= 28) score += 0.12;
  }

  if (
    ((actorRole === "W" && receiverRole === "FB") ||
      (actorRole === "FB" && receiverRole === "W")) &&
    sameFlank
  ) {
    score += receiverWide ? 0.34 : 0.26;
    if (forwardProgress >= -2) score += 0.12;
  }

  if (
    ((actorRole === "CM" || actorRole === "DM") && receiverRole === "W") ||
    (actorRole === "W" && (receiverRole === "CM" || receiverRole === "DM"))
  ) {
    score += receiverHalfSpace || lateralGap >= 16 ? 0.28 : 0.16;
  }

  if (
    actorRole === "ST" &&
    (receiverRole === "CM" || receiverRole === "DM") &&
    forwardProgress < 2
  ) {
    score += 0.3;
  }

  if (actorRole === "DM" && lateralGap >= 34) {
    score += 0.32;
  }

  if (actorRole === "FB" && (receiverRole === "CM" || receiverRole === "DM") && receiverHalfSpace) {
    score += 0.26;
  }

  return clamp(score, 0, 1);
}

function evaluateTrianglePattern(input: {
  lineup: InternalLineupPlayer[];
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  actorPosition: TrajectoryPoint;
  receiverPosition: TrajectoryPoint;
  possession: Side;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const direction = attackDirection(input.possession);
  const actorRole = normalizeRole(input.actor.role);
  const receiverRole = normalizeRole(input.receiver.role);
  const frontPair =
    (actorRole === "ST" || actorRole === "W") && (receiverRole === "ST" || receiverRole === "W");
  const candidates = input.lineup
    .filter((player) => {
      if (
        player.userPlayerId === input.actor.userPlayerId ||
        player.userPlayerId === input.receiver.userPlayerId
      ) {
        return false;
      }
      const role = normalizeRole(player.role);
      return role === "ST" || role === "W" || role === "CM";
    })
    .map((player) => {
      const position = getPlayerPosition(input.previousPositionState, player);
      const receiverToThird = distance(input.receiverPosition, position);
      const actorToThird = distance(input.actorPosition, position);
      const triangleArea = Math.abs(
        (input.receiverPosition.x - input.actorPosition.x) * (position.y - input.actorPosition.y) -
          (input.receiverPosition.y - input.actorPosition.y) * (position.x - input.actorPosition.x),
      );
      const returnLane = evaluatePassLane({
        from: input.receiverPosition,
        to: position,
        defending: input.defending,
        previousPositionState: input.previousPositionState,
      });
      const offside = evaluateOffside({
        receiver: player,
        receiverPosition: position,
        ball: input.actorPosition,
        defending: input.defending,
        possession: input.possession,
        previousPositionState: input.previousPositionState,
      });
      const forwardProgress = (position.y - input.actorPosition.y) * direction;
      const geometry = clamp(triangleArea / 150, 0, 1);
      const distanceFit =
        clamp(1 - Math.abs(receiverToThird - 14) / 18, 0, 1) *
        clamp(1 - Math.abs(actorToThird - 19) / 24, 0, 1);
      const role = normalizeRole(player.role);
      const forwardUnit = role === "ST" || role === "W";
      const score = offside.isOffside
        ? 0
        : clamp(
            geometry * 0.3 +
              distanceFit * 0.24 +
              returnLane.score * 0.24 +
              clamp((forwardProgress + 7) / 22, 0, 1) * 0.1 +
              (frontPair && forwardUnit ? 0.18 : forwardUnit ? 0.1 : 0.05) +
              (isFinalThird(input.possession, input.actorPosition.y) ? 0.08 : 0),
            0,
            1,
          );

      return { player, receiverToThird, triangleArea, score };
    })
    .filter(
      (item) => item.receiverToThird >= 6 && item.receiverToThird <= 30 && item.triangleArea >= 18,
    )
    .sort((left, right) => right.score - left.score);
  const selected = candidates[0] ?? null;

  return {
    score: selected?.score ?? 0,
    thirdRunner: selected && selected.score >= 0.42 ? selected.player : null,
  };
}

function evaluateOneTwoPattern(input: {
  actor: InternalLineupPlayer;
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  from: TrajectoryPoint;
  to: TrajectoryPoint;
  possession: Side;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const actorRole = normalizeRole(input.actor.role);
  const receiverRole = normalizeRole(input.receiver.role);
  const passDistance = distance(input.from, input.to);
  const lateralGap = Math.abs(input.from.x - input.to.x);
  const direction = attackDirection(input.possession);
  const forwardProgress = (input.to.y - input.from.y) * direction;
  const actorPressure = getNearestDefenderDistance(
    input.from,
    input.defending,
    input.previousPositionState,
  );
  const returnLaneTarget = {
    x: clamp(input.from.x + (input.from.x < 50 ? 5 : -5), 8, 92),
    y: clamp(input.from.y + direction * 8, 6, 94),
  };
  const returnLane = evaluatePassLane({
    from: input.to,
    to: returnLaneTarget,
    defending: input.defending,
    previousPositionState: input.previousPositionState,
  });
  const wallPlayer =
    receiverRole === "ST" || receiverRole === "CM" || receiverRole === "DM" || receiverRole === "W";
  const naturalPair =
    (actorRole === "FB" && receiverRole === "W") ||
    (actorRole === "W" && (receiverRole === "FB" || receiverRole === "CM")) ||
    (actorRole === "CM" && (receiverRole === "ST" || receiverRole === "W")) ||
    (actorRole === "ST" &&
      (receiverRole === "CM" || receiverRole === "W" || receiverRole === "ST")) ||
    (actorRole === "W" && (receiverRole === "ST" || receiverRole === "W"));

  if (!wallPlayer || passDistance > 24 || passDistance < 5) return 0;

  return clamp(
    (actorPressure <= 7 ? 0.24 : 0) +
      clamp((24 - passDistance) / 24, 0, 1) * 0.22 +
      clamp(lateralGap / 18, 0, 1) * 0.12 +
      clamp((forwardProgress + 5) / 16, 0, 1) * 0.1 +
      returnLane.score * 0.22 +
      (naturalPair ? (isFinalThird(input.possession, input.from.y) ? 0.24 : 0.16) : 0),
    0,
    1,
  );
}

export function getDebugPassTarget(input: {
  receiver: InternalLineupPlayer;
  receiverPreviousPosition: TrajectoryPoint;
  ball: TrajectoryPoint;
  tick: number;
  possession: Side;
  preferProgressive: boolean;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}): { target: TrajectoryPoint; intent: PassTargetIntent } {
  const direction = attackDirection(input.possession);
  const role = normalizeRole(input.receiver.role);
  const receiverState = input.previousPositionState.players.get(input.receiver.userPlayerId);
  const receiverVelocity = {
    x: Number(receiverState?.vx ?? 0),
    y: Number(receiverState?.vy ?? 0),
  };
  const forwardRunSpeed = receiverVelocity.y * direction;
  const passDistance = distance(input.ball, input.receiverPreviousPosition);
  const nearestMarkerDistance =
    input.defending
      .filter((player) => normalizeRole(player.role) !== "GK")
      .map((defender) => {
        const position =
          input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
        return distance(position, input.receiverPreviousPosition);
      })
      .sort((left, right) => left - right)[0] ?? 99;
  const offside = evaluateOffside({
    receiver: input.receiver,
    receiverPosition: input.receiverPreviousPosition,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const isForwardRunner =
    forwardRunSpeed >= 0.65 ||
    receiverState?.aiState === "ATTACK_SPACE" ||
    receiverState?.aiState === "RUN_ON_SHOULDER" ||
    receiverState?.aiState === "CURVED_RUN" ||
    receiverState?.aiState === "DIAGONAL_RUN";
  const throughPoint = getThroughPassTarget({
    receiver: input.receiver,
    receiverPreviousPosition: input.receiverPreviousPosition,
    ball: input.ball,
    tick: input.tick,
    possession: input.possession,
    defending: input.defending,
    previousPositionState: input.previousPositionState,
  });
  const canPlayThrough =
    Boolean(throughPoint) &&
    input.preferProgressive &&
    !offside.isOffside &&
    (role === "ST" || role === "W") &&
    isForwardRunner &&
    nearestMarkerDistance >= 4.5 &&
    passDistance >= 10;

  if (throughPoint && canPlayThrough) {
    return { target: throughPoint, intent: "through" };
  }

  return {
    target: {
      x: input.receiverPreviousPosition.x,
      y: input.receiverPreviousPosition.y,
    },
    intent: "feet",
  };
}

function getThroughPassTarget(input: {
  receiver: InternalLineupPlayer;
  receiverPreviousPosition: TrajectoryPoint;
  ball: TrajectoryPoint;
  tick: number;
  possession: Side;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}): TrajectoryPoint | null {
  const role = normalizeRole(input.receiver.role);
  const infiltrationBias = getClampedPlayerAiTendency(
    input.receiver,
    "boxInfiltrationBias",
    0,
    0,
    1,
  );
  const isInfiltratingMidfielder = role === "CM" && infiltrationBias >= 0.5;
  if (role !== "ST" && role !== "W" && !isInfiltratingMidfielder) return null;

  const direction = attackDirection(input.possession);
  const offside = evaluateOffside({
    receiver: input.receiver,
    receiverPosition: input.receiverPreviousPosition,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  if (offside.isOffside) return null;

  const lineGap = Math.abs(input.receiverPreviousPosition.y - offside.lineY);
  const forwardFromBall = (input.receiverPreviousPosition.y - input.ball.y) * direction;
  const canBreakLine =
    (role === "ST" || role === "W" || isInfiltratingMidfielder) &&
    forwardFromBall > -8 &&
    lineGap <= 18 &&
    distance(input.ball, input.receiverPreviousPosition) <= 38;

  if (!canBreakLine) return null;

  const laneShift =
    role === "W"
      ? getWideLaneDirection(input.receiver) *
        (input.receiverPreviousPosition.x <= 13 || input.receiverPreviousPosition.x >= 87 ? -3 : 4)
      : (((input.tick + input.receiver.userPlayerId) % 3) - 1) * 3;
  const lineSafety = direction < 0 ? offside.lineY + 1.2 : offside.lineY - 1.2;
  const breakDepth = role === "ST" ? 9.5 : isInfiltratingMidfielder ? 10.5 : 8;
  const desiredY = clamp(Math.min(94, Math.max(6, lineSafety + direction * breakDepth)), 6, 94);
  const desired = {
    x: clamp(
      role === "W"
        ? lerp(
            input.receiverPreviousPosition.x,
            input.receiverPreviousPosition.x <= 13 || input.receiverPreviousPosition.x >= 87
              ? getWideLaneX(input.receiver) < 50
                ? 32
                : 68
              : getWideLaneX(input.receiver),
            0.48,
          ) + laneShift
        : lerp(input.receiverPreviousPosition.x, input.receiver.anchors.x, 0.25) + laneShift,
      8,
      92,
    ),
    y: desiredY,
  };
  const offBallRunBias = getClampedPlayerAiTendency(input.receiver, "offBallRunBias", 1, 0.6, 2);
  const receiverReach =
    getReceiverReachForTick(input.receiver) * (1.38 + (offBallRunBias - 1) * 0.22);

  return moveToward(input.receiverPreviousPosition, desired, receiverReach);
}

function evaluateThroughRun(input: {
  receiver: InternalLineupPlayer;
  receiverPosition: TrajectoryPoint;
  ball: TrajectoryPoint;
  target: TrajectoryPoint;
  possession: Side;
  defending: InternalLineupPlayer[];
  previousPositionState: PositionState;
}) {
  const role = normalizeRole(input.receiver.role);
  const infiltrationBias = getClampedPlayerAiTendency(
    input.receiver,
    "boxInfiltrationBias",
    0,
    0,
    1,
  );
  const isInfiltratingMidfielder = role === "CM" && infiltrationBias >= 0.5;
  if (role !== "ST" && role !== "W" && !isInfiltratingMidfielder) return 0;

  const direction = attackDirection(input.possession);
  const offside = evaluateOffside({
    receiver: input.receiver,
    receiverPosition: input.receiverPosition,
    ball: input.ball,
    defending: input.defending,
    possession: input.possession,
    previousPositionState: input.previousPositionState,
  });
  const breakProgress = (input.target.y - input.receiverPosition.y) * direction;
  const ballProgress = (input.target.y - input.ball.y) * direction;
  const lineGap = Math.abs(input.receiverPosition.y - offside.lineY);

  return clamp(
    clamp(breakProgress / 11, 0, 1) * 0.4 +
      clamp(ballProgress / 22, 0, 1) * 0.32 +
      clamp((18 - lineGap) / 18, 0, 1) * 0.28,
    0,
    isInfiltratingMidfielder ? 1.18 : 1,
  );
}

function projectReceiverPositionAtPass(
  position: TrajectoryPoint & { vx?: number; vy?: number; aiState?: PlayerAIState },
  intent: PassTargetIntent,
  target?: TrajectoryPoint,
): TrajectoryPoint {
  const leadSeconds = getPassReleaseProjectionSeconds(position, intent);
  const velocityProjection = {
    x: position.x + Number(position.vx ?? 0) * leadSeconds,
    y: position.y + Number(position.vy ?? 0) * leadSeconds,
  };
  const projected =
    intent === "through" && target
      ? moveToward(position, target, MOVEMENT.sprintSpeed * leadSeconds)
      : velocityProjection;

  return {
    x: clamp(projected.x, 0, 100),
    y: clamp(projected.y, 0, 100),
  };
}

function getPassReleaseProjectionSeconds(
  position: TrajectoryPoint & { aiState?: PlayerAIState },
  intent: PassTargetIntent,
) {
  const isCommittedForwardRun =
    position.aiState === "RUN_ON_SHOULDER" ||
    position.aiState === "ATTACK_SPACE_BEHIND" ||
    position.aiState === "CURVED_RUN" ||
    position.aiState === "DIAGONAL_RUN" ||
    position.aiState === "ATTACK_SPACE";
  const leadSeconds =
    intent === "through" ? (isCommittedForwardRun ? 0.38 : 0.3) : SIM_TICK_SECONDS * 0.35;
  return leadSeconds;
}

function projectBallPositionAtPass(
  ball: TrajectoryPoint,
  passer: TrajectoryPoint & { vx?: number; vy?: number },
  releaseSeconds: number,
): TrajectoryPoint {
  return {
    x: clamp(ball.x + Number(passer.vx ?? 0) * releaseSeconds, 0, 100),
    y: clamp(ball.y + Number(passer.vy ?? 0) * releaseSeconds, 0, 100),
  };
}

function getReceiverReachForTick(receiver: InternalLineupPlayer) {
  const role = normalizeRole(receiver.role);
  const athletic = clamp(
    (receiver.raw.stats.speed + receiver.raw.stats.acceleration) / 200,
    0.72,
    1.1,
  );
  const roleSpeed =
    role === "W" || role === "ST" ? 10.2 : role === "CM" ? 9 : role === "FB" ? 8.8 : 7.6;

  return roleSpeed * athletic * PASS_RECEIVE_WINDOW_SECONDS * PLAYER_MOVEMENT_TEMPO_MULTIPLIER;
}

/** logic.md 8.3 EE1–EE3: Eagle Eye looks for a pass the forward can finish first time. */
export const EAGLE_EYE_BALANCE = Object.freeze({
  // logic.md 8.3 EE8: wide enough to be used 2+ times a match (were 20 / 0.15).
  maxGoalMeters: 26,
  minFirstTimeXg: 0.05,
  /** EE8: the skill pass leaves at once: no wind-up before it is played (s). */
  releaseSeconds: 0,
  /** The forward can get there while the ball is in the air (units). */
  maxRunUnits: 10,
  /** Lead in front of him when he is not played to feet. */
  leadUnits: 3,
  /** EE8: the ball into his run in behind, this far ahead toward goal… */
  runLeadUnits: 6,
  /** …or into the space behind the line (a sprint of the skill pass's flight). */
  deepRunLeadUnits: 9,
  /** EE9: at the drop he keeps it unless a defender is this much earlier (s)… */
  receiverPrioritySeconds: 0.6,
  /** …and he may be this late to the drop and still take it (s). */
  receiverWindowSeconds: 0.6,
  /** Never into the keeper's area: this far from the goal line at least. */
  minGoalLineUnits: 10,
  /** The keeper must be at least this much further from the spot… */
  keeperMarginUnits: 4,
  /** …and every defender this much (EE9 settles the race at the drop). */
  defenderMarginUnits: 0.5,
});

export function evaluateBallPressure(input: {
  actor: InternalLineupPlayer;
  defending: InternalLineupPlayer[];
  ball: TrajectoryPoint;
  possession: Side;
  previousPositionState: PositionState;
}) {
  const direction = attackDirection(input.possession);
  const actorPosition =
    input.previousPositionState.players.get(input.actor.userPlayerId) ?? input.actor.anchors;
  const pressurePoints = input.defending
    .filter((player) => player.role !== "GK")
    .map((defender) => {
      const position =
        input.previousPositionState.players.get(defender.userPlayerId) ?? defender.anchors;
      const defenderDistance = Math.min(
        distance(position, input.ball),
        distance(position, actorPosition),
      );
      const forwardGap = (position.y - input.ball.y) * direction;
      const lateralGap = Math.abs(position.x - input.ball.x);
      return {
        distance: defenderDistance,
        isFront: forwardGap >= -1.5 && lateralGap <= 15,
        isRear: forwardGap < -1.5 && lateralGap <= 12,
      };
    });
  const distances = pressurePoints.map((item) => item.distance);
  const nearestDistance = distances.sort((left, right) => left - right)[0] ?? 30;
  const nearbyCount = distances.filter((value) => value <= 8).length;
  const frontDistances = pressurePoints
    .filter((item) => item.isFront)
    .map((item) => item.distance)
    .sort((left, right) => left - right);
  const rearDistances = pressurePoints
    .filter((item) => item.isRear)
    .map((item) => item.distance)
    .sort((left, right) => left - right);
  const frontDistance = frontDistances[0] ?? 30;
  const rearDistance = rearDistances[0] ?? 30;
  const frontNearbyCount = frontDistances.filter((value) => value <= 9).length;

  return {
    distance: nearestDistance,
    nearbyCount,
    frontDistance,
    rearDistance,
    frontNearbyCount,
    score: clamp(
      (12 - frontDistance) / 10 + frontNearbyCount * 0.09 + (rearDistance <= 3 ? 0.08 : 0),
      0,
      1,
    ),
  };
}
