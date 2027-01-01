import { createHash } from "node:crypto";
import { EMatchEvent } from "../enums";
import {
  applyMatchCommandsForFrame,
  createMatchReplayLog,
  MatchCommand,
  MatchLineups,
  MatchReplayLog,
} from "../match-commands.util";
import { appendMatchHistory, buildEngineHistory, MatchHistoryFrame } from "../match-history.util";
import { createKickoffSubstitutions } from "../match-substitution.util";
import {
  generateNextMatchTick,
  MatchSnapshot,
  prepareMatchKickoffLineups,
  SimulationTeamInput,
} from "../match-simulation.util";

/** Hard stop in case a regression prevents MATCH_END (a real match is ~600 frames). */
export const SIM_MAX_FRAMES = 4_000;

/**
 * Stable fingerprint of one snapshot. `simulationRunId` is excluded because it
 * identifies the server run, not the simulated content.
 */
export function hashMatchSnapshot(snapshot: MatchSnapshot): string {
  const { simulationRunId: _runId, ...content } = snapshot;
  return createHash("sha1").update(JSON.stringify(content)).digest("hex");
}

export type SimMatchResult = {
  replay: MatchReplayLog;
  timeline: MatchSnapshot[];
  frameHashes: string[];
  finished: boolean;
};

export type ReplayOptions = {
  /** Called after every generated frame; lets callers stream instead of keeping the timeline. */
  onFrame?: (snapshot: MatchSnapshot, frameId: number) => void;
  /** Keep every snapshot in the result (default true). Turn off for large batches. */
  keepTimeline?: boolean;
  maxFrames?: number;
  /**
   * "light" (default) feeds the engine exactly what MatchService keeps: the
   * full latest snapshot plus trimmed light history. "full" feeds every
   * previous snapshot; it exists to prove both give identical matches.
   */
  history?: "light" | "full";
};

/**
 * Plays a match exactly like MatchService.getNextTick does: one frame per
 * call, built from the previous frames, with coach commands applied to the
 * lineups right before the frame they are stamped for.
 */
export function replayMatch(replay: MatchReplayLog, options: ReplayOptions = {}): SimMatchResult {
  const keepTimeline = options.keepTimeline ?? true;
  const maxFrames = options.maxFrames ?? SIM_MAX_FRAMES;
  const useFullHistory = options.history === "full";
  const timeline: MatchSnapshot[] = [];
  const frameHashes: string[] = [];
  let lightHistory: MatchHistoryFrame[] = [];
  let latestSnapshot: MatchSnapshot | null = null;
  let lineups: MatchLineups = {
    homeLineup: replay.homeLineup,
    awayLineup: replay.awayLineup,
    // logic.md 7.9 LA4: the benches at kick-off; null = a match without a bench.
    substitutions: replay.substitutions ?? null,
  };
  let finished = false;

  for (let frameId = 0; frameId < maxFrames; frameId += 1) {
    lineups = applyMatchCommandsForFrame(lineups, replay.commands, frameId);
    const result = generateNextMatchTick({
      previousTicks: useFullHistory ? timeline : buildEngineHistory(lightHistory, latestSnapshot),
      homeLineup: lineups.homeLineup,
      awayLineup: lineups.awayLineup,
      homeTeamId: replay.homeTeamId,
      simulationSeed: replay.simulationSeed,
      substitutions: lineups.substitutions ?? null,
      coachOrders: lineups.coachOrders ?? null,
      assuredWin: replay.assuredWin ?? null,
    });
    if (!result) break;

    latestSnapshot = result.snapshot;
    lightHistory = appendMatchHistory(lightHistory, result.snapshot);
    if (keepTimeline || useFullHistory) timeline.push(result.snapshot);
    frameHashes.push(hashMatchSnapshot(result.snapshot));
    options.onFrame?.(result.snapshot, frameId);
    lineups = {
      homeLineup: result.snapshot.homePlayers,
      awayLineup: result.snapshot.awayPlayers,
      substitutions: result.snapshot.substitutions ?? null,
      coachOrders: result.snapshot.coachOrders ?? null,
    };

    if (result.event.event === EMatchEvent.MATCH_END) {
      finished = true;
      break;
    }
  }

  return { replay, timeline: keepTimeline ? timeline : [], frameHashes, finished };
}

export function createSimReplay(input: {
  home: SimulationTeamInput;
  away: SimulationTeamInput;
  simulationSeed: number;
  commands?: MatchCommand[];
  /** logic.md 7.9 HM1: the sides whose substitutions the AI coach makes (default: none). */
  autoSubstitutions?: { home?: boolean; away?: boolean };
}): MatchReplayLog {
  const kickoff = prepareMatchKickoffLineups(input.home, input.away);
  return {
    ...createMatchReplayLog({
      simulationSeed: input.simulationSeed,
      homeTeamId: input.home.id,
      homeLineup: kickoff.homeLineup,
      awayLineup: kickoff.awayLineup,
      // Teams without a bench give null: no field, the match of before (TN1).
      substitutions: createKickoffSubstitutions({
        home: input.home,
        away: input.away,
        lineups: kickoff,
        auto: input.autoSubstitutions,
      }),
    }),
    commands: input.commands ?? [],
  };
}
