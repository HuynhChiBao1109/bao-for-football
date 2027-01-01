/**
 * State shared by the generateNextMatchTick steps (plan.md Phase 4.2): each read* stage
 * adds the locals the following steps use, in the original order.
 */
import { EPlayerSkill } from "src/modules/player/enum/player-skill.enum";
import { EMatchEvent } from "./enums";
import { getNextFrameId, type MatchHistoryFrame } from "./match-history.util";
import { advanceTackleState } from "./match-tackle.util";
import type { MatchAdvantage, MatchRenderPlayer, MatchSnapshot, MatchSubstitutions } from "./match-types";
import type { AssuredWin } from "./match-assured-win.util";
import type { MatchCoachOrders } from "./match-coach-orders.util";
import { DEBUG_TICK_STEP } from "./match-constants";
import { findNearestPlayer, distanceToAttackingGoal, normalizeRole } from "./match-geometry.util";
import { addTickSkillCharge } from "./match-player.util";
import { applySendOffs, toInternalLineupPlayer, selectKickoffPair } from "./match-lineup.util";
import {
  getNextMatchClockSecond,
  getDisplayMatchMinute,
  resolveMatchLifecycleAction,
} from "./match-clock.util";
import { EAGLE_EYE_BALANCE } from "./match-pass.util";
import {
  resolveClearanceAction,
  resolveAttackingUtilityDecision,
  resolveDefensiveUtilityPlan,
  toPossessionTempoDecision,
  getActiveMatchCombination,
  getMovementPlayOf,
  countConsecutivePossessionTicks,
} from "./match-decision.util";
import { createInitialPositionState, extractPositionState } from "./match-snapshot.util";

/** generateNextMatchTick's input. */
export type MatchTickInput = {
  /**
   * Frames generated so far, in any order. The latest one must be a full
   * snapshot; older ones may be light history frames (see match-history.util).
   */
  previousTicks: ReadonlyArray<MatchSnapshot | MatchHistoryFrame>;
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
  homeTeamId: number | null;
  simulationSeed?: number;
  /**
   * logic.md 7.9 TH1: the substitution state the frame starts from. Missing:
   * the one in the latest snapshot. A match without one has no bench (TN1).
   */
  substitutions?: MatchSubstitutions | null;
  /**
   * logic.md 7.10: shouts and formation changes in force. Missing: those of
   * the latest snapshot. A match without any plays as before.
   */
  coachOrders?: MatchCoachOrders | null;
  /** logic.md 1.8 S15: the side that is certain to win, and by how much; missing in every other match. */
  assuredWin?: AssuredWin | null;
  /** logic.md 25.57 TC7: the man on the ball has won it in the air and heads it at goal. */
  headsAtGoal?: boolean;
};

/** History, latest snapshot, lineups (send-offs applied), position state; null: no lineup. */
export function readTickInput(input: MatchTickInput) {
  const previousTicks = [...input.previousTicks].sort(
    (left, right) => left.frameId - right.frameId,
  );
  const latestTick = previousTicks.at(-1) as MatchSnapshot | undefined;
  if (latestTick && !Array.isArray(latestTick.homePlayers)) {
    throw new Error("generateNextMatchTick: the latest previous tick must be a full snapshot");
  }
  // Frame ids are consecutive from 0, so this equals the number of frames so
  // far without requiring the whole history.
  const frameId = getNextFrameId(latestTick ?? null);
  // plan.md 1.1: a player shown a red card in the previous frame leaves the
  // pitch here, so no AI, pressing or contest sees him again.
  const homeLineup = applySendOffs(input.homeLineup.map(toInternalLineupPlayer));
  const awayLineup = applySendOffs(input.awayLineup.map(toInternalLineupPlayer));
  addTickSkillCharge([...homeLineup, ...awayLineup], latestTick ?? null);

  if (!homeLineup.length || !awayLineup.length) {
    return null;
  }

  const { kickoff: fallbackHomeKickoff } = selectKickoffPair(homeLineup, "home");
  const previousPositionState = latestTick
    ? extractPositionState(latestTick)
    : createInitialPositionState(homeLineup, awayLineup);
  return {
    input,
    previousTicks,
    latestTick,
    frameId,
    homeLineup,
    awayLineup,
    fallbackHomeKickoff,
    previousPositionState,
  } as const;
}

/** Tick counter, action seed, tackle states, clock and the half / full-time action. */
export function readTickClock(tick: TickInputState) {
  const { latestTick, input, homeLineup, awayLineup } = tick;
  const nextTickValue = latestTick.tick + DEBUG_TICK_STEP;
  const actionTick = nextTickValue + Math.abs(Math.floor(input.simulationSeed ?? 0) % 997);
  const currentCarrierId = Number(latestTick.ball.ownerPlayerId) || null;
  [...homeLineup, ...awayLineup].forEach((player) => {
    player.tackleState = advanceTackleState(player.tackleState, actionTick, currentCarrierId);
  });
  const second = getNextMatchClockSecond(latestTick);
  const minute = getDisplayMatchMinute(second, latestTick.phase);
  const lifecycleAction =
    latestTick.highlight?.event === EMatchEvent.GOAL ||
    latestTick.highlight?.event === EMatchEvent.GOAL_RESET
      ? null
      : resolveMatchLifecycleAction(latestTick, nextTickValue, second);
  return { nextTickValue, actionTick, currentCarrierId, second, minute, lifecycleAction } as const;
}

/** The carrier, both teams' plans and his attacking decision (or clearance). */
export function readTickPossession(tick: TickClockState) {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    nextTickValue,
    previousTicks,
    actionTick,
    minute,
  } = tick;
  const latestOwnerId = Number(
    latestTick.ball.ownerPlayerId ?? latestTick.highlight?.secondaryPlayerId,
  );
  const latestOwner = [...homeLineup, ...awayLineup].find(
    (player) => player.userPlayerId === latestOwnerId,
  );
  const possession = latestOwner?.side ?? latestTick.possession ?? "home";
  const attacking = possession === "home" ? homeLineup : awayLineup;
  const defending = possession === "home" ? awayLineup : homeLineup;
  const actor =
    (latestOwner?.side === possession ? latestOwner : null) ??
    findNearestPlayer(
      attacking,
      latestTick.ball,
      (player) => player.role !== "GK",
      previousPositionState,
    ) ??
    attacking[0];
  const phase = latestTick.phase === "second_half" ? "second_half" : "first_half";
  const activeCombination = getActiveMatchCombination(latestTick, actor, nextTickValue);
  const preActionDefensivePlan = resolveDefensiveUtilityPlan({
    attacking,
    defending,
    carrier: actor,
    ball: latestTick.ball,
    ballVelocity: { x: 0, y: 0 },
    ballOwnerId: actor.userPlayerId,
    intendedReceiverId: null,
    isLoose: false,
    possession,
    previousPossession: previousPositionState.possession ?? possession,
    possessionTicks: countConsecutivePossessionTicks(previousTicks, possession),
    tick: actionTick,
    latestEvent: latestTick.highlight?.event ?? null,
    matchMinute: minute,
    homeScore: Number(latestTick.homeScore ?? 0),
    awayScore: Number(latestTick.awayScore ?? 0),
    positionState: previousPositionState,
  });
  const previousAttackingDecision = latestTick.tactical?.attackingDecision;
  const isBallInHands =
    normalizeRole(actor.role) === "GK" && latestTick.highlight?.event === EMatchEvent.DRIBBLE
      ? [...homeLineup, ...awayLineup].some(
          (player) =>
            player.userPlayerId === actor.userPlayerId &&
            previousPositionState.players.get(player.userPlayerId)?.aiState === "KEEPER_HOLD",
        )
      : false;
  // Frames replayed by the first-time branch above keep the event of the ball
  // that reached him; a controlled reception is a DRIBBLE / INTERCEPTION frame.
  const isFirstTouch =
    (latestTick.highlight?.outcome === "B7" || latestTick.highlight?.outcome === "B8") &&
    latestTick.highlight.event !== EMatchEvent.DRIBBLE &&
    latestTick.highlight.event !== EMatchEvent.INTERCEPTION;
  const attackingDecision = resolveAttackingUtilityDecision({
    actor,
    attacking,
    defending,
    previousPositionState,
    ball: latestTick.ball,
    possession,
    possessionTicks: countConsecutivePossessionTicks(previousTicks, possession),
    nextTick: actionTick,
    latestEvent: latestTick.highlight?.event ?? null,
    matchMinute: minute,
    homeScore: Number(latestTick.homeScore ?? 0),
    awayScore: Number(latestTick.awayScore ?? 0),
    lastPassStyle: latestTick.highlight?.passStyle,
    headsAtGoal: tick.input.headsAtGoal,
    activeCombination,
    actionMemory:
      previousAttackingDecision?.actorPlayerId === actor.userPlayerId
        ? previousAttackingDecision.actionMemory
        : null,
    previousPasserId: latestTick.ball.lastPasserId ?? null,
    previousConnectorId:
      previousPositionState.attackingIntents?.find(
        (intent) =>
          intent.midfieldDuty === "connector" &&
          attacking.some((player) => player.userPlayerId === intent.playerId),
      )?.playerId ?? null,
    previousPasserMove:
      previousPositionState.attackingIntents?.find(
        (intent) =>
          Boolean(intent.passAndMove) &&
          intent.playerId === latestTick.ball.lastPasserId &&
          intent.expiresAtTick >= actionTick &&
          attacking.some((player) => player.userPlayerId === intent.playerId),
      ) ?? null,
    activePlay:
      previousPositionState.possession === possession
        ? getMovementPlayOf(previousPositionState, attacking)
        : null,
    activeIdea:
      previousPositionState.possession === possession
        ? (previousPositionState.attackingIntents?.find((intent) => intent.teamIdea)?.teamIdea ??
          null)
        : null,
    teamMemory: previousPositionState.teamMemory ?? null,
    wideRunnerId:
      previousPositionState.possession === possession
        ? (previousPositionState.attackingIntents?.find(
            (intent) => intent.wideRun === "overlap" || intent.wideRun === "underlap",
          )?.playerId ?? null)
        : null,
    activeRotation:
      previousPositionState.possession === possession
        ? (previousPositionState.attackingIntents?.find((intent) => intent.rotation)?.rotation ??
          null)
        : null,
    previousPass: latestTick.ball.lastPass ?? null,
    isBallInHands,
    isFirstTouch,
    isSkillAssist:
      isFirstTouch &&
      latestTick.highlight?.skill === EPlayerSkill.EAGLE_EYE &&
      distanceToAttackingGoal(possession, latestTick.ball) <= EAGLE_EYE_BALANCE.maxGoalMeters,
  });
  const clearance = resolveClearanceAction({
    actor,
    decision: attackingDecision,
    isBallInHands,
    isFirstTouchAfterScramble: isFirstTouch && latestTick.highlight?.event !== EMatchEvent.PASS,
    ball: latestTick.ball,
    minute,
    lead:
      (Number(latestTick.homeScore ?? 0) - Number(latestTick.awayScore ?? 0)) *
      (possession === "home" ? 1 : -1),
    nextTick: actionTick,
  });
  return {
    latestOwnerId,
    latestOwner,
    possession,
    attacking,
    defending,
    actor,
    phase,
    activeCombination,
    preActionDefensivePlan,
    previousAttackingDecision,
    isBallInHands,
    isFirstTouch,
    attackingDecision,
    clearance,
  } as const;
}

/** Possession tempo: pass, carry or hold. */
export function readTickTempo(tick: TickPlayState) {
  const {
    attackingDecision,
    actor,
    defending,
    previousPositionState,
    latestTick,
    preActionDefensivePlan,
  } = tick;
  const tempoDecision = toPossessionTempoDecision({
    decision: attackingDecision,
    actor,
    defending,
    previousPositionState,
    ball: latestTick.ball,
    preferredPressDefenderId: preActionDefensivePlan.primaryPresserId,
  });
  return {
    tempoDecision,
    /** logic.md 25.52 LT4: he is fouled as he plays the pass, and it is played on. */
    released: { advantage: null } as { advantage: MatchAdvantage | null },
  };
}

export type TickInputState = NonNullable<ReturnType<typeof readTickInput>>;
export type TickClockState = TickInputState & ReturnType<typeof readTickClock>;
export type TickPlayState = TickClockState & ReturnType<typeof readTickPossession>;
export type TickTempoState = TickPlayState & ReturnType<typeof readTickTempo>;
