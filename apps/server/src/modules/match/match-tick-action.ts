/**
 * generateNextMatchTick steps for the ball carrier: clearance, shot and carry / dribble (plan.md Phase 4.2).
 */
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import {
  getClearanceBounceKeep,
  getKickedClearanceDurationMs,
  metersBetween as ballFlightMeters,
} from "./match-ball-flight.util";
import { EMatchEvent } from "./enums";
import {
  DRIBBLE_SKILLS,
  SKILL_CHARGE_RULES,
  getSkillDribbleEvadeChance,
  getSkillLabel,
} from "./match-skills.util";
import { TANK_TACKLE_REACH_UNITS } from "./match-tackle.util";
import { buildTankCharge, getTankContact } from "./match-tank-charge.util";
import {
  getBuildUpThird,
  getCarryStopPoint,
  getEarlyReleaseShare,
  getSeesChallengeChance,
} from "./match-safe-build-up.util";
import { getTouchPath } from "./match-clearance-flight.util";
import { getMatchActionDurationMs, getMatchPassPresentation } from "./match-flow.util";
import type { Side, SetPiecePlayerTarget, MatchNextTickResult } from "./match-types";
import { FRAMES_PER_ACTION } from "./match-constants";
import { createDeterministicSkillRandom } from "./match-random.util";
import { getPlayerPosition, distance, attackDirection, moveToward } from "./match-geometry.util";
import { beginAdvantage, judgeAdvantage } from "./match-advantage.util";
import {
  getFoulBallPath,
  getFoulTargets,
  getFoulTimingFields,
  getPlayOnOffenderTarget,
  getStepInDurationMs,
  getStepInTargets,
  getTackleFoulContact,
} from "./match-foul-contact.util";
import { addSkillCharge, consumeSkillCharge, getChargedSkill } from "./match-player.util";
import { hasPostChallengeControlProtection } from "./match-clock.util";
import { createHighlight } from "./match-stats.util";
import { isOutOfPlayBall, pathBetween } from "./match-ball.util";
import {
  resolveDebugDefensiveAction,
  getTacklePlayerTargets,
  TAKE_ON_BALANCE,
  evaluateDribbleDuelContext,
  resolveDribbleSkill,
  getSkillDribbleDuelContext,
  buildSkillDribbleFrame,
  buildDribbleBallPath,
  resolveTakeOnOutcome,
} from "./match-duel.util";
import { findReleaseChallenger, findStepInCandidates } from "./match-challenge.util";
import { toMatchRole } from "./match-roles.util";
import { resolveDebugShotAction } from "./match-shot-action.util";
import {
  mergeAttackingTargets,
  getCarrierActionTargets,
  serializeAttackingDecision,
} from "./match-decision.util";
import { buildSnapshot } from "./match-snapshot.util";
import type { TickPlayState, TickTempoState } from "./match-tick-context";

/** The carrier clears the ball. */
export function resolveClearanceTick(tick: TickPlayState): MatchNextTickResult | undefined {
  const {
    clearance,
    latestTick,
    actionTick,
    actor,
    frameId,
    minute,
    second,
    nextTickValue,
    phase,
    possession,
    homeLineup,
    awayLineup,
    preActionDefensivePlan,
    attackingDecision,
    previousPositionState,
  } = tick;
  if (clearance) {
    const from = { x: latestTick.ball.x, y: latestTick.ball.y };
    const presentation = getMatchPassPresentation({
      from,
      intendedTarget: clearance.target,
      style: "long",
      frames: FRAMES_PER_ACTION,
      curveSign: ((actionTick + actor.userPlayerId) % 2) * 2 - 1,
    });
    // logic.md 25.23 BF3 / BF6: it flies at its own speed and runs on after landing.
    const clearanceMeters = ballFlightMeters(from, clearance.target);
    const clearanceRollSpeed =
      clearance.speed *
      getClearanceBounceKeep(createDeterministicSkillRandom(actionTick * 53 + 3, actor.userPlayerId));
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
      ballOwner: actor,
      ball: clearance.target,
      ballPath: presentation.trajectory,
      highlight: createHighlight(
        EMatchEvent.PASS,
        `Tick ${nextTickValue}: ${actor.shortName} ${clearance.label}`,
        possession,
        actor.userPlayerId,
        null,
        null,
        { outcome: clearance.code },
      ),
      activeSkill: null,
      focusId: actor.userPlayerId,
      pressId: preActionDefensivePlan.primaryPresserId,
      forceLooseBall: true,
      loose: { source: "clearance", side: possession, rollSpeed: clearanceRollSpeed },
      lastTouchSide: possession,
      passCredit: { side: possession, attempted: 0, completed: 0 },
      committedIds: [actor.userPlayerId],
      durationMsOverride: getKickedClearanceDurationMs(
        clearanceMeters,
        clearance.speed,
        isOutOfPlayBall(clearance.target),
      ),
      attackingDecision,
      positionState: previousPositionState,
    });
    return {
      snapshot,
      event: {
        event: EMatchEvent.PASS,
        minute,
        teamId: actor.teamId,
        actorPlayerId: actor.userPlayerId,
        secondaryPlayerId: null,
        payload: {
          label: snapshot.highlight.label,
          clearance: true,
          outcome: clearance.code,
          result: clearance.result,
          from,
          to: clearance.target,
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }
  return undefined;
}

/** The carrier shoots. */
export function resolveShotTick(tick: TickTempoState): MatchNextTickResult | undefined {
  const {
    attackingDecision,
    actor,
    attacking,
    defending,
    possession,
    latestTick,
    previousPositionState,
    actionTick,
    frameId,
    minute,
    second,
    nextTickValue,
    phase,
    homeLineup,
    awayLineup,
  } = tick;
  const shotAction =
    attackingDecision.selected.kind === "shoot"
      ? resolveDebugShotAction(
          {
            shooter: actor,
            attacking,
            defending,
            possession,
            ball: latestTick.ball,
            previousPositionState,
            nextTick: actionTick,
            latestEvent: latestTick.highlight?.event ?? null,
            forcedShotStyle: attackingDecision.selected.shotStyle,
            forcedExpectedGoal: attackingDecision.selected.shot?.expectedGoalValue,
          },
          true,
        )
      : null;

  if (shotAction) {
    const homeScore =
      Number(latestTick.homeScore ?? 0) + (shotAction.isGoal && possession === "home" ? 1 : 0);
    const awayScore =
      Number(latestTick.awayScore ?? 0) + (shotAction.isGoal && possession === "away" ? 1 : 0);
    const keeper = shotAction.keeper;
    const blocker = shotAction.blocker;
    const nextOwner = shotAction.isGoal ? actor : (blocker?.player ?? keeper);
    const shotTargets =
      mergeAttackingTargets(
        attackingDecision.intentions,
        getCarrierActionTargets(attackingDecision, actor),
      ) ?? new Map<number, SetPiecePlayerTarget>();
    if (blocker) {
      // He lunges into the line of the shot.
      shotTargets.set(blocker.player.userPlayerId, {
        target: blocker.contact,
        intent: "press",
        aiState: "PRESS_BALL",
      });
    }
    consumeSkillCharge(actor, shotAction.skill);
    // logic.md 8.5 IG6: the keeper's Iron Grip is spent once he goes for it.
    consumeSkillCharge(keeper, shotAction.keeperSkill ?? null);
    const ironGripSave = Boolean(shotAction.keeperSkill) && !shotAction.isGoal;
    // logic.md 25.38 WF2 / WF3: say when he set it onto his strong foot, or had to use the other.
    // Said first, so it reads right whatever follows (miss, save, block).
    const footNote =
      shotAction.shotMetadata?.strikingFoot === "weak"
        ? "dung chan khong thuan, "
        : shotAction.shotMetadata?.footShift
          ? "chinh bong sang chan thuan, "
          : "";
    const shotLabel = shotAction.skillLabel
      ? `dung ${shotAction.skillLabel}`
      : `${footNote}${shotAction.label}`;
    const keeperSkillLabel = shotAction.keeperSkill
      ? ironGripSave
        ? `, ${keeper.shortName} dung ${getSkillLabel(shotAction.keeperSkill)} cuu thua`
        : `, ${getSkillLabel(shotAction.keeperSkill)} cua ${keeper.shortName} khong can noi`
      : "";
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase,
      homeScore,
      awayScore,
      possession: shotAction.isGoal ? possession : possession === "home" ? "away" : "home",
      homeLineup,
      awayLineup,
      ballOwner: nextOwner,
      ball: shotAction.target,
      ballPath: shotAction.ballPath,
      highlight: createHighlight(
        shotAction.event,
        `Tick ${nextTickValue}: ${actor.shortName} ${shotLabel}${keeperSkillLabel}`,
        possession,
        actor.userPlayerId,
        (blocker?.player ?? keeper).userPlayerId,
        ironGripSave ? shotAction.keeperSkill! : shotAction.skill,
        { outcome: shotAction.outcome },
      ),
      activeSkill: shotAction.skill,
      focusId: actor.userPlayerId,
      pressId: keeper.userPlayerId,
      keeperAction: shotAction.keeperAction,
      // logic.md 25.40 GK2 / GK4: the height it is drawn with; a goal beats the keeper's reach.
      shot: {
        height: shotAction.shotHeight,
        ...(shotAction.isGoal
          ? {
              keeperId: keeper.userPlayerId,
              // GK7: he may be drawn diving the wrong way.
              wrongWay: { shooterId: actor.userPlayerId, seedTick: actionTick },
            }
          : {}),
      },
      forceLooseBall:
        Boolean(shotAction.forceLooseBall) ||
        (shotAction.event === EMatchEvent.GOALKEEPER_SAVE &&
          shotAction.shotMetadata.goalkeeperAction === "parry"),
      forceAttachBall: shotAction.forceAttachBall,
      durationMsOverride: shotAction.durationMsOverride,
      setPieceTargetsOverride: shotTargets,
      loose: { source: "shot", side: possession },
      committedIds: blocker ? [blocker.player.userPlayerId] : [],
      attackingDecision,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: shotAction.event,
        minute,
        teamId: actor.teamId,
        actorPlayerId: actor.userPlayerId,
        secondaryPlayerId: keeper.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: shotAction.target,
          ballPath: shotAction.ballPath,
          shotQuality: shotAction.shotQuality,
          distanceToGoal: shotAction.distanceToGoal,
          isGoal: shotAction.isGoal,
          outcome: shotAction.outcome ?? null,
          shotMetadata: shotAction.shotMetadata,
          shotStyle: attackingDecision.selected.shotStyle ?? null,
          attackingDecision: serializeAttackingDecision(attackingDecision),
          goalkeeperAction: shotAction.shotMetadata.goalkeeperAction,
          goalkeeperTarget: shotAction.shotMetadata.goalkeeperTarget,
          skill: shotAction.skill,
          skillLabel: shotAction.skillLabel,
          homeScore,
          awayScore,
        },
      },
    };
  }
  return undefined;
}

/** logic.md 25.52 LT4: how far he gets with the ball in the frame of the foul (as when he beats a tackle). */
const ADVANTAGE_CARRY_UNITS = 3.4;
/** LT1: how far the ball runs towards a team-mate in that frame. */
const ADVANTAGE_RUN_ON_UNITS = 5;

/** The carrier carries or dribbles, or a presser challenges before the release. */
export function resolveCarryTick(tick: TickTempoState): MatchNextTickResult | undefined {
  const {
    tempoDecision,
    previousTicks,
    actor,
    previousPositionState,
    latestTick,
    actionTick,
    defending,
    possession,
    attackingDecision,
    frameId,
    minute,
    second,
    nextTickValue,
    phase,
    homeLineup,
    awayLineup,
  } = tick;
  // plan.md 1.6: a presser tight on a passer sometimes gets to the ball (or
  // fouls) before the release. A beaten challenge lets the pass go normally.
  const releaseChallenge = (() => {
    if (tempoDecision.kind !== "pass") return null;
    if (hasPostChallengeControlProtection(previousTicks, actor.userPlayerId)) return null;
    // logic.md 30 BL2: whoever is tight on the passer may get a foot in, by a
    // chance from both players' attributes. A keeper on the ball keeps the old
    // rule (his designated presser only, flat chance).
    const tight =
      toMatchRole(actor.role) === "GK"
        ? (() => {
            const keeperPresser = tempoDecision.pressDefender;
            if (!keeperPresser) return null;
            const presserPosition = getPlayerPosition(previousPositionState, keeperPresser);
            return distance(presserPosition, latestTick.ball) >
              TAKE_ON_BALANCE.releaseChallengeDistanceUnits
              ? null
              : { defender: keeperPresser, chance: TAKE_ON_BALANCE.releaseChallengeChance };
          })()
        : findReleaseChallenger({
            actor,
            defending,
            ball: latestTick.ball,
            positionState: previousPositionState,
            tick: actionTick,
          });
    if (!tight) return null;
    const presser = tight.defender;
    const roll = createDeterministicSkillRandom(
      actionTick * 7 + 5,
      actor.userPlayerId * 31 + presser.userPlayerId,
    )();
    // logic.md 25.61 SB5: at the back he plays it before the man is on him.
    const sawPresser =
      createDeterministicSkillRandom(
        actionTick * 61 + 17,
        actor.userPlayerId * 11 + presser.userPlayerId,
      )() <
      getSeesChallengeChance({
        vision: actor.raw.stats.vision,
        composure: actor.raw.stats.balance,
        dribbling: actor.raw.stats.dribbling,
        third: getBuildUpThird(possession, latestTick.ball),
        // The man is right in front of him: nothing to overlook.
        closePressure: 0,
      });
    const releaseShare = getEarlyReleaseShare({
      third: getBuildUpThird(possession, latestTick.ball),
      bestOutlet: attackingDecision.bestOutlet,
      sawPresser,
    });
    if (roll >= tight.chance * releaseShare) return null;
    const decision = resolveDebugDefensiveAction({
      defender: presser,
      actor,
      ball: latestTick.ball,
      ballTarget: tempoDecision.ballTarget,
      previousPositionState,
      nextTick: actionTick,
      forceChallenge: true,
      // logic.md 25.22 TF2: tight on the passer, he may still just contain.
      optionalChallenge: true,
      defending,
      onRelease: true,
    });
    return decision && decision.outcome !== "beaten" ? { decision, defender: presser } : null;
  })();

  if (tempoDecision.kind !== "pass" || releaseChallenge) {
    const dribbleDuel = evaluateDribbleDuelContext({
      actor,
      defending,
      ball: latestTick.ball,
      target: tempoDecision.ballTarget,
      possession,
      previousPositionState,
      pressDefender: tempoDecision.pressDefender,
    });
    // plan.md 1.6: a take-on, or a carry straight into a facing defender at
    // close range, is a real duel. The facing defender must contest it; the
    // tackle model decides won / beaten / loose ball / foul.
    const duelDefender = dribbleDuel.defender;
    const duelDefenderPosition = duelDefender
      ? getPlayerPosition(previousPositionState, duelDefender)
      : null;
    const forceChallenge = Boolean(
      duelDefender &&
        duelDefenderPosition &&
        distance(duelDefenderPosition, latestTick.ball) <= TAKE_ON_BALANCE.duelDistanceUnits &&
        (attackingDecision.selected.kind === "dribble" ||
          // logic.md 25.64 QD2: turned away from him, he does not run into the duel.
          (attackingDecision.selected.kind === "carry_ball" &&
            !attackingDecision.selected.carry?.isTurn &&
            (duelDefenderPosition.y - latestTick.ball.y) * attackDirection(possession) >= -1)),
    );
    // A ready dribble skill fires in a take-on or in a forced duel (plan.md 1.2).
    const dribbleSkill =
      attackingDecision.selected.kind === "dribble" || forceChallenge
        ? resolveDribbleSkill(actor, {
            canUseSkill: dribbleDuel.canUseSkill,
          })
        : // logic.md 8.2 LD1: Lightning also bursts past a close defender on a carry.
          attackingDecision.selected.kind === "carry_ball" &&
            dribbleDuel.canUseSkill &&
            getChargedSkill(actor, "dribble") === EPlayerSkill.LIGHTNING_DRIBBLE
          ? EPlayerSkill.LIGHTNING_DRIBBLE
          : null;
    // logic.md 8.2 SK3: every take-on or forced duel builds the dribble skills up.
    if (!dribbleSkill && (attackingDecision.selected.kind === "dribble" || forceChallenge)) {
      for (const skill of DRIBBLE_SKILLS) {
        addSkillCharge(actor, skill, SKILL_CHARGE_RULES.takeOnCharge);
      }
    }
    const takeOn = resolveTakeOnOutcome({
      actor,
      defender: dribbleDuel.defender,
      skill: dribbleSkill,
      duel: dribbleDuel,
      random: createDeterministicSkillRandom(actionTick + 3, actor.userPlayerId),
    });
    // logic.md 8.3 DS8: an easy duel (defender far, wrong-footed or getting
    // up) lets almost anyone through; the skill's own roll decides the rest.
    const skillDuel =
      dribbleSkill && dribbleDuel.defender
        ? getSkillDribbleDuelContext({
            actor,
            defender: dribbleDuel.defender,
            ball: latestTick.ball,
            positionState: previousPositionState,
          })
        : null;
    // P(success) = p + (1 − p) · ease (applySkillDribbleEase).
    const skillTakeOnSuccess = Boolean(
      dribbleSkill &&
        (takeOn.success ||
          createDeterministicSkillRandom(actionTick + 29, actor.userPlayerId)() <
            (skillDuel?.ease ?? 0)),
    );
    const magicEvadeRoll =
      ((actionTick * 13 +
        actor.userPlayerId * 5 +
        (tempoDecision.pressDefender?.userPlayerId ?? 0)) %
        100) /
      100;
    // DS6: the beaten defender cannot tackle in this frame; a second presser
    // may still try, more often against a weaker dribbler.
    const skillPresser = forceChallenge ? duelDefender : tempoDecision.pressDefender;
    const magicEvadesPressure = Boolean(
      dribbleSkill &&
        skillTakeOnSuccess &&
        (skillPresser == null ||
          skillPresser.userPlayerId === dribbleDuel.defender?.userPlayerId ||
          magicEvadeRoll <
            getSkillDribbleEvadeChance({
              skill: dribbleSkill as EPlayerSkill.DRIBBLE_MAGIC | EPlayerSkill.LIGHTNING_DRIBBLE,
              carrier: actor.raw.stats,
              presser: skillPresser.raw.stats,
            })),
    );
    const hasProtectedControl = hasPostChallengeControlProtection(
      previousTicks,
      actor.userPlayerId,
    );
    // A presser already at the carrier (any angle) also has to make a
    // challenge; challenges from behind carry the higher foul risk.
    const presserPosition = tempoDecision.pressDefender
      ? getPlayerPosition(previousPositionState, tempoDecision.pressDefender)
      : null;
    // logic.md 8.5 TT1: a charged tank closes the last metres in one stride.
    const presserTankReady =
      tempoDecision.pressDefender != null &&
      getChargedSkill(tempoDecision.pressDefender, "tackle") === EPlayerSkill.TANK_TACKLE;
    const presserChallenge = Boolean(
      !forceChallenge &&
        presserPosition &&
        distance(presserPosition, latestTick.ball) <=
          TAKE_ON_BALANCE.presserDuelDistanceUnits +
            (presserTankReady ? TANK_TACKLE_REACH_UNITS : 0),
    );
    const closeChallenger = forceChallenge ? duelDefender : tempoDecision.pressDefender;
    const closeDecision = releaseChallenge
      ? releaseChallenge.decision
      : closeChallenger != null && !magicEvadesPressure && !hasProtectedControl
        ? resolveDebugDefensiveAction({
            defender: closeChallenger,
            actor,
            ball: latestTick.ball,
            ballTarget: tempoDecision.ballTarget,
            previousPositionState,
            nextTick: actionTick,
            forceChallenge: forceChallenge || presserChallenge,
            // TF2 / TF3: a take-on must be contested; a presser who is only
            // close may contain instead.
            optionalChallenge: !forceChallenge && presserChallenge,
            defending,
          })
        : null;
    // logic.md 30 BL1: nobody close went in: a defender near the carry path
    // may step into it. The tackle model settles the duel where they meet;
    // the carrier is not slowed (25.36, 25.41).
    let carryStop: { x: number; y: number } | null = null;
    const stepIn =
      !closeDecision &&
      attackingDecision.selected.kind === "carry_ball" &&
      !dribbleSkill &&
      !hasProtectedControl
        ? (() => {
            const candidates = findStepInCandidates({
              actor,
              defending,
              ball: latestTick.ball,
              ballTarget: tempoDecision.ballTarget,
              positionState: previousPositionState,
              tick: actionTick,
              // A man who was at the carrier and chose to contain stays out;
              // a presser still on his way is the likeliest to cut the path.
              excludeIds: forceChallenge || presserChallenge ? [closeChallenger?.userPlayerId] : [],
            });
            for (const candidate of candidates) {
              const roll = createDeterministicSkillRandom(
                actionTick * 11 + 7,
                actor.userPlayerId * 37 + candidate.defender.userPlayerId,
              )();
              if (roll >= candidate.chance) continue;
              // logic.md 25.61 SB1: outside the final third he sees the man
              // coming and stops the ball before they meet.
              const stop =
                getBuildUpThird(possession, latestTick.ball) === "final"
                  ? null
                  : getCarryStopPoint({
                      ball: latestTick.ball,
                      meetingPoint: candidate.meetingPoint,
                      defender: getPlayerPosition(previousPositionState, candidate.defender),
                    });
              if (
                stop &&
                createDeterministicSkillRandom(
                  actionTick * 59 + 13,
                  actor.userPlayerId * 7 + candidate.defender.userPlayerId,
                )() <
                  getSeesChallengeChance({
                    vision: actor.raw.stats.vision,
                    composure: actor.raw.stats.balance,
                    dribbling: actor.raw.stats.dribbling,
                    third: getBuildUpThird(possession, latestTick.ball),
                    closePressure: attackingDecision.situation.closePressure,
                  })
              ) {
                carryStop = stop;
                return null;
              }
              const decision = resolveDebugDefensiveAction({
                defender: candidate.defender,
                actor,
                ball: candidate.meetingPoint,
                ballTarget: tempoDecision.ballTarget,
                previousPositionState,
                nextTick: actionTick,
                forceChallenge: true,
                defending,
                stepIn: {
                  reachMeters: candidate.distanceToPathMeters,
                  lateness: 1 - candidate.arrival,
                },
              });
              if (decision) return { decision, candidate };
            }
            return null;
          })()
        : null;
    const challenger = releaseChallenge
      ? releaseChallenge.defender
      : stepIn
        ? stepIn.candidate.defender
        : closeChallenger;
    const challengeDecision = stepIn ? stepIn.decision : closeDecision;
    // BL1: the duel happens where the defender meets the carry, not where it began.
    const challengePoint = stepIn ? stepIn.candidate.meetingPoint : latestTick.ball;
    // logic.md 25.52: a foul is played on when his side goes on with the ball.
    const advantage =
      challengeDecision?.isFoul && challenger
        ? judgeAdvantage({
            running: latestTick.advantage,
            situation: challengeDecision.afterBeaten
              ? "after_beaten"
              : releaseChallenge
                ? "release"
                : "tackle",
            offender: challenger,
            fouled: actor,
            card: challengeDecision.card,
            spot: challengeDecision.target,
            players: [...homeLineup, ...awayLineup],
            positionState: previousPositionState,
            clarity: challengeDecision.chanceClarity,
            sliding: challengeDecision.style === "sliding",
            pulled: challengeDecision.tactical,
            nextTick: actionTick,
          })
        : null;
    if (advantage && challenger) challenger.card = challengeDecision?.previousCard ?? null;
    const goesOn = advantage?.holder.userPlayerId === actor.userPlayerId;
    if (advantage && goesOn && releaseChallenge) {
      // LT4: caught as the ball leaves his foot: the pass is played.
      tick.released.advantage = advantage.state;
      return undefined;
    }
    const tackleDecision =
      challengeDecision && advantage && goesOn
        ? {
            ...challengeDecision,
            outcome: "beaten" as const,
            isFoul: false,
            target: moveToward(
              challengeDecision.target,
              tempoDecision.ballTarget,
              ADVANTAGE_CARRY_UNITS,
            ),
          }
        : challengeDecision;

    if (tackleDecision && challenger) {
      const tackleDurationMs = Math.max(
        getMatchActionDurationMs({
          kind: "tackle",
          distance: tackleDecision.distanceToCarrierMeters,
          hasSkill: tackleDecision.skill != null,
        }),
        // logic.md 25.55 FT2: long enough for both to run to where they meet.
        stepIn
          ? getStepInDurationMs(
              stepIn.candidate.meetingSeconds,
              tackleDecision.outcome === "beaten",
            )
          : 0,
      );
      const tacklePlayerTargets = stepIn
        ? getStepInTargets({
            defender: challenger,
            actor,
            meetingPoint: challengePoint,
            pastPoint: tackleDecision.outcome === "beaten" ? tackleDecision.target : null,
            durationMs: tackleDurationMs,
            positionState: previousPositionState,
          })
        : getTacklePlayerTargets({
            defender: challenger,
            actor,
            ball: challengePoint,
            positionState: previousPositionState,
            resolution: tackleDecision,
            // logic.md 25.35 DR5: a take-on that beats him ends behind him.
            takeOnTarget:
              attackingDecision.selected.kind === "dribble" && !dribbleSkill
                ? attackingDecision.selected.target
                : undefined,
          });
      const playedOnFrom = tacklePlayerTargets.get(actor.userPlayerId)?.target;
      if (advantage && playedOnFrom) {
        // FT5: played on, the contact is seen too.
        tacklePlayerTargets.set(
          challenger.userPlayerId,
          getPlayOnOffenderTarget({
            offender: challenger,
            fouledTo: playedOnFrom,
            durationMs: tackleDurationMs,
            positionState: previousPositionState,
          }),
        );
      }
      if (advantage && !goesOn) {
        // LT1: he goes down, the ball runs on to a team-mate.
        const mate = advantage.holder;
        const target = moveToward(
          tackleDecision.target,
          getPlayerPosition(previousPositionState, mate),
          ADVANTAGE_RUN_ON_UNITS,
        );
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
          ballOwner: mate,
          ball: target,
          ballPath: pathBetween({ x: latestTick.ball.x, y: latestTick.ball.y }, target),
          highlight: createHighlight(
            EMatchEvent.TACKLE,
            `Tick ${nextTickValue}: ${challenger.shortName} pham loi voi ${actor.shortName}, loi the cho ${mate.shortName}`,
            possession,
            mate.userPlayerId,
            challenger.userPlayerId,
            null,
            { outcome: "B8" },
          ),
          activeSkill: null,
          focusId: mate.userPlayerId,
          pressId: null,
          durationMsOverride: tackleDurationMs,
          forceLooseBall: true,
          loose: { source: "touch", side: possession },
          setPieceTargetsOverride: tacklePlayerTargets,
          attackingDecision,
          positionState: previousPositionState,
        });
        beginAdvantage(snapshot, advantage.state);
        snapshot.highlight.tackleStyle = tackleDecision.style;
        return {
          snapshot,
          event: {
            event: EMatchEvent.TACKLE,
            minute,
            teamId: actor.teamId,
            actorPlayerId: mate.userPlayerId,
            secondaryPlayerId: challenger.userPlayerId,
            payload: {
              label: snapshot.highlight.label,
              advantage: true,
              foulByPlayerId: challenger.userPlayerId,
              fouledPlayerId: actor.userPlayerId,
              from: { x: latestTick.ball.x, y: latestTick.ball.y },
              to: target,
            },
          },
        };
      }

      if (tackleDecision.isFoul) {
        // logic.md 25.55: he runs in, they collide, then the referee whistles.
        const from = { x: latestTick.ball.x, y: latestTick.ball.y };
        const contact = getTackleFoulContact({
          offender: challenger,
          fouled: actor,
          judgedSpot: tackleDecision.target,
          meeting: stepIn
            ? {
                point: stepIn.candidate.meetingPoint,
                seconds: stepIn.candidate.meetingSeconds,
              }
            : null,
          positionState: previousPositionState,
        });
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
          ballOwner: actor,
          ball: contact.spot,
          ballPath: getFoulBallPath(from, contact),
          highlight: {
            ...createHighlight(
              EMatchEvent.FOUL,
              `Tick ${nextTickValue}: ${challenger.shortName} ${tackleDecision.label} voi ${actor.shortName}`,
              possession,
              actor.userPlayerId,
              challenger.userPlayerId,
              null,
            ),
            ...getFoulTimingFields(contact),
            tackleStyle: tackleDecision.style,
          },
          activeSkill: null,
          focusId: actor.userPlayerId,
          pressId: challenger.userPlayerId,
          durationMsOverride: contact.durationMs,
          forceLooseBall: true,
          setPieceTargetsOverride: getFoulTargets({
            contact,
            offender: challenger,
            fouled: actor,
            players: [...homeLineup, ...awayLineup],
            positionState: previousPositionState,
          }),
          attackingDecision,
          positionState: previousPositionState,
        });

        return {
          snapshot,
          event: {
            event: EMatchEvent.FOUL,
            minute,
            teamId: actor.teamId,
            actorPlayerId: actor.userPlayerId,
            secondaryPlayerId: challenger.userPlayerId,
            payload: {
              label: snapshot.highlight.label,
              foulByPlayerId: challenger.userPlayerId,
              fouledPlayerId: actor.userPlayerId,
              freeKickSide: possession,
              from,
              to: contact.spot,
              tackleStyle: tackleDecision.style,
              tackleOutcome: tackleDecision.outcome,
              card: tackleDecision.card,
              distanceToCarrierMeters: tackleDecision.distanceToCarrierMeters,
              ballDistanceAtChallenge: tackleDecision.ballDistanceAtChallenge,
              approachDot: tackleDecision.approachDot,
              closingSpeedMetersPerSecond: tackleDecision.closingSpeedMetersPerSecond,
              successChance: tackleDecision.successChance,
              foulChance: tackleDecision.foulChance,
              // logic.md 16.3 DG1: how clear a goal chance the foul stopped (0–1).
              deniedGoalChance: tackleDecision.chanceClarity,
              attackingDecision: serializeAttackingDecision(attackingDecision),
            },
          },
        };
      }

      if (tackleDecision.outcome === "beaten") {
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
          ballOwner: actor,
          ball: tackleDecision.target,
          ballPath: pathBetween(
            { x: latestTick.ball.x, y: latestTick.ball.y },
            tackleDecision.target,
          ),
          highlight: createHighlight(
            EMatchEvent.DRIBBLE,
            `Tick ${nextTickValue}: ${actor.shortName} vuot qua pha ${
              tackleDecision.style === "sliding" ? "xoac bong" : "tac bong"
            } cua ${challenger.shortName}`,
            possession,
            actor.userPlayerId,
            challenger.userPlayerId,
            null,
          ),
          activeSkill: null,
          focusId: actor.userPlayerId,
          pressId: null,
          beatsMan: true,
          durationMsOverride: tackleDurationMs,
          forceAttachBall: true,
          setPieceTargetsOverride: tacklePlayerTargets,
          attackingDecision,
          positionState: previousPositionState,
        });
        if (advantage) {
          beginAdvantage(snapshot, advantage.state);
          snapshot.highlight.tackleStyle = tackleDecision.style;
        }

        return {
          snapshot,
          event: {
            event: EMatchEvent.DRIBBLE,
            minute,
            teamId: actor.teamId,
            actorPlayerId: actor.userPlayerId,
            secondaryPlayerId: challenger.userPlayerId,
            payload: {
              label: snapshot.highlight.label,
              from: { x: latestTick.ball.x, y: latestTick.ball.y },
              to: tackleDecision.target,
              tackleStyle: tackleDecision.style,
              tackleOutcome: tackleDecision.outcome,
              defenderRecoveryUntilTick:
                challenger.tackleState?.recoveryUntilTick ?? null,
              distanceToCarrierMeters: tackleDecision.distanceToCarrierMeters,
              ballDistanceAtChallenge: tackleDecision.ballDistanceAtChallenge,
              approachDot: tackleDecision.approachDot,
              closingSpeedMetersPerSecond: tackleDecision.closingSpeedMetersPerSecond,
              successChance: tackleDecision.successChance,
              foulChance: tackleDecision.foulChance,
              attackingDecision: serializeAttackingDecision(attackingDecision),
            },
          },
        };
      }

      const newPossession: Side = possession === "home" ? "away" : "home";
      // logic.md 8.5 TT3: the carrier keeps the ball, the tank runs in and through him.
      const tankCharge =
        tackleDecision.skill === EPlayerSkill.TANK_TACKLE
          ? buildTankCharge({
              tank: challenger,
              victim: actor,
              contact: getTankContact({
                ball: latestTick.ball,
                ballTarget: challengePoint,
                victim: actor,
                positionState: previousPositionState,
              }),
              wins: tackleDecision.outcome === "won",
              knock: {
                x: tackleDecision.target.x - challengePoint.x,
                y: tackleDecision.target.y - challengePoint.y,
              },
              positionState: previousPositionState,
            })
          : null;
      const tackleTargets = tankCharge?.targets ?? tacklePlayerTargets;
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
        ballOwner: challenger,
        ball: tankCharge?.ball ?? tackleDecision.target,
        ballPath: tankCharge
          ? getTouchPath(
              { x: latestTick.ball.x, y: latestTick.ball.y },
              tankCharge,
              tankCharge.ball,
            )
          : pathBetween(
              { x: latestTick.ball.x, y: latestTick.ball.y },
              tackleDecision.target,
            ),
        ballTouch: tankCharge?.ballTouch ?? null,
        highlight: createHighlight(
          tackleDecision.event,
          `Tick ${nextTickValue}: ${challenger.shortName} ${tackleDecision.label}`,
          newPossession,
          challenger.userPlayerId,
          actor.userPlayerId,
          tackleDecision.skill ?? null,
        ),
        activeSkill: tackleDecision.skill ?? null,
        focusId: challenger.userPlayerId,
        pressId: actor.userPlayerId,
        durationMsOverride: tankCharge?.durationMs ?? tackleDurationMs,
        forceLooseBall: tackleDecision.outcome === "loose_ball",
        forceAttachBall: tackleDecision.outcome === "won",
        setPieceTargetsOverride: tackleTargets,
        committedIds: [...tackleTargets.keys()],
        attackingDecision,
        positionState: previousPositionState,
      });

      return {
        snapshot,
        event: {
          event: tackleDecision.event,
          minute,
          teamId: challenger.teamId,
          actorPlayerId: challenger.userPlayerId,
          secondaryPlayerId: actor.userPlayerId,
          payload: {
            label: snapshot.highlight.label,
            from: { x: latestTick.ball.x, y: latestTick.ball.y },
            to: tankCharge?.ball ?? tackleDecision.target,
            recoveredPossession: newPossession,
            skill: tackleDecision.skill ?? null,
            skillLabel: tackleDecision.skillLabel ?? null,
            isDeflection: tackleDecision.outcome === "loose_ball",
            tackleStyle: tackleDecision.style,
            tackleOutcome: tackleDecision.outcome,
            distanceToCarrierMeters: tackleDecision.distanceToCarrierMeters,
            ballDistanceAtChallenge: tackleDecision.ballDistanceAtChallenge,
            approachDot: tackleDecision.approachDot,
            closingSpeedMetersPerSecond: tackleDecision.closingSpeedMetersPerSecond,
            successChance: tackleDecision.successChance,
            foulChance: tackleDecision.foulChance,
            attackingDecision: serializeAttackingDecision(attackingDecision),
          },
        },
      };
    }

    // DS1: the "skill past the man" frame only for a take-on that worked; a
    // failed one the defender could not reach is an ordinary carry (charge kept).
    const skill = skillTakeOnSuccess ? dribbleSkill : null;
    const skillDribble = skill
      ? buildSkillDribbleFrame({
          skill: skill as EPlayerSkill.DRIBBLE_MAGIC | EPlayerSkill.LIGHTNING_DRIBBLE,
          actor,
          defender: dribbleDuel.defender,
          possession,
          ball: latestTick.ball,
          aim: tempoDecision.ballTarget,
          positionState: previousPositionState,
          ease: skillDuel?.ease ?? 0,
          actionTick,
        })
      : null;
    const dribbleTarget = skillDribble?.move.end ?? carryStop ?? tempoDecision.ballTarget;
    // logic.md 25.35 DR6: a take-on at a defender in range who cannot go in
    // this frame is settled by the dribble roll; won, he is gone past (DR5).
    const uncontestedTakeOnTargets =
      !dribbleSkill &&
      attackingDecision.selected.kind === "dribble" &&
      forceChallenge &&
      duelDefender &&
      takeOn.success
        ? getTacklePlayerTargets({
            defender: duelDefender,
            actor,
            ball: latestTick.ball,
            positionState: previousPositionState,
            resolution: { outcome: "beaten", style: "standing", target: dribbleTarget },
            takeOnTarget: attackingDecision.selected.target,
          })
        : null;
    const ballPath = skillDribble
      ? skillDribble.ballPath
      : buildDribbleBallPath({
          skill,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: dribbleTarget,
          random: createDeterministicSkillRandom(actionTick, actor.userPlayerId),
        });
    const carryDurationMs = getMatchActionDurationMs({
      kind: "carry",
      distance: distance({ x: latestTick.ball.x, y: latestTick.ball.y }, dribbleTarget),
      hasSkill: skill != null,
    });
    consumeSkillCharge(actor, skill);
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
      ballOwner: actor,
      ball: dribbleTarget,
      ballPath,
      highlight: createHighlight(
        skill ? EMatchEvent.SKILL_USED : EMatchEvent.DRIBBLE,
        `Tick ${nextTickValue}: ${actor.shortName} ${
          skill
            ? `dung ${getSkillLabel(skill)} ${
                dribbleDuel.isOneOnMany ? "vuot vong vay" : "qua nguoi"
              }`
            : tempoDecision.label
        }`,
        possession,
        actor.userPlayerId,
        dribbleDuel.defender?.userPlayerId ?? null,
        skill,
      ),
      activeSkill: skill,
      focusId: actor.userPlayerId,
      beatsMan: Boolean((skill && dribbleDuel.defender) || uncontestedTakeOnTargets),
      pressId:
        dribbleDuel.defender?.userPlayerId ?? tempoDecision.pressDefender?.userPlayerId ?? null,
      setPieceTargetsOverride: mergeAttackingTargets(
        attackingDecision.intentions,
        skillDribble?.targets ??
          uncontestedTakeOnTargets ??
          getCarrierActionTargets(attackingDecision, actor),
      ),
      attackingDecision,
      durationMsOverride: carryDurationMs,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: skill ? EMatchEvent.SKILL_USED : EMatchEvent.DRIBBLE,
        minute,
        teamId: actor.teamId,
        actorPlayerId: actor.userPlayerId,
        secondaryPlayerId: dribbleDuel.defender?.userPlayerId ?? null,
        payload: {
          label: snapshot.highlight.label,
          action: dribbleDuel.canUseSkill ? "take_on" : tempoDecision.kind,
          success: true,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: dribbleTarget,
          skill,
          skillLabel: skill ? getSkillLabel(skill) : null,
          dribbleChance: takeOn.chance,
          skillEase: skillDuel?.ease ?? null,
          skillCleanness: skillDribble?.cleanness ?? null,
          duelType: dribbleDuel.isOneOnMany ? "1-n" : dribbleDuel.canUseSkill ? "1-1" : "carry",
          attackingDecision: serializeAttackingDecision(attackingDecision),
        },
      },
    };
  }
  return undefined;
}
