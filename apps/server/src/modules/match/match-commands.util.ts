import { applyTeamTacticsToLineup, MatchRenderPlayer, MatchSnapshot } from "./match-simulation.util";
import {
  applyPlayerInstructionsOrder,
  type PlayerInstructionsOrder,
} from "./match-player-instruction.util";
import { TeamTactics } from "../team/team-tactics";

/**
 * Coach commands are the only inputs that may change a running simulation.
 *
 * A command is stamped with the frame it first affects (`frameId`): the frame
 * produced by the `generateNextMatchTick` call that applied it. Replaying the
 * kickoff lineups, the seed and the ordered command list therefore reproduces
 * the exact same match, frame by frame.
 *
 * plan.md 2.1: the server accepts a command into a queue (validated, rate
 * limited) and applies it when it is due: at the start of the next tick, or
 * later for commands that wait for a stoppage. Only applied commands are
 * stamped and written to the replay log.
 */
export const MATCH_REPLAY_VERSION = 1;

export type MatchCommandSide = "home" | "away";

export type MatchTacticsCommand = {
  type: "tactics";
  frameId: number;
  side: MatchCommandSide;
  payload: TeamTactics;
  /** Server id of the queued command (feedback to the coach); not read by the engine. */
  id?: string;
};

/**
 * logic.md 7.8 PI9: every instruction of one player on the pitch, replaced
 * from the next tick (null clears them). Only the match changes: nothing is
 * written to the team.
 */
export type MatchInstructionsCommand = {
  type: "instructions";
  frameId: number;
  side: MatchCommandSide;
  payload: PlayerInstructionsOrder;
  /** Server id of the queued command (feedback to the coach); not read by the engine. */
  id?: string;
};

export type MatchCommand = MatchTacticsCommand | MatchInstructionsCommand;

export type MatchCommandType = MatchCommand["type"];

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A command waiting in the queue; it gets its frameId when it is applied. */
export type QueuedMatchCommand = DistributiveOmit<MatchCommand, "frameId" | "id"> & {
  id: string;
  /** The frame that came next when the server accepted the command. */
  acceptedFrameId: number;
};

export type MatchCommandQueue = {
  /** In acceptance order. */
  pending: QueuedMatchCommand[];
  /** Frame of the last accepted command, by `${side}:${type}` (rate limit). */
  lastAcceptedFrame: Record<string, number>;
};

/** When a command takes effect, as told to the coach. */
export type MatchCommandApplyAt = "next_tick" | "dead_ball";

type MatchCommandTiming = {
  applyAt: MatchCommandApplyAt;
  /** True when a queued command applies to the frame after `latestSnapshot`. */
  isDue: (latestSnapshot: MatchSnapshot | null) => boolean;
};

/**
 * One entry per command type. Formation, substitution, instruction, shout,
 * skill and penalty-order commands join this table in plan.md 2.2–2.8 / 3.2.
 */
const MATCH_COMMAND_TIMING: Record<MatchCommandType, MatchCommandTiming> = {
  tactics: { applyAt: "next_tick", isDue: () => true },
  instructions: { applyAt: "next_tick", isDue: () => true },
};

/** plan.md 2.1: at most one command per type and side within this many frames. */
export const MATCH_COMMAND_COOLDOWN_FRAMES = 5;

export type MatchCommandRejectionReason =
  | "match_not_found"
  | "not_in_progress"
  | "not_your_match"
  | "unsupported_type"
  | "invalid_payload"
  | "rate_limited";

export type MatchCommandRejection = {
  reason: MatchCommandRejectionReason;
  message: string;
  /** rate_limited: frames to wait before the same command type is accepted again. */
  retryAfterFrames?: number;
};

export function isMatchCommandType(value: unknown): value is MatchCommandType {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(MATCH_COMMAND_TIMING, value);
}

export function getMatchCommandApplyAt(type: MatchCommandType): MatchCommandApplyAt {
  return MATCH_COMMAND_TIMING[type].applyAt;
}

export function createMatchCommandQueue(): MatchCommandQueue {
  return { pending: [], lastAcceptedFrame: {} };
}

/**
 * Accepts a command into the queue unless the same side sent a command of the
 * same type fewer than MATCH_COMMAND_COOLDOWN_FRAMES frames ago. `nextFrameId`
 * is the frame the engine generates next.
 */
export function enqueueMatchCommand(
  queue: MatchCommandQueue | null | undefined,
  command: DistributiveOmit<QueuedMatchCommand, "acceptedFrameId">,
  nextFrameId: number,
):
  | { ok: true; queue: MatchCommandQueue; queued: QueuedMatchCommand }
  | { ok: false; rejection: MatchCommandRejection } {
  const current = queue ?? createMatchCommandQueue();
  const key = `${command.side}:${command.type}`;
  const lastFrame = current.lastAcceptedFrame[key];
  if (lastFrame !== undefined && nextFrameId - lastFrame < MATCH_COMMAND_COOLDOWN_FRAMES) {
    const retryAfterFrames = lastFrame + MATCH_COMMAND_COOLDOWN_FRAMES - nextFrameId;
    return {
      ok: false,
      rejection: {
        reason: "rate_limited",
        message: `One ${command.type} command per ${MATCH_COMMAND_COOLDOWN_FRAMES} ticks; retry in ${retryAfterFrames} ticks`,
        retryAfterFrames,
      },
    };
  }

  const queued = { ...command, acceptedFrameId: nextFrameId } as QueuedMatchCommand;
  return {
    ok: true,
    queued,
    queue: {
      pending: [...current.pending, queued],
      lastAcceptedFrame: { ...current.lastAcceptedFrame, [key]: nextFrameId },
    },
  };
}

/**
 * Removes the commands due for the frame after `latestSnapshot` and stamps
 * them with `frameId`, in acceptance order. The rest stay queued.
 */
export function takeDueMatchCommands(
  queue: MatchCommandQueue | null | undefined,
  latestSnapshot: MatchSnapshot | null,
  frameId: number,
): { queue: MatchCommandQueue; commands: MatchCommand[] } {
  const current = queue ?? createMatchCommandQueue();
  const commands: MatchCommand[] = [];
  const pending: QueuedMatchCommand[] = [];
  for (const queued of current.pending) {
    const timing = MATCH_COMMAND_TIMING[queued.type];
    if (!timing?.isDue(latestSnapshot)) {
      pending.push(queued);
      continue;
    }
    const { acceptedFrameId: _acceptedFrameId, ...command } = queued;
    commands.push({ ...command, frameId } as MatchCommand);
  }
  return {
    queue: commands.length ? { ...current, pending } : current,
    commands,
  };
}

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
    case "instructions":
      return applyPlayerInstructionsOrder(lineups, command.side, command.payload);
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
