import { applyTeamTacticsToLineup, MatchRenderPlayer, MatchSnapshot } from "./match-simulation.util";
import {
  applyPlayerInstructionsOrder,
  type PlayerInstructionsOrder,
} from "./match-player-instruction.util";
import { TeamTactics } from "../team/team-tactics";
import { getNextFrameId } from "./match-history.util";
import {
  SUBSTITUTION_BALANCE,
  applySubstitutionOrder,
  checkSubstitutionPair,
  getSubstitutionStoppage,
  hasSubstitutionWindow,
  isAssistantOrder,
  isOutOfWindows,
  rejectSubstitution,
  type SubstitutionOrder,
  type SubstitutionRejectionReason,
  type SubstitutionStoppage,
} from "./match-substitution.util";
import type { MatchSubstitutions } from "./match-types";
import type { AssuredWin } from "./match-assured-win.util";
import {
  applyFormationOrder,
  applyShoutOrder,
  type MatchCoachOrders,
} from "./match-coach-orders.util";
import { SHOUT_BALANCE, type MatchShoutKind } from "./match-shout.util";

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

/**
 * logic.md 7.9 LA: one player off and one on, or the assistant switch (LA5).
 * It waits in the queue for a stoppage (TN6) and is the first command type
 * that applies at a dead ball.
 */
export type MatchSubstitutionCommand = {
  type: "substitution";
  frameId: number;
  side: MatchCommandSide;
  payload: SubstitutionOrder;
  /** TN5: stamped when the command is applied in the frame that opens the second half. */
  halfTime?: boolean;
  /** Server id of the queued command (feedback to the coach); not read by the engine. */
  id?: string;
};

/**
 * logic.md 7.10 DS: another formation. Only the match changes: the team keeps
 * the formation and the lineup it saved.
 */
export type MatchFormationCommand = {
  type: "formation";
  frameId: number;
  side: MatchCommandSide;
  payload: {
    /** ETeamFormation. */
    formation: number;
    /** DO4: the formation of the kick-off, written by the server. */
    startFormation: number | null;
  };
  /** Server id of the queued command (feedback to the coach); not read by the engine. */
  id?: string;
};

/** logic.md 7.10 HH: a shout from the touchline, over by itself after a while. */
export type MatchShoutCommand = {
  type: "shout";
  frameId: number;
  side: MatchCommandSide;
  payload: { shout: MatchShoutKind };
  /** Server id of the queued command (feedback to the coach); not read by the engine. */
  id?: string;
};

export type MatchCommand =
  | MatchTacticsCommand
  | MatchInstructionsCommand
  | MatchSubstitutionCommand
  | MatchFormationCommand
  | MatchShoutCommand;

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
  /** logic.md 7.9 LA2: substitution commands accepted so far, by side. */
  acceptedSubstitutions?: Record<string, number>;
};

/** When a command takes effect, as told to the coach. */
export type MatchCommandApplyAt = "next_tick" | "dead_ball";

type MatchCommandTiming = {
  applyAt: MatchCommandApplyAt;
  /** True when a queued command applies to the frame after `latestSnapshot`. */
  isDue: (latestSnapshot: MatchSnapshot | null, queued: QueuedMatchCommand) => boolean;
};

/**
 * logic.md 7.9 LA1: a pair is due in a stoppage in which its side may still
 * substitute (TN3–TN5). The assistant switch needs no stoppage.
 */
function isSubstitutionDue(latestSnapshot: MatchSnapshot | null, queued: QueuedMatchCommand) {
  if (queued.type !== "substitution") return false;
  if (!latestSnapshot?.substitutions) return false;
  if (isAssistantOrder(queued.payload)) return true;
  const side = latestSnapshot.substitutions[queued.side];
  const frameId = getNextFrameId(latestSnapshot);
  // TN9: it can never be applied any more; it is taken now and refused with the reason.
  if (isOutOfWindows(side, latestSnapshot, frameId)) return true;
  return hasSubstitutionWindow(side, getSubstitutionStoppage(latestSnapshot), frameId);
}

/**
 * logic.md 7.10 DO5: a man just sent off is still in the lineup for one frame;
 * the formation is drawn for the men who play on, in the frame after it.
 */
function isFormationDue(latestSnapshot: MatchSnapshot | null, queued: QueuedMatchCommand) {
  const players = queued.side === "home" ? latestSnapshot?.homePlayers : latestSnapshot?.awayPlayers;
  return !(players ?? []).some((player) => player.card === "red");
}

/**
 * One entry per command type. Skill and penalty-order commands join this
 * table in plan.md 2.8 / 3.2.
 */
const MATCH_COMMAND_TIMING: Record<MatchCommandType, MatchCommandTiming> = {
  tactics: { applyAt: "next_tick", isDue: () => true },
  instructions: { applyAt: "next_tick", isDue: () => true },
  substitution: { applyAt: "dead_ball", isDue: isSubstitutionDue },
  formation: { applyAt: "next_tick", isDue: isFormationDue },
  shout: { applyAt: "next_tick", isDue: () => true },
};

/** plan.md 2.1: at most one command per type and side within this many frames. */
export const MATCH_COMMAND_COOLDOWN_FRAMES = 5;

/** logic.md 7.10 HH3: a shout has a longer wait, whichever of them comes next. */
export function getMatchCommandCooldownFrames(type: MatchCommandType): number {
  return type === "shout" ? SHOUT_BALANCE.cooldownFrames : MATCH_COMMAND_COOLDOWN_FRAMES;
}

/** logic.md 7.10 HH3: the first frame a side's next shout is accepted in; null: at once. */
export function getShoutReadyFrame(
  queue: MatchCommandQueue | null | undefined,
  side: MatchCommandSide,
  nextFrameId: number,
): number | null {
  const last = queue?.lastAcceptedFrame[`${side}:shout`];
  const ready = last === undefined ? 0 : last + getMatchCommandCooldownFrames("shout");
  return ready > nextFrameId ? ready : null;
}

export type MatchCommandRejectionReason =
  | "match_not_found"
  | "not_in_progress"
  | "not_your_match"
  | "unsupported_type"
  | "invalid_payload"
  | "rate_limited"
  | "command_not_found"
  | SubstitutionRejectionReason;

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
  | { ok: true; queue: MatchCommandQueue; queued: QueuedMatchCommand; replacedIds?: string[] }
  | { ok: false; rejection: MatchCommandRejection } {
  const current = queue ?? createMatchCommandQueue();
  if (command.type === "substitution") {
    return enqueueSubstitutionCommand(current, command, nextFrameId);
  }
  const key = `${command.side}:${command.type}`;
  const lastFrame = current.lastAcceptedFrame[key];
  const cooldownFrames = getMatchCommandCooldownFrames(command.type);
  if (lastFrame !== undefined && nextFrameId - lastFrame < cooldownFrames) {
    const retryAfterFrames = lastFrame + cooldownFrames - nextFrameId;
    return {
      ok: false,
      rejection: {
        reason: "rate_limited",
        message: `One ${command.type} command per ${cooldownFrames} ticks; retry in ${retryAfterFrames} ticks`,
        retryAfterFrames,
      },
    };
  }

  const queued = { ...command, acceptedFrameId: nextFrameId } as QueuedMatchCommand;
  return {
    ok: true,
    queued,
    queue: {
      ...current,
      pending: [...current.pending, queued],
      lastAcceptedFrame: { ...current.lastAcceptedFrame, [key]: nextFrameId },
    },
  };
}

/** Do two substitution orders of one side name the same player (TN7)? */
function sharesPlayer(left: SubstitutionOrder, right: SubstitutionOrder): boolean {
  if (isAssistantOrder(left) || isAssistantOrder(right)) {
    return isAssistantOrder(left) && isAssistantOrder(right);
  }
  return (
    left.offUserPlayerId === right.offUserPlayerId || left.onUserPlayerId === right.onUserPlayerId
  );
}

/** The side's queued substitution pairs, in acceptance order. */
export function getPendingSubstitutions(
  queue: MatchCommandQueue | null | undefined,
  side: MatchCommandSide,
): Array<{ commandId: string; offUserPlayerId: number; onUserPlayerId: number }> {
  return (queue?.pending ?? []).flatMap((queued) =>
    queued.type === "substitution" && queued.side === side && !isAssistantOrder(queued.payload)
      ? [
          {
            commandId: queued.id,
            offUserPlayerId: queued.payload.offUserPlayerId,
            onUserPlayerId: queued.payload.onUserPlayerId,
          },
        ]
      : [],
  );
}

/**
 * logic.md 7.9 LA2 / TN7: no frame cooldown (several pairs are sent for one
 * stoppage); a cap on the commands of a side instead. An order that names the
 * outgoing or the incoming player of a queued one replaces it.
 */
function enqueueSubstitutionCommand(
  current: MatchCommandQueue,
  command: DistributiveOmit<QueuedMatchCommand, "acceptedFrameId">,
  nextFrameId: number,
):
  | { ok: true; queue: MatchCommandQueue; queued: QueuedMatchCommand; replacedIds?: string[] }
  | { ok: false; rejection: MatchCommandRejection } {
  if (command.type !== "substitution") {
    return { ok: false, rejection: { reason: "unsupported_type", message: "Not a substitution" } };
  }
  const accepted = current.acceptedSubstitutions?.[command.side] ?? 0;
  if (accepted >= SUBSTITUTION_BALANCE.maxAcceptedPerSide) {
    return {
      ok: false,
      rejection: {
        reason: "rate_limited",
        message: `Mỗi đội gửi tối đa ${SUBSTITUTION_BALANCE.maxAcceptedPerSide} lệnh thay người trong một trận`,
      },
    };
  }
  const replaced = current.pending.filter(
    (queued) =>
      queued.type === "substitution" &&
      queued.side === command.side &&
      sharesPlayer(queued.payload, command.payload),
  );
  const queued = { ...command, acceptedFrameId: nextFrameId } as QueuedMatchCommand;
  return {
    ok: true,
    queued,
    ...(replaced.length ? { replacedIds: replaced.map((item) => item.id) } : {}),
    queue: {
      ...current,
      pending: [...current.pending.filter((item) => !replaced.includes(item)), queued],
      acceptedSubstitutions: {
        ...(current.acceptedSubstitutions ?? {}),
        [command.side]: accepted + 1,
      },
    },
  };
}

/**
 * logic.md 7.9 TN9 at acceptance: the pair against the match as it stands
 * (RV1–RV4), the five substitutions with the queued ones counted (LA2), and
 * the stoppages (TN6: with none left the order still waits for half-time).
 * null = may be queued.
 */
export function checkSubstitutionCommand(input: {
  queue: MatchCommandQueue | null | undefined;
  lineups: MatchLineups;
  latestSnapshot: MatchSnapshot | null;
  side: MatchCommandSide;
  payload: SubstitutionOrder;
}): MatchCommandRejection | null {
  const state = input.lineups.substitutions?.[input.side];
  if (!state) return rejectSubstitution("no_bench");
  const order = input.payload;
  if (isAssistantOrder(order)) return null;
  const pending = getPendingSubstitutions(input.queue, input.side).filter(
    (queued) => !sharesPlayer(queued, order),
  );
  const rejection = checkSubstitutionPair({
    lineup: input.side === "home" ? input.lineups.homeLineup : input.lineups.awayLineup,
    side: state,
    offUserPlayerId: order.offUserPlayerId,
    onUserPlayerId: order.onUserPlayerId,
    pending: pending.length,
  });
  if (rejection) return rejection;
  const latest = input.latestSnapshot;
  if (isOutOfWindows(state, latest, getNextFrameId(latest))) {
    return rejectSubstitution("no_windows_left");
  }
  return null;
}

/** logic.md 7.9 TN7 / LA3: takes a queued substitution command of `side` out of the queue. */
export function cancelSubstitutionCommand(
  queue: MatchCommandQueue | null | undefined,
  side: MatchCommandSide,
  commandId: string,
):
  | { ok: true; queue: MatchCommandQueue; cancelled: QueuedMatchCommand }
  | { ok: false; rejection: MatchCommandRejection } {
  const current = queue ?? createMatchCommandQueue();
  const cancelled = current.pending.find(
    (queued) => queued.type === "substitution" && queued.side === side && queued.id === commandId,
  );
  if (!cancelled) {
    return {
      ok: false,
      rejection: {
        reason: "command_not_found",
        message: "Không có lệnh thay người đang chờ với mã này",
      },
    };
  }
  return {
    ok: true,
    cancelled,
    queue: { ...current, pending: current.pending.filter((queued) => queued !== cancelled) },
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
  let stoppage: SubstitutionStoppage | null | undefined;
  for (const queued of current.pending) {
    const timing = MATCH_COMMAND_TIMING[queued.type];
    if (!timing?.isDue(latestSnapshot, queued)) {
      pending.push(queued);
      continue;
    }
    const { acceptedFrameId: _acceptedFrameId, ...command } = queued;
    if (command.type === "substitution" && !isAssistantOrder(command.payload)) {
      // logic.md 7.9 TN5: the stamp tells the replay that no stoppage was used.
      stoppage = stoppage === undefined ? getSubstitutionStoppage(latestSnapshot) : stoppage;
      commands.push({
        ...command,
        frameId,
        ...(stoppage?.kind === "half_time" ? { halfTime: true } : {}),
      } as MatchCommand);
      continue;
    }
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
  /** logic.md 7.9 TH1: travels with the lineups; missing / null = a match without a bench. */
  substitutions?: MatchSubstitutions | null;
  /** logic.md 7.10: shouts and formation changes in force; missing / null = none. */
  coachOrders?: MatchCoachOrders | null;
};

export type MatchReplayLog = {
  version: number;
  simulationSeed: number;
  homeTeamId: number | null;
  /** Lineups passed to the very first `generateNextMatchTick` call (frame 0). */
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
  /** logic.md 7.9 LA4: both benches and the `auto` flags at kick-off; absent without a bench. */
  substitutions?: MatchSubstitutions;
  /** logic.md 1.8 S15; absent in every other match. */
  assuredWin?: AssuredWin;
  /** Ordered by acceptance; several commands may share a frameId. */
  commands: MatchCommand[];
};

export function createMatchReplayLog(input: {
  simulationSeed: number;
  homeTeamId: number | null;
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
  substitutions?: MatchSubstitutions | null;
  assuredWin?: AssuredWin | null;
}): MatchReplayLog {
  return {
    version: MATCH_REPLAY_VERSION,
    simulationSeed: input.simulationSeed,
    homeTeamId: input.homeTeamId,
    homeLineup: input.homeLineup,
    awayLineup: input.awayLineup,
    ...(input.substitutions ? { substitutions: input.substitutions } : {}),
    ...(input.assuredWin ? { assuredWin: input.assuredWin } : {}),
    commands: [],
  };
}

export function applyMatchCommand(lineups: MatchLineups, command: MatchCommand): MatchLineups {
  return applyMatchCommandWithResult(lineups, command).lineups;
}

/**
 * Like applyMatchCommand, and says when the command no longer fits the match
 * (logic.md 7.9 TN9: a substitution checked again at the moment it is applied).
 * A rejected command changes nothing.
 */
export function applyMatchCommandWithResult(
  lineups: MatchLineups,
  command: MatchCommand,
): { lineups: MatchLineups; rejection: MatchCommandRejection | null } {
  switch (command.type) {
    case "tactics":
      return {
        lineups:
          command.side === "home"
            ? {
                ...lineups,
                homeLineup: applyTeamTacticsToLineup(lineups.homeLineup, command.payload),
              }
            : {
                ...lineups,
                awayLineup: applyTeamTacticsToLineup(lineups.awayLineup, command.payload),
              },
        rejection: null,
      };
    case "instructions": {
      // The same object comes back when the order changes nothing.
      const next = applyPlayerInstructionsOrder(lineups, command.side, command.payload);
      return { lineups: next === lineups ? lineups : { ...lineups, ...next }, rejection: null };
    }
    case "substitution":
      return applySubstitutionOrder(lineups, command);
    case "shout":
      return {
        lineups: applyShoutOrder(lineups, command.side, command.payload.shout, command.frameId),
        rejection: null,
      };
    case "formation": {
      const next = applyFormationOrder(lineups, command.side, command.payload);
      return next
        ? { lineups: next, rejection: null }
        : { lineups, rejection: { reason: "invalid_payload", message: "Unknown formation" } };
    }
    default:
      return { lineups, rejection: null };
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
