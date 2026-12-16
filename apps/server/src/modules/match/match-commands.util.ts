import { applyTeamTacticsToLineup, MatchRenderPlayer } from "./match-simulation.util";
import { TeamTactics } from "../team/team-tactics";

/**
 * Coach commands are the only inputs that may change a running simulation.
 *
 * A command is stamped with the frame it first affects (`frameId`): the frame
 * produced by the next `generateNextMatchTick` call after the server accepted
 * it. Replaying the kickoff lineups, the seed and the ordered command list
 * therefore reproduces the exact same match, frame by frame.
 */
export const MATCH_REPLAY_VERSION = 1;

export type MatchCommandSide = "home" | "away";

export type MatchTacticsCommand = {
  type: "tactics";
  frameId: number;
  side: MatchCommandSide;
  payload: TeamTactics;
};

export type MatchCommand = MatchTacticsCommand;

export type MatchLineups = {
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
};

export type MatchReplayLog = {
  version: number;
  simulationSeed: number;
  homeTeamId: number | null;
  /** Lineups passed to the very first `generateNextMatchTick` call (frame 0). */
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
  /** Ordered by acceptance; several commands may share a frameId. */
  commands: MatchCommand[];
};

export function createMatchReplayLog(input: {
  simulationSeed: number;
  homeTeamId: number | null;
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
}): MatchReplayLog {
  return {
    version: MATCH_REPLAY_VERSION,
    simulationSeed: input.simulationSeed,
    homeTeamId: input.homeTeamId,
    homeLineup: input.homeLineup,
    awayLineup: input.awayLineup,
    commands: [],
  };
}

export function applyMatchCommand(lineups: MatchLineups, command: MatchCommand): MatchLineups {
  switch (command.type) {
    case "tactics":
      return command.side === "home"
        ? {
            homeLineup: applyTeamTacticsToLineup(lineups.homeLineup, command.payload),
            awayLineup: lineups.awayLineup,
          }
        : {
            homeLineup: lineups.homeLineup,
            awayLineup: applyTeamTacticsToLineup(lineups.awayLineup, command.payload),
          };
    default:
      return lineups;
  }
}

/** Applies, in acceptance order, every command stamped for `frameId`. */
export function applyMatchCommandsForFrame(
  lineups: MatchLineups,
  commands: readonly MatchCommand[],
  frameId: number,
): MatchLineups {
  return commands
    .filter((command) => command.frameId === frameId)
    .reduce((current, command) => applyMatchCommand(current, command), lineups);
}
