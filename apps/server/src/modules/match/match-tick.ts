/**
 * generateNextMatchTick: advances the match by one tick (plan.md Phase 4.2).
 * The function only orchestrates ordered steps; each step returns a frame or undefined (go on).
 */
import { getKeeperRunMps } from "./match-keeper-claim.util";
import {
  getLoftedReceiveMeeting,
  getRollingReceiveMeeting,
  getSprintMetersPerSecond,
  metersBetween as ballFlightMeters,
  stepAlong,
} from "./match-ball-flight.util";
import { EMatchEvent } from "./enums";
import { isLoftedPassStyle } from "./match-pass-interception.util";
import { buildReboundPath } from "./match-rebound.util";
import type { PassCredit, SetPiecePlayerTarget, MatchNextTickResult } from "./match-types";
import { FRAMES_PER_ACTION } from "./match-constants";
import { getPlayerPosition, normalizeRole, clamp } from "./match-geometry.util";
import { createHighlight } from "./match-stats.util";
import {
  LOOSE_BALL_BALANCE,
  getRollingBallSpeed,
  getLooseBallHeading,
  pathBetween,
} from "./match-ball.util";
import { getTouchPath } from "./match-clearance-flight.util";
import { buildTankCharge, getTankContact } from "./match-tank-charge.util";
import { resolveLooseBallContest } from "./match-loose-ball.util";
import { buildSnapshot } from "./match-snapshot.util";
import {
  type TickClockState,
  readTickInput,
  readTickClock,
  readTickPossession,
  readTickTempo,
  type MatchTickInput,
} from "./match-tick-context";
import {
  resolveFirstKickoffTick,
  resolveLifecycleTick,
  resolveGoalCelebrationTick,
  resolveGoalResetTick,
  resolveOffsideRestartTick,
  resolveFreeKickTick,
  resolvePenaltyTick,
  resolveFoulTick,
  resolveOutOfPlayRestartTick,
  resolveCornerDeliveryTick,
  resolveKeeperCollectedTick,
  resolveOutOfPlayTick,
} from "./match-tick-restart";
import { resolveClearanceTick, resolveShotTick, resolveCarryTick } from "./match-tick-action";
import { resolvePassTick } from "./match-tick-pass";
import { buildOffsideTouchFrame } from "./match-tick-offside";
import { resolveAdvantageCallTick } from "./match-tick-advantage";
import { settleAerialMeet } from "./match-aerial-meet.util";
import { advanceAdvantage, beginAdvantage, judgeAdvantage } from "./match-advantage.util";
import {
  getFoulBallPath,
  getFoulTargets,
  getFoulTimingFields,
  getLooseFoulContact,
  getPlayOnOffenderTarget,
} from "./match-foul-contact.util";
import { advanceAddedTime } from "./match-added-time.util";
import { advanceTeamMemory } from "./match-team-memory.util";
import { getAssuredForm, playAssuredFrame, restoreStats, withForm } from "./match-assured-win.util";
import type { MatchSnapshot } from "./match-types";
import {
  beginCoachOrders,
  finishCoachOrders,
  readCoachOrders,
  withCoachShouts,
} from "./match-coach-orders.util";
import {
  finishSubstitutionFrame,
  prepareSubstitutionTick,
  readSubstitutionState,
} from "./match-substitution-tick";

/**
 * logic.md 7.9: a match with a bench runs its substitution steps around the
 * frame (TN12). A match without one goes straight to the frame, as before (TN1).
 */
export function generateNextMatchTick(input: MatchTickInput): MatchNextTickResult | null {
  // logic.md 7.10: a formation on the move, and the shouts; null in a match without any.
  const coachOrders = readCoachOrders(input, getLatestSnapshot(input));
  const coached = coachOrders ? beginCoachOrders(input, coachOrders, getLatestSnapshot(input)) : null;
  const ordered = coached?.input ?? input;
  const substitutionState = readSubstitutionState(ordered);
  const prepared = substitutionState ? prepareSubstitutionTick(ordered, substitutionState) : null;
  const ready = prepared?.input ?? ordered;
  const result = playFrame(coached ? withCoachShouts(ready, coached.orders) : ready);
  if (result && coached) {
    finishCoachOrders(result.snapshot, ready, coached.orders, prepared?.substitutions ?? null);
  }
  if (result && prepared) finishSubstitutionFrame(result.snapshot, prepared.substitutions);
  // logic.md 25.43: what the frame cost the half, and the board when the half is up.
  if (result) {
    // logic.md 25.57: who goes up for the ball this frame sends in the air.
    settleAerialMeet(getLatestSnapshot(input), result.snapshot);
    // logic.md 25.52: first, because it may show a card.
    advanceAdvantage(getLatestSnapshot(input), result.snapshot);
    result.snapshot.addedTime = advanceAddedTime(
      getLatestSnapshot(input),
      result.snapshot,
      input.simulationSeed ?? 0,
    );
    // logic.md 25.50 TA1.
    result.snapshot.teamMemory = advanceTeamMemory(getLatestSnapshot(input), result.snapshot);
  }
  return result;
}

/** The latest frame so far, always a full snapshot (readTickInput). */
function getLatestSnapshot(input: MatchTickInput): MatchSnapshot | null {
  return input.previousTicks.reduce<MatchTickInput["previousTicks"][number] | null>(
    (last, frame) => (!last || frame.frameId > last.frameId ? frame : last),
    null,
  ) as MatchSnapshot | null;
}

/** logic.md 1.8 S15: only a match with an assured side may play a frame more than once. */
function playFrame(input: MatchTickInput): MatchNextTickResult | null {
  if (!input.assuredWin) return generateMatchFrame(input);
  const latest = getLatestSnapshot(input);
  const side = typeof input.assuredWin === "string" ? input.assuredWin : input.assuredWin.side;
  const form = getAssuredForm(latest, input.assuredWin);
  const inForm: MatchTickInput = form
    ? {
        ...input,
        homeLineup: withForm(input.homeLineup, side === "home", form),
        awayLineup: withForm(input.awayLineup, side === "away", form),
      }
    : input;
  const rolled = (offset: number): MatchTickInput =>
    offset ? { ...inForm, simulationSeed: (input.simulationSeed ?? 0) + offset } : inForm;
  const result = playAssuredFrame(
    latest,
    input.assuredWin,
    (offset) => generateMatchFrame(rolled(offset)),
    (offset) => playOn(rolled(offset)),
  );
  if (result && form) restoreStats(result.snapshot, [...input.homeLineup, ...input.awayLineup]);
  return result;
}

/** The frames that would follow with this seed and nobody's orders, until full time. */
function* playOn(start: MatchTickInput): Generator<MatchSnapshot> {
  let input = start;
  let latest = getLatestSnapshot(start);
  while (latest?.highlight?.event !== EMatchEvent.MATCH_END) {
    const next = generateMatchFrame(input);
    if (!next) return;
    const { snapshot } = next;
    advanceAdvantage(latest, snapshot);
    snapshot.addedTime = advanceAddedTime(latest, snapshot, input.simulationSeed ?? 0);
    snapshot.teamMemory = advanceTeamMemory(latest, snapshot);
    yield snapshot;
    input = {
      ...input,
      previousTicks: [...input.previousTicks, snapshot],
      homeLineup: snapshot.homePlayers,
      awayLineup: snapshot.awayPlayers,
    };
    latest = snapshot;
  }
}

function generateMatchFrame(input: MatchTickInput): MatchNextTickResult | null {
  const tick = readTickInput(input);
  if (!tick) {
    return null;
  }
  const kickoff = resolveFirstKickoffTick(tick);
  if (kickoff !== undefined) {
    return kickoff;
  }
  const clock = { ...tick, ...readTickClock(tick) };
  const clockSteps = [
    resolveAdvantageCallTick,
    resolveLifecycleTick,
    resolveGoalCelebrationTick,
    resolveGoalResetTick,
    resolveOffsideRestartTick,
    resolveFreeKickTick,
    resolvePenaltyTick,
    resolveFoulTick,
    resolveOutOfPlayRestartTick,
    resolveCornerDeliveryTick,
    resolveKeeperCollectedTick,
    resolveOutOfPlayTick,
    resolveLooseBallTick,
  ];
  for (const step of clockSteps) {
    const result = step(clock);
    if (result !== undefined) {
      return result;
    }
  }
  const play = { ...clock, ...readTickPossession(clock) };
  const clearance = resolveClearanceTick(play);
  if (clearance !== undefined) {
    return clearance;
  }
  const tempo = { ...play, ...readTickTempo(play) };
  const shot = resolveShotTick(tempo);
  if (shot !== undefined) {
    return shot;
  }
  const carry = resolveCarryTick(tempo);
  if (carry !== undefined) {
    return carry;
  }
  const pass = resolvePassTick(tempo);
  // logic.md 25.55 FT5: caught as the ball leaves his foot, early in the frame of the pass.
  if (pass && tempo.released.advantage) beginAdvantage(pass.snapshot, tempo.released.advantage, 0.35);
  return pass;
}

/** Loose ball: first-time finish, foul in the duel, or the winner takes the ball. */
function resolveLooseBallTick(tick: TickClockState): MatchNextTickResult | null | undefined {
  const {
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    actionTick,
    input,
    previousTicks,
    frameId,
    minute,
    second,
    nextTickValue,
  } = tick;
  const contest = resolveLooseBallContest({
    latestTick,
    homeLineup,
    awayLineup,
    previousPositionState,
    nextTick: actionTick,
  });
  // logic.md 25.52: a foul in the duel is played on when his side goes on with the ball.
  const foul = contest?.foul;
  const advantage =
    contest && foul
      ? judgeAdvantage({
          running: latestTick.advantage,
          situation: foul.situation,
          offender: foul.offender,
          fouled: foul.fouled,
          card: foul.card ?? null,
          spot: { x: clamp(contest.ball.x, 3, 97), y: clamp(contest.ball.y, 3, 97) },
          players: [...homeLineup, ...awayLineup],
          positionState: previousPositionState,
          clarity: foul.clarity,
          nextTick: actionTick,
        })
      : null;
  if (advantage && foul) foul.offender.card = foul.previousCard;
  const advantageOffender = advantage && foul ? foul.offender : null;
  const looseBallContest =
    contest && foul && advantage
      ? {
          ...contest,
          foul: undefined,
          winner: advantage.holder,
          rival: foul.offender,
          outcome: "B7" as const,
          label: `${foul.offender.shortName} pham loi voi ${foul.fouled.shortName}, loi the cho ${advantage.holder.shortName}`,
        }
      : contest;
  if (looseBallContest?.offside) {
    // logic.md 25.39 OF3: the offside player touches the ball; the whistle goes.
    return buildOffsideTouchFrame(tick, {
      ...looseBallContest.offside,
      ball: looseBallContest.ball,
      loose: looseBallContest.loose,
    });
  }
  if (looseBallContest?.winner && looseBallContest.playsFirstTime) {
    // S4 / C2: a rebound in front of goal is hit or cleared without a first
    // touch. The decision code below runs as if he already had the ball.
    const firstTime = generateMatchFrame({
      ...input,
      headsAtGoal: looseBallContest.headsAtGoal ?? false,
      previousTicks: [
        ...previousTicks.slice(0, -1),
        {
          ...latestTick,
          possession: looseBallContest.winner.side,
          ball: {
            ...latestTick.ball,
            ...looseBallContest.ball,
            ownerPlayerId: looseBallContest.winner.userPlayerId,
            lastTouchSide: looseBallContest.winner.side,
            loose: null,
          },
          highlight: { ...latestTick.highlight, outcome: looseBallContest.outcome },
        },
      ],
    });
    // logic.md 25.21 AD4: say that the header came out of an aerial duel.
    const aerialNote = looseBallContest.label;
    if (firstTime && aerialNote) {
      const label = firstTime.snapshot.highlight.label.replace(
        /^(Tick \d+: )/,
        `$1${aerialNote}, `,
      );
      firstTime.snapshot.highlight.label = label;
      if (firstTime.event.payload && typeof firstTime.event.payload === "object") {
        (firstTime.event.payload as { label?: string }).label = label;
      }
    }
    return firstTime;
  }
  if (looseBallContest?.foul) {
    // AD6: a push or a hold in the duel: free kick (or penalty) for the other side.
    const { offender, fouled } = looseBallContest.foul;
    const spot = { x: clamp(looseBallContest.ball.x, 3, 97), y: clamp(looseBallContest.ball.y, 3, 97) };
    // logic.md 25.55 FT6: both get to the ball, they collide, then the whistle.
    const contact = getLooseFoulContact({
      offender,
      fouled,
      spot,
      positionState: previousPositionState,
    });
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: fouled.side,
      homeLineup,
      awayLineup,
      ballOwner: fouled,
      ball: spot,
      ballPath: getFoulBallPath({ x: latestTick.ball.x, y: latestTick.ball.y }, contact),
      highlight: {
        ...createHighlight(
          EMatchEvent.FOUL,
          `Tick ${nextTickValue}: ${looseBallContest.label ?? `${offender.shortName} pham loi voi ${fouled.shortName}`}`,
          fouled.side,
          fouled.userPlayerId,
          offender.userPlayerId,
          null,
        ),
        ...getFoulTimingFields(contact),
      },
      durationMsOverride: contact.durationMs,
      setPieceTargetsOverride: getFoulTargets({
        contact,
        offender,
        fouled,
        players: [...homeLineup, ...awayLineup],
        positionState: previousPositionState,
      }),
      activeSkill: null,
      focusId: fouled.userPlayerId,
      pressId: offender.userPlayerId,
      forceLooseBall: true,
      positionState: previousPositionState,
    });
    return {
      snapshot,
      event: {
        event: EMatchEvent.FOUL,
        minute,
        teamId: fouled.teamId,
        actorPlayerId: fouled.userPlayerId,
        secondaryPlayerId: offender.userPlayerId,
        payload: {
          label: snapshot.highlight.label,
          foulByPlayerId: offender.userPlayerId,
          fouledPlayerId: fouled.userPlayerId,
          freeKickSide: fouled.side,
          // logic.md 30 BL5: a 50/50 on the ground ends here too (outcome B8).
          aerialDuel: looseBallContest.outcome !== "B8",
          card: looseBallContest.foul.card ?? null,
          from: { x: latestTick.ball.x, y: latestTick.ball.y },
          to: spot,
        },
      },
    };
  }
  if (looseBallContest) {
    const { winner, rival, loose } = looseBallContest;
    const from = { x: latestTick.ball.x, y: latestTick.ball.y };
    // logic.md 8.5 TT3: the receiver has the ball, the tank runs in and through him.
    const tankMan = looseBallContest.tankVictim ? (winner ?? rival) : null;
    const tankCharge =
      tankMan && looseBallContest.tankVictim
        ? buildTankCharge({
            tank: tankMan,
            victim: looseBallContest.tankVictim,
            contact: getTankContact({
              ball: from,
              rolling: {
                heading: getLooseBallHeading(latestTick),
                speed: getRollingBallSpeed(latestTick),
              },
              victim: looseBallContest.tankVictim,
              positionState: previousPositionState,
            }),
            wins: winner != null,
            knock: looseBallContest.tankKnock,
            positionState: previousPositionState,
          })
        : null;
    if (winner) {
      const isKeeper = normalizeRole(winner.role) === "GK";
      const isRecoveryByOpponent = winner.side !== (latestTick.possession ?? winner.side);
      const isIntendedReceiver =
        winner.userPlayerId === Number(latestTick.highlight?.secondaryPlayerId);
      const controlledEvent = isRecoveryByOpponent ? EMatchEvent.INTERCEPTION : EMatchEvent.DRIBBLE;
      const label = looseBallContest.label
        ? looseBallContest.label
        : isKeeper
        ? `${winner.shortName} lao ra om bong`
        : loose.source !== "pass"
          ? `${winner.shortName} gianh duoc bong bat ra`
          : winner.side !== loose.side
            ? `${winner.shortName} lao vao cuop bong`
            : isIntendedReceiver
              ? `${winner.shortName} nhan bong`
              : `${winner.shortName} toi bong truoc dong doi`;
      // A pass counts as completed when it is played; here only the cases that
      // turn out differently are corrected.
      const passCredit: PassCredit =
        loose.source === "pass" && loose.passPending && winner.side === loose.side
          ? { side: loose.side, attempted: 0, completed: 1 }
          : loose.source === "pass" && !loose.passPending && winner.side !== loose.side
            ? { side: loose.side, attempted: 0, completed: -1 }
            : { side: winner.side, attempted: 0, completed: 0 };
      // logic.md 25.23 BF5: he runs onto a lofted pass where it has run on to;
      // the ball is never pulled back to his feet.
      const landedPassStyle = latestTick.highlight?.passStyle;
      const isLoftedLanding =
        latestTick.highlight?.event === EMatchEvent.PASS &&
        landedPassStyle != null &&
        isLoftedPassStyle(landedPassStyle);
      const receiverPosition = getPlayerPosition(previousPositionState, winner);
      // logic.md 25.65 TM2.
      const receiverSpeed = isKeeper
        ? getKeeperRunMps(winner.raw.stats.speed)
        : getSprintMetersPerSecond(winner.raw.stats.speed);
      const ballHeading = getLooseBallHeading(latestTick);
      const loftedMeeting =
        ballHeading && (latestTick.ball.loose?.rollSpeed != null || isLoftedLanding) && !isKeeper
          ? getLoftedReceiveMeeting({
              passOrigin: { x: from.x - ballHeading.x, y: from.y - ballHeading.y },
              landing: from,
              receiver: receiverPosition,
              receiverSpeed,
              bounceSpeed: latestTick.ball.loose?.rollSpeed ?? 0,
            })
          : null;
      // logic.md 25.37 LB1–LB2: any other ball, rolling or still, he goes to; it
      // keeps its own direction and never comes back to him.
      const rollingMeeting = loftedMeeting
        ? null
        : getRollingReceiveMeeting({
            ball: from,
            heading: ballHeading,
            ballSpeed: getRollingBallSpeed(latestTick),
            receiver: receiverPosition,
            receiverSpeed,
          });
      // He takes it before it crosses a line (the contest gave it to him in play).
      const meetingPoint = loftedMeeting?.ball ?? rollingMeeting?.ball ?? null;
      const meetingBall = meetingPoint
        ? { x: clamp(meetingPoint.x, 4.6, 95.4), y: clamp(meetingPoint.y, 4.6, 95.4) }
        : null;
      // LB3: the first touch (25.25) starts where he meets the ball, and keeps
      // it in play (the lines are at 4.2 / 95.8).
      const touchOffset = looseBallContest.touchOffset;
      const receivedBall = meetingBall
        ? touchOffset
          ? {
              x: clamp(meetingBall.x + touchOffset.x, 4.6, 95.4),
              y: clamp(meetingBall.y + touchOffset.y, 4.6, 95.4),
            }
          : meetingBall
        : looseBallContest.ball;
      const touchMeters = meetingBall ? ballFlightMeters(meetingBall, receivedBall) : 0;
      const receiveMeeting = meetingBall
        ? {
            // He follows his touch, a step behind the ball; with no touch he stands at it.
            receiverAt:
              touchMeters > 0.05
                ? stepAlong(receivedBall, meetingBall, Math.min(0.55, touchMeters))
                : (loftedMeeting?.receiverAt ??
                  stepAlong(
                    meetingBall,
                    receiverPosition,
                    Math.min(0.55, ballFlightMeters(meetingBall, receiverPosition)),
                  )),
            durationMs:
              loftedMeeting?.durationMs ??
              clamp(
                Math.round(
                  ((rollingMeeting?.runSeconds ?? 0) + touchMeters / receiverSpeed) * 1000 + 50,
                ),
                400,
                isKeeper ? 1_400 : 1_000,
              ),
          }
        : null;
      // LB4: the ball reaches him first, then goes where he touches it.
      const meetShare = receiveMeeting
        ? clamp(
            ballFlightMeters(receiverPosition, meetingBall!) /
              receiverSpeed /
              Math.max(0.2, receiveMeeting.durationMs / 1000),
            0.15,
            0.9,
          )
        : 0;
      const receivedBallPath =
        receiveMeeting && meetingBall
          ? buildReboundPath({
              incoming: [from],
              contact: meetingBall,
              target: receivedBall,
              frames: FRAMES_PER_ACTION,
              contactShare: meetShare,
            })
          : pathBetween(from, receivedBall);
      const snapshot = buildSnapshot({
        frameId,
        minute,
        second,
        tick: nextTickValue,
        matchStep: "play",
        phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
        homeScore: Number(latestTick.homeScore ?? 0),
        awayScore: Number(latestTick.awayScore ?? 0),
        possession: winner.side,
        homeLineup,
        awayLineup,
        ballOwner: winner,
        ball: receivedBall,
        ballPath: receivedBallPath,
        ...(tankCharge
          ? {
              ball: tankCharge.ball,
              ballPath: getTouchPath(from, tankCharge, tankCharge.ball),
              ballTouch: tankCharge.ballTouch,
              durationMsOverride: tankCharge.durationMs,
              setPieceTargetsOverride: tankCharge.targets,
            }
          : receiveMeeting
          ? {
              durationMsOverride: receiveMeeting.durationMs,
              setPieceTargetsOverride: new Map<number, SetPiecePlayerTarget>([
                [
                  winner.userPlayerId,
                  {
                    target: receiveMeeting.receiverAt,
                    intent: "run",
                    aiState: isKeeper ? "KEEPER_CATCH" : "RECEIVE_PASS",
                    exact: true,
                  },
                ],
                // logic.md 25.55 FT5: played on, he is seen to run into him.
                ...(advantageOffender
                  ? ([
                      [
                        advantageOffender.userPlayerId,
                        getPlayOnOffenderTarget({
                          offender: advantageOffender,
                          fouledTo: receiveMeeting.receiverAt,
                          durationMs: receiveMeeting.durationMs,
                          positionState: previousPositionState,
                        }),
                      ],
                    ] as Array<[number, SetPiecePlayerTarget]>)
                  : []),
              ]),
            }
          : {}),
        highlight: createHighlight(
          controlledEvent,
          `Tick ${nextTickValue}: ${label}`,
          winner.side,
          winner.userPlayerId,
          rival?.userPlayerId ?? null,
          // logic.md 8.5 TT2.
          looseBallContest.skill ?? null,
          {
            ...(winner.side === loose.side && loose.source === "pass"
              ? {
                  passStyle: latestTick.highlight?.passStyle,
                  combination: latestTick.highlight?.combination ?? null,
                }
              : {}),
            outcome: isKeeper ? "G5" : looseBallContest.outcome,
          },
        ),
        activeSkill: null,
        focusId: winner.userPlayerId,
        pressId: rival?.userPlayerId ?? null,
        collectsLooseBall: !receiveMeeting && !tankCharge,
        passCredit,
        positionState: previousPositionState,
      });
      if (advantage) beginAdvantage(snapshot, advantage.state);

      return {
        snapshot,
        event: {
          event: controlledEvent,
          minute,
          teamId: winner.teamId,
          actorPlayerId: winner.userPlayerId,
          secondaryPlayerId: rival?.userPlayerId ?? null,
          payload: {
            label: snapshot.highlight.label,
            looseBallRecovery: true,
            outcome: snapshot.highlight.outcome,
            looseBallSource: loose.source,
            contestedByPlayerId: rival?.userPlayerId ?? null,
            from,
            to: looseBallContest.ball,
            recoveredPossession: winner.side,
          },
        },
      };
    }

    const nearest = rival ?? homeLineup[0];
    const looseLabel = looseBallContest.label
      ? looseBallContest.label
      : looseBallContest.outcome === "P10"
        ? `${nearest.shortName} khong che loi, bong bat ra`
        : looseBallContest.outcome === "B8"
          ? `${nearest.shortName} tranh chap, bong lai bat ra`
          : loose.source === "shot"
            ? `bong bat ra truoc khung thanh, ${nearest.shortName} lao vao`
            : loose.source === "clearance"
              ? `${nearest.shortName} duoi theo bong pha len`
              : `${nearest.shortName} lao vao bong khong chu`;
    const snapshot = buildSnapshot({
      frameId,
      minute,
      second,
      tick: nextTickValue,
      matchStep: "play",
      phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
      homeScore: Number(latestTick.homeScore ?? 0),
      awayScore: Number(latestTick.awayScore ?? 0),
      possession: latestTick.possession ?? nearest.side,
      homeLineup,
      awayLineup,
      ballOwner: nearest,
      ball: tankCharge?.ball ?? looseBallContest.ball,
      // logic.md 25.51 CB6: headed away, the path turns where he meets it.
      ballPath: tankCharge
        ? getTouchPath(from, tankCharge, tankCharge.ball)
        : looseBallContest.ballTouch
        ? getTouchPath(
            from,
            { ballTouch: looseBallContest.ballTouch, durationMs: looseBallContest.durationMs },
            looseBallContest.ball,
          )
        : pathBetween(from, looseBallContest.ball),
      ballTouch: tankCharge?.ballTouch ?? looseBallContest.ballTouch,
      ...(tankCharge
        ? { setPieceTargetsOverride: tankCharge.targets, committedIds: [...tankCharge.targets.keys()] }
        : {}),
      highlight: createHighlight(
        EMatchEvent.TACKLE,
        `Tick ${nextTickValue}: ${looseLabel}`,
        latestTick.possession ?? nearest.side,
        nearest.userPlayerId,
        null,
        // logic.md 8.5 TT2.
        looseBallContest.skill ?? null,
        { outcome: looseBallContest.outcome },
      ),
      activeSkill: null,
      focusId: nearest.userPlayerId,
      pressId: null,
      forceLooseBall: true,
      loose: looseBallContest.loose,
      lastTouchSide: looseBallContest.lastTouchSide,
      // AD16: a header away travels at a header's pace, and the pass was lost.
      // One still pending was never counted as completed: nothing to take back.
      passCredit: latestTick.ball.loose?.passPending ? undefined : looseBallContest.passCredit,
      durationMsOverride:
        tankCharge?.durationMs ??
        looseBallContest.durationMs ??
        LOOSE_BALL_BALANCE.raceFrameDurationMs,
      positionState: previousPositionState,
    });

    return {
      snapshot,
      event: {
        event: EMatchEvent.TACKLE,
        minute,
        teamId: nearest.teamId,
        actorPlayerId: nearest.userPlayerId,
        secondaryPlayerId: null,
        payload: {
          label: snapshot.highlight.label,
          looseBallContest: true,
          outcome: looseBallContest.outcome,
          looseBallSource: looseBallContest.loose.source,
          sourceEvent: looseBallContest.sourceEvent,
          from,
          to: tankCharge?.ball ?? looseBallContest.ball,
        },
      },
    };
  }
  return undefined;
}
