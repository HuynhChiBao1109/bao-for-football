/**
 * Substitutions inside generateNextMatchTick (logic.md 7.9 TN12): before the
 * frame is generated the emergency goalkeeper change (RV7) and the AI coach
 * (HM) run, and the previous frame is made to agree with the lineups, so the
 * player coming on starts from the touchline instead of appearing at his slot
 * (TH3). After the frame the state is written into the snapshot (TH1).
 */
import { EMatchEvent } from "./enums";
import { DEBUG_TICK_STEP } from "./match-constants";
import { getDisplayMatchMinute, getNextMatchClockSecond } from "./match-clock.util";
import { getNextFrameId } from "./match-history.util";
import { runAiCoach } from "./match-substitution-ai.util";
import {
  applyEmergencyKeeper,
  getSubstitutionStoppage,
  hasSubstitutionWindow,
  type MatchSubstitutionLineups,
} from "./match-substitution.util";
import type { MatchTickInput } from "./match-tick-context";
import type { MatchRenderPlayer, MatchSnapshot, MatchSubstitutions, Side } from "./match-types";

const SIDES: readonly Side[] = ["home", "away"];

function getLatestSnapshot(input: MatchTickInput): MatchSnapshot | null {
  let latest: MatchTickInput["previousTicks"][number] | null = null;
  for (const frame of input.previousTicks) {
    if (!latest || frame.frameId > latest.frameId) latest = frame;
  }
  return latest && Array.isArray((latest as MatchSnapshot).homePlayers)
    ? (latest as MatchSnapshot)
    : null;
}

/** The match's substitution state for the next frame; null = a match without a bench (TN1). */
export function readSubstitutionState(input: MatchTickInput): MatchSubstitutions | null {
  if (input.substitutions !== undefined) return input.substitutions ?? null;
  return getLatestSnapshot(input)?.substitutions ?? null;
}

/**
 * The previous frame with the players of `lineup`: those who left are gone,
 * those who came on stand where the lineup puts them. Returns the same array
 * when nobody changed.
 */
function reconcilePlayers(
  previous: MatchRenderPlayer[],
  lineup: MatchRenderPlayer[],
): MatchRenderPlayer[] {
  const previousById = new Map(previous.map((player) => [player.userPlayerId, player]));
  const unchanged =
    previous.length === lineup.length &&
    lineup.every((player) => previousById.has(player.userPlayerId));
  if (unchanged) return previous;
  return lineup.map((player) => previousById.get(player.userPlayerId) ?? player);
}

/**
 * KH13: the frame after the ball was brought back to the centre spot is the
 * kick-off itself. A player who comes on in it has taken the place of the one
 * he replaced in the kick-off shape; he does not start from the touchline.
 */
function placeInKickoffShape(
  lineups: MatchSubstitutionLineups,
  latest: MatchSnapshot,
  frameId: number,
): MatchSubstitutionLineups {
  const state = lineups.substitutions;
  if (!state) return lineups;
  const spots = new Map(
    [...latest.homePlayers, ...latest.awayPlayers].map((player) => [
      player.userPlayerId,
      { x: player.x, y: player.y },
    ]),
  );
  const moved = new Map<number, { x: number; y: number }>();
  const place = (side: MatchSubstitutions[Side]): MatchSubstitutions[Side] => ({
    ...side,
    made: side.made.map((record) => {
      const spot = spots.get(record.offId);
      // (The new keeper of RV7 starts on his line whatever the frame.)
      if (record.frameId !== frameId || record.by === "keeper" || !spot) return record;
      moved.set(record.onId, spot);
      return { ...record, entry: spot };
    }),
  });
  const substitutions = { home: place(state.home), away: place(state.away) };
  if (!moved.size) return lineups;
  const stand = (player: MatchRenderPlayer) => {
    const spot = moved.get(player.userPlayerId);
    return spot ? { ...player, x: spot.x, y: spot.y } : player;
  };
  return {
    ...lineups,
    homeLineup: lineups.homeLineup.map(stand),
    awayLineup: lineups.awayLineup.map(stand),
    substitutions,
  };
}

/** TN12: RV7, then the AI coach; the frame is then generated from the result. */
export function prepareSubstitutionTick(
  input: MatchTickInput,
  state: MatchSubstitutions,
): { input: MatchTickInput; substitutions: MatchSubstitutions } {
  const latest = getLatestSnapshot(input);
  if (!latest) return { input, substitutions: state };

  const frameId = getNextFrameId(latest);
  const stoppage = getSubstitutionStoppage(latest);
  const halfTime = stoppage?.kind === "half_time";
  const actionTick =
    latest.tick + DEBUG_TICK_STEP + Math.abs(Math.floor(input.simulationSeed ?? 0) % 997);
  let lineups: MatchSubstitutionLineups = {
    homeLineup: input.homeLineup,
    awayLineup: input.awayLineup,
    substitutions: state,
  };

  for (const side of SIDES) {
    lineups = applyEmergencyKeeper(lineups, { side, frameId, halfTime, actionTick });
  }
  // HM2: one look per stoppage. A goal is two frames long (TN4); the AI coach
  // looks in the first, the second is there for a coach who reacts to the goal.
  if (stoppage && latest.highlight?.event !== EMatchEvent.GOAL_RESET) {
    const minute = getDisplayMatchMinute(getNextMatchClockSecond(latest), latest.phase);
    for (const side of SIDES) {
      const sideState = lineups.substitutions?.[side];
      if (!sideState?.auto || !hasSubstitutionWindow(sideState, stoppage, frameId)) continue;
      const own = Number(side === "home" ? latest.homeScore : latest.awayScore) || 0;
      const other = Number(side === "home" ? latest.awayScore : latest.homeScore) || 0;
      lineups = runAiCoach(lineups, {
        side,
        frameId,
        halfTime,
        minute,
        scoreDifference: own - other,
        actionTick,
      });
    }
  }

  if (latest.highlight?.event === EMatchEvent.GOAL_RESET) {
    lineups = placeInKickoffShape(lineups, latest, frameId);
  }

  const substitutions = lineups.substitutions ?? state;
  const homePlayers = reconcilePlayers(latest.homePlayers, lineups.homeLineup);
  const awayPlayers = reconcilePlayers(latest.awayPlayers, lineups.awayLineup);
  if (homePlayers === latest.homePlayers && awayPlayers === latest.awayPlayers) {
    return {
      input: { ...input, homeLineup: lineups.homeLineup, awayLineup: lineups.awayLineup },
      substitutions,
    };
  }

  // A ball that "belongs" to a player who just went off passes to the player in his slot.
  const present = new Set([...homePlayers, ...awayPlayers].map((player) => player.userPlayerId));
  const ownerId = latest.ball.ownerPlayerId;
  const heir =
    ownerId != null && !present.has(ownerId)
      ? [...substitutions.home.made, ...substitutions.away.made].find(
          (record) => record.frameId === frameId && record.offId === ownerId,
        )?.onId
      : undefined;
  const patched: MatchSnapshot = {
    ...latest,
    homePlayers,
    awayPlayers,
    ...(heir != null ? { ball: { ...latest.ball, ownerPlayerId: heir } } : {}),
  };
  return {
    input: {
      ...input,
      previousTicks: input.previousTicks.map((frame) => (frame === latest ? patched : frame)),
      homeLineup: lineups.homeLineup,
      awayLineup: lineups.awayLineup,
    },
    substitutions,
  };
}

/** TH1 / TH2: the state goes into the snapshot; this frame's records get its clock. */
export function finishSubstitutionFrame(
  snapshot: MatchSnapshot,
  state: MatchSubstitutions,
): void {
  const stamp = (side: MatchSubstitutions[Side]): MatchSubstitutions[Side] => {
    const isNew = (frameId: number) => frameId === snapshot.frameId;
    if (!side.made.some((record) => isNew(record.frameId))) return side;
    return {
      ...side,
      made: side.made.map((record) =>
        isNew(record.frameId)
          ? { ...record, minute: snapshot.minute, second: snapshot.second }
          : record,
      ),
      off: side.off.map((player) =>
        isNew(player.frameId) ? { ...player, offSecond: snapshot.second } : player,
      ),
    };
  };
  snapshot.substitutions = { home: stamp(state.home), away: stamp(state.away) };
}
