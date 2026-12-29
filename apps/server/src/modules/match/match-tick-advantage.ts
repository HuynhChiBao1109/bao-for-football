/**
 * generateNextMatchTick step for logic.md 25.52 LT5: nothing came of the
 * advantage, so the referee goes back to the foul.
 */
import { EMatchEvent } from "./enums";
import { getLateCard, toNotice } from "./match-advantage.util";
import { pathBetween } from "./match-ball.util";
import { buildSnapshot } from "./match-snapshot.util";
import { createHighlight } from "./match-stats.util";
import type { TickClockState } from "./match-tick-context";
import type { MatchNextTickResult } from "./match-types";

export function resolveAdvantageCallTick(tick: TickClockState): MatchNextTickResult | undefined {
  const { latestTick, homeLineup, awayLineup, nextTickValue, minute } = tick;
  const state = latestTick.advantage;
  if (state?.status !== "lost") return undefined;
  const players = [...homeLineup, ...awayLineup];
  const offender = players.find((player) => player.userPlayerId === state.offenderPlayerId);
  const fouled = players.find((player) => player.userPlayerId === state.fouledPlayerId);
  if (!offender || !fouled) return undefined;

  // LT6: the card the foul deserved; a second yellow since then is a red.
  const card = state.card === "yellow" ? getLateCard(offender.card) : state.card;
  if (card) offender.card = card;
  // The ball stops where it is; the free kick is taken where the foul was (getFoulSpot).
  const ball = { x: latestTick.ball.x, y: latestTick.ball.y };
  const snapshot = buildSnapshot({
    frameId: tick.frameId,
    minute,
    second: tick.second,
    tick: nextTickValue,
    matchStep: "play",
    phase: latestTick.phase === "second_half" ? "second_half" : "first_half",
    homeScore: Number(latestTick.homeScore ?? 0),
    awayScore: Number(latestTick.awayScore ?? 0),
    possession: state.side,
    homeLineup,
    awayLineup,
    ballOwner: fouled,
    ball,
    ballPath: pathBetween(ball, ball),
    highlight: createHighlight(
      EMatchEvent.FOUL,
      `Tick ${nextTickValue}: ${offender.shortName} pham loi voi ${fouled.shortName}${
        card ? `, nhan the ${card}` : ""
      }`,
      state.side,
      fouled.userPlayerId,
      offender.userPlayerId,
      null,
    ),
    activeSkill: null,
    focusId: fouled.userPlayerId,
    pressId: null,
    forceLooseBall: true,
    positionState: tick.previousPositionState,
  });
  snapshot.advantage = { ...state, status: "called_back", card };
  snapshot.highlight.advantage = toNotice("called_back", state, card);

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
        freeKickSide: state.side,
        advantageCalledBack: true,
        card,
        from: ball,
        to: state.spot,
      },
    },
  };
}
