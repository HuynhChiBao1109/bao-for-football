/**
 * generateNextMatchTick step for a pass: offside, interception, misplaced pass and delivery (plan.md Phase 4.2).
 */
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import { EMatchEvent } from "./enums";
import {
  getMisplacedPassChance,
  getMisplacedPassTarget,
  isLoftedPassStyle,
} from "./match-pass-interception.util";
import { buildEagleEyePassTrajectory } from "./match-skills.util";
import { SIM_TICK_SECONDS } from "./match-movement.util";
import { findEarlierTeammate, rankArrivals } from "./match-ball-race.util";
import type { MatchOutcomeCode } from "./match-rebound.util";
import {
  getMatchMovementDeltaSeconds,
  getMatchPassPresentation,
  retargetMatchTrajectory,
} from "./match-flow.util";
import type { Side, MatchCombination, MatchNextTickResult } from "./match-types";
import { TICKS_PER_SECOND, FRAMES_PER_ACTION } from "./match-constants";
import { createDeterministicSkillRandom } from "./match-random.util";
import {
  getPlayerPosition,
  findNearestPlayer,
  distance,
  normalizeRole,
  clamp,
} from "./match-geometry.util";
import { consumeSkillCharge } from "./match-player.util";
import { createHighlight } from "./match-stats.util";
import { isOutOfPlayBall, getLoftedDefenceChase, toRacePlayers } from "./match-ball.util";
import { isBehindLastDefender, evaluateOffside, checkOffsideOnReceive } from "./match-offside.util";
import {
  getPassBreakFrame,
  getPassFlightScale,
  getLoftedLandingRollSpeed,
  getPassBreakTiming,
  getPasserAccuracy,
  LOFTED_OFF_AIM_METERS,
} from "./match-pass-flight.util";
import {
  applyControlledPassError,
  resolveDebugPassingAction,
  getPassStyleLabel,
} from "./match-pass.util";
import {
  getDeliveryBoxRunTargets,
  mergeAttackingTargets,
  serializeAttackingDecision,
  getCombinationReceiverPriority,
  getCombinationRunTargets,
  countConsecutivePossessionTicks,
} from "./match-decision.util";
import { buildSnapshot } from "./match-snapshot.util";
import type { TickTempoState } from "./match-tick-context";

/** The carrier passes: offside, interception, misplaced pass or delivery. */
export function resolvePassTick(tick: TickTempoState): MatchNextTickResult {
  const {
    attacking,
    defending,
    actor,
    previousPositionState,
    latestTick,
    actionTick,
    possession,
    previousTicks,
    activeCombination,
    attackingDecision,
    frameId,
    minute,
    second,
    nextTickValue,
    phase,
    homeLineup,
    awayLineup,
  } = tick;
  const passDecision = resolveDebugPassingAction({
    lineup: attacking,
    defending,
    actor,
    previousPositionState,
    ball: latestTick.ball,
    tick: latestTick.tick,
    nextTick: actionTick,
    possession,
    preferProgressive:
      countConsecutivePossessionTicks(previousTicks, possession) <=
      Math.max(5, Math.round(4 * TICKS_PER_SECOND)),
    preferredReceiverIds: activeCombination
      ? getCombinationReceiverPriority(activeCombination)
      : undefined,
    forcedPassStyle: activeCombination ? "one_two" : undefined,
    forcedSelection:
      attackingDecision.selected.kind === "pass" && attackingDecision.selected.receiverId != null
        ? {
            receiverId: attackingDecision.selected.receiverId,
            passStyle: attackingDecision.selected.passStyle ?? "short",
            target: applyControlledPassError({
              target: attackingDecision.selected.target,
              decision: attackingDecision,
              nextTick: actionTick,
              playerId: actor.userPlayerId,
            }),
            estimatedCompletion:
              (attackingDecision.selected.pass?.completionProbability ?? 0.5) *
              (1 - attackingDecision.selected.executionError * 0.24),
            runTiming: attackingDecision.selected.runTiming,
          }
        : undefined,
  });
  const {
    receiver,
    ballTarget,
    pressDefender,
    passStyle,
    targetIntent: passTargetIntent,
    skill: passSkill,
    skillLabel: passSkillLabel,
    selectionPhase: passSelectionPhase,
    estimatedCompletion: passEstimatedCompletion,
    offside,
    offsideSnapshot,
    triangleRunner,
  } = passDecision;
  const passOrigin = { x: latestTick.ball.x, y: latestTick.ball.y };
  const passPresentation = getMatchPassPresentation({
    from: passOrigin,
    intendedTarget: ballTarget,
    style: passStyle,
    frames: FRAMES_PER_ACTION,
    curveSign: ((actionTick + actor.userPlayerId + receiver.userPlayerId) % 2) * 2 - 1,
    hasSkill: passSkill != null,
    // logic.md 25.23 BF10–BF11: a lofted ball's time in the air.
    isKeeper: normalizeRole(actor.role) === "GK",
    flightScale: getPassFlightScale(actor, actionTick),
  });
  const intendedPassBallPath =
    passSkill === EPlayerSkill.EAGLE_EYE
      ? buildEagleEyePassTrajectory(
          passOrigin.x,
          passOrigin.y,
          ballTarget.x,
          ballTarget.y,
          possession,
          FRAMES_PER_ACTION,
        )
      : passPresentation.trajectory;
  const defensiveAction = passDecision.interception;
  const offsideReceive = checkOffsideOnReceive(receiver, offsideSnapshot);

  if (offsideReceive.offsideCalledOnReceive) {
    // logic.md 8.5 AC5: the cross was played; its charge is spent.
    consumeSkillCharge(actor, passSkill === EPlayerSkill.ARC_CROSS ? passSkill : null);
    const newPossession: Side = possession === "home" ? "away" : "home";
    const freeKickTaker =
      pressDefender ??
      findNearestPlayer(defending, ballTarget, (player) => player.role !== "GK") ??
      defending[0];
    const receiverPositionAtPass =
      offsideSnapshot?.receiverPositionAtPass ?? getPlayerPosition(previousPositionState, receiver);
    const offsideSpot = {
      x: clamp(receiverPositionAtPass.x, 6, 94),
      y: clamp(receiverPositionAtPass.y, 6, 94),
    };
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: newPossession,
      homeLineup,
      awayLineup,
      ballOwner: freeKickTaker,
      ball: offsideSpot,
      ballPath: retargetMatchTrajectory(intendedPassBallPath, offsideSpot),
      highlight: createHighlight(
        EMatchEvent.OFFSIDE,
        `Tick ${nextTickValue}: ${receiver.shortName} viet vi khi nhan ${getPassStyleLabel(passStyle)}`,
        newPossession,
        freeKickTaker.userPlayerId,
        null,
        null,
      ),
      activeSkill: null,
      durationMsOverride: passPresentation.durationMs,
      focusId: freeKickTaker.userPlayerId,
      pressId: null,
      forceLooseBall: true,
      attackingDecision,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.OFFSIDE,
        minute,
        teamId: freeKickTaker.teamId,
        actorPlayerId: freeKickTaker.userPlayerId,
        secondaryPlayerId: receiver.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          reason: "offside",
          offenderPlayerId: receiver.userPlayerId,
          passStyle,
          passTargetIntent,
          passSelectionPhase,
          passEstimatedCompletion,
          lineY: offside.lineY,
          offsideSnapshot,
          receiverWasOffsideAtPass: offsideReceive.receiverWasOffsideAtPass,
          passWasLegal: false,
          offsideCalledOnReceive: true,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: offsideSpot,
          recoveredPossession: newPossession,
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }

  const interceptor = defensiveAction?.defender ?? null;
  if (defensiveAction && interceptor) {
    // logic.md 25.23 BF1: in at the pass's pace, off him at its own.
    const breakTiming = getPassBreakTiming({
      passBreak: defensiveAction,
      passOrigin,
      ballPath: intendedPassBallPath,
      passDurationMs: passPresentation.durationMs,
    });
    const breakFrame = getPassBreakFrame({
      passBreak: defensiveAction,
      possession,
      passer: actor,
      passOrigin,
      ballPath: intendedPassBallPath,
      timing: breakTiming,
    });
    // logic.md 8.5 AC5: an Arc Cross the defence still wins was played all the
    // same: the charge is spent and the label says so.
    consumeSkillCharge(actor, passSkill === EPlayerSkill.ARC_CROSS ? passSkill : null);
    const crossSkillNote =
      passSkill === EPlayerSkill.ARC_CROSS
        ? `${actor.shortName} dung ${passSkillLabel}, `
        : "";
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      homeLineup,
      awayLineup,
      ...breakFrame,
      highlight: createHighlight(
        EMatchEvent.INTERCEPTION,
        `Tick ${nextTickValue}: ${crossSkillNote}${interceptor.shortName} ${defensiveAction.label}`,
        interceptor.side,
        interceptor.userPlayerId,
        actor.userPlayerId,
        // logic.md 8.2 IG7: the keeper's Iron Grip claim shows as his skill.
        defensiveAction.skill ?? null,
        { outcome: defensiveAction.outcome },
      ),
      activeSkill: null,
      durationMsOverride: breakTiming?.durationMs ?? passPresentation.durationMs,
      attackingDecision,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.INTERCEPTION,
        minute,
        teamId: interceptor.teamId,
        actorPlayerId: interceptor.userPlayerId,
        secondaryPlayerId: actor.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: breakFrame.ball,
          contact: defensiveAction.contact,
          outcome: defensiveAction.outcome ?? (defensiveAction.isControlled ? "P3" : "P4"),
          recoveredPossession: breakFrame.possession,
          passStyle,
          passTargetIntent,
          passSelectionPhase,
          passEstimatedCompletion,
          offsideSnapshot,
          receiverWasOffsideAtPass: passDecision.receiverWasOffsideAtPass,
          passWasLegal: passDecision.passWasLegal,
          offsideCalledOnReceive: false,
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }

  const combination: MatchCombination | null = activeCombination
    ? {
        ...activeCombination,
        step: 2,
        expiresAtTick: nextTickValue + Math.max(2, Math.round(1.2 * TICKS_PER_SECOND)),
      }
    : passStyle === "one_two"
      ? {
          kind: triangleRunner ? "triangle" : "one_two",
          step: 1,
          initiatorPlayerId: actor.userPlayerId,
          wallPlayerId: receiver.userPlayerId,
          thirdRunnerPlayerId: triangleRunner?.userPlayerId ?? null,
          expiresAtTick: nextTickValue + Math.max(3, Math.round(1.8 * TICKS_PER_SECOND)),
        }
      : null;
  // P5 / P6: the pass itself is bad. P7: somebody else gets to it first.
  const passAccuracy = getPasserAccuracy(actor, passStyle);
  const deliveryRandom = createDeterministicSkillRandom(
    actionTick * 61 + 19,
    actor.userPlayerId * 13 + receiver.userPlayerId,
  );
  const presserGap = Math.min(
    99,
    ...defending.map((player) =>
      distance(getPlayerPosition(previousPositionState, player), passOrigin),
    ),
  );
  // logic.md 25.21 LP1 / LP2: a lofted ball already comes down where it was
  // sampled; P5 is for ground passes. Far off its aim it is nobody's ball yet.
  const loftedErrorMeters = passDecision.loftedErrorMeters ?? null;
  const loftedOffAim = loftedErrorMeters != null && loftedErrorMeters > LOFTED_OFF_AIM_METERS;
  const isMisplaced =
    loftedErrorMeters == null &&
    passSkill == null &&
    normalizeRole(actor.role) !== "GK" &&
    deliveryRandom() <
      getMisplacedPassChance({
        passerAccuracy: passAccuracy,
        pressure: clamp((6 - presserGap) / 6, 0, 1),
        passDistance: distance(passOrigin, ballTarget),
        passStyle,
      });
  // An accurate pass stays on the pitch; a lofted one may drift out.
  const accurateTarget =
    loftedErrorMeters != null
      ? { x: ballTarget.x, y: ballTarget.y }
      : { x: clamp(ballTarget.x, 5, 95), y: clamp(ballTarget.y, 5, 95) };
  const deliveredTarget = isMisplaced
    ? getMisplacedPassTarget({ from: passOrigin, to: accurateTarget, random: deliveryRandom })
    : accurateTarget;
  const passGoesOut = isOutOfPlayBall(deliveredTarget);
  const deliveryArrivals = rankArrivals(
    toRacePlayers([attacking], previousPositionState),
    deliveredTarget,
  );
  const earlierTeammate = passGoesOut
    ? null
    : findEarlierTeammate({
        arrivals: deliveryArrivals,
        receiverId: receiver.userPlayerId,
        passerId: actor.userPlayerId,
        side: possession,
        flightSeconds: getMatchMovementDeltaSeconds({
          durationMs: passPresentation.durationMs,
          isOpenPlay: true,
          baseTickSeconds: SIM_TICK_SECONDS,
        }),
        isEligible: (playerId) => {
          const teammate = attacking.find((player) => player.userPlayerId === playerId);
          return (
            teammate != null &&
            !evaluateOffside({
              receiver: teammate,
              receiverPosition: getPlayerPosition(previousPositionState, teammate),
              ball: latestTick.ball,
              defending,
              possession,
              previousPositionState,
            }).isOffside
          );
        },
      });
  const passReceiver =
    (earlierTeammate
      ? attacking.find((player) => player.userPlayerId === earlierTeammate.id)
      : null) ?? receiver;
  const deliveryOutcome: MatchOutcomeCode | undefined = passGoesOut
    ? "P6"
    : isMisplaced
      ? "P5"
      : earlierTeammate
        ? "P7"
        : undefined;
  // logic.md 25.21 AD16: the duel is played where the pass really comes down.
  const aerialDrop = deliveryOutcome ? null : (passDecision.aerialDrop ?? null);
  const aerialRival =
    aerialDrop?.goerId != null
      ? (defending.find((player) => player.userPlayerId === aerialDrop.goerId) ?? null)
      : null;
  const deliveryNote = passGoesOut
    ? ", bong di ra ngoai"
    : isMisplaced
      ? ", duong chuyen hong"
      : earlierTeammate
        ? `, ${passReceiver.shortName} o gan hon lao toi lay bong`
        : aerialRival
          ? `, ${aerialRival.shortName} len tranh chap`
          : loftedOffAim
            ? ", bong roi lech diem"
            : "";
  const passTargets = mergeAttackingTargets(
    attackingDecision.intentions,
    combination
      ? getCombinationRunTargets({
          attacking,
          defending,
          possession,
          actor,
          receiver,
          combination,
          positionState: previousPositionState,
        })
      : !passGoesOut && (passStyle === "cross" || passStyle === "cut_back")
        ? getDeliveryBoxRunTargets({
            attacking,
            possession,
            actor,
            receiver: passReceiver,
            origin: passOrigin,
            delivery: deliveredTarget,
            playersInBox: attackingDecision.situation.tactics.playersInBox,
            positionState: previousPositionState,
            seed: actionTick * 71 + 29,
          })
        : undefined,
    [passReceiver.userPlayerId],
  );
  const passLabel =
    combination?.kind === "triangle"
      ? combination.step === 1
        ? "phoi hop tam giac"
        : "chuyen cho nguoi thu ba"
      : getPassStyleLabel(
          passStyle,
          isBehindLastDefender(ballTarget, defending, possession, previousPositionState),
        );
  consumeSkillCharge(actor, passSkill);
  const snapshot = buildSnapshot({
    frameId,
    minute,
    second,
    tick: nextTickValue,
    matchStep: "play",
    phase,
    homeScore: Number(latestTick.homeScore ?? 0),
    awayScore: Number(latestTick.awayScore ?? 0),
    possession,
    homeLineup,
    awayLineup,
    ballOwner: passReceiver,
    ball: deliveredTarget,
    ballPath: isMisplaced
      ? retargetMatchTrajectory(intendedPassBallPath, deliveredTarget)
      : intendedPassBallPath,
    highlight: createHighlight(
      EMatchEvent.PASS,
      `Tick ${nextTickValue}: ${actor.shortName} ${
        passSkill === EPlayerSkill.ARC_CROSS
          ? `dung ${passSkillLabel} tat bong bong cho`
          : passSkill
            ? `dung ${passSkillLabel} mo duong vuot tuyen cho`
            : `${passLabel} cho`
      } ${receiver.shortName}${deliveryNote}`,
      possession,
      actor.userPlayerId,
      passReceiver.userPlayerId,
      passSkill,
      {
        passStyle,
        combination: deliveryOutcome ? null : combination,
        outcome: deliveryOutcome,
      },
    ),
    activeSkill: passSkill,
    passTargetIntent: deliveryOutcome ? "lead" : passTargetIntent,
    loose: {
      source: "pass",
      side: possession,
      passPending: isMisplaced || loftedOffAim,
      ...(aerialDrop ? { aerialDrop } : {}),
      // logic.md 25.23 BF6: where it comes down it runs on, less off a good passer.
      ...(isLoftedPassStyle(passStyle)
        ? {
            rollSpeed: getLoftedLandingRollSpeed({
              from: { x: latestTick.ball.x, y: latestTick.ball.y },
              to: deliveredTarget,
              durationMs: passPresentation.durationMs,
              passer: actor,
              seed: actionTick,
            }),
          }
        : {}),
    },
    lastTouchSide: possession,
    passCredit:
      isMisplaced || loftedOffAim || passGoesOut
        ? { side: possession, attempted: 1, completed: 0 }
        : undefined,
    focusId: passReceiver.userPlayerId,
    pressId: aerialRival?.userPlayerId ?? pressDefender?.userPlayerId ?? null,
    setPieceTargetsOverride: passTargets,
    aerialChase: getLoftedDefenceChase({
      plan: passDecision.loftedDefence,
      landing: deliveredTarget,
      flightSeconds: passDecision.loftedFlightSeconds ?? passPresentation.durationMs / 1000,
      receiverId: aerialDrop ? passReceiver.userPlayerId : null,
    }),
    attackingDecision,
    durationMsOverride: passPresentation.durationMs,
    positionState: previousPositionState,
  });

  return {
    snapshot,
    event: {
      event: EMatchEvent.PASS,
      minute,
      teamId: actor.teamId,
      actorPlayerId: actor.userPlayerId,
      secondaryPlayerId: passReceiver.userPlayerId,
      payload: {
        label: snapshot.highlight.label,
        from: { x: latestTick.ball.x, y: latestTick.ball.y },
        to: deliveredTarget,
        intendedTarget: ballTarget,
        intendedReceiverId: receiver.userPlayerId,
        outcome: deliveryOutcome ?? "P11",
        passStyle,
        passTargetIntent,
        passSelectionPhase,
        passEstimatedCompletion,
        combination,
        skill: passSkill,
        skillLabel: passSkillLabel,
        receiverPositionAtPass: offsideSnapshot?.receiverPositionAtPass ?? ballTarget,
        receiverRunTarget: passTargetIntent === "through" ? ballTarget : null,
        offsideSnapshot,
        receiverWasOffsideAtPass: passDecision.receiverWasOffsideAtPass,
        passWasLegal: passDecision.passWasLegal,
        offsideCalledOnReceive: false,
        attackingDecision: serializeAttackingDecision(attackingDecision),
      },
    },
  };
}
