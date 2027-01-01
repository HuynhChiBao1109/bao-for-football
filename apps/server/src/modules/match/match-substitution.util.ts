/**
 * Substitutions (logic.md 7.9): the bench, when a substitution may be made,
 * who may go off and come on, what the player coming on inherits, and the
 * emergency goalkeeper change. Pure functions: the same input always gives
 * the same result, so a replay applies every substitution identically.
 *
 * The engine never reads this module for a match without a bench (TN1).
 */
import { resolveAttackAwareness, resolveDefenseAwareness } from "../player/player-stats.util";
import { computeOvr } from "../player/player-progress.util";
import type { TeamPlayerInstructions } from "../team/player-instructions";
import { EMatchEvent } from "./enums";
import { DEBUG_TICK_STEP, MATCH_CLOCK_SECONDS } from "./match-constants";
import {
  getDisplayMatchClockSecond,
  getNextMatchClockSecond,
  resolveMatchLifecycleAction,
} from "./match-clock.util";
import { distance, getFoulSpot, isPenaltyFoul, normalizeRole } from "./match-geometry.util";
import {
  SLOT_POSITION_MAP,
  applySendOffs,
  shortenName,
  toInternalLineupPlayer,
} from "./match-lineup.util";
import { applyPlayerInstructionsOrder } from "./match-player-instruction.util";
import { applyPlayerStyleTendencies, resolveActivePlayerStyle } from "./match-player-style.util";
import { normalizeSkillCharges } from "./match-player.util";
import { createDeterministicSkillRandom } from "./match-random.util";
import { toMatchRole, type MatchRole } from "./match-roles.util";
import { isOutOfPlayRestartEvent, resolveOutOfPlayEvent } from "./match-setpiece.util";
import { extractPositionState } from "./match-snapshot.util";
import { advanceTackleState } from "./match-tackle.util";
import type {
  MatchBenchPlayer,
  MatchDepartedPlayer,
  MatchKickoffLineups,
  MatchRenderPlayer,
  MatchSnapshot,
  MatchSubstitutionRecord,
  MatchSubstitutionSide,
  MatchSubstitutions,
  Side,
  SimulationRosterPlayer,
  SimulationTeamInput,
} from "./match-types";

/** logic.md 7.9: every number of the substitution rules and of the AI coach. */
export const SUBSTITUTION_BALANCE = Object.freeze({
  /** TN2. */
  limits: Object.freeze({ subsAllowed: 5, subWindowsAllowed: 3 }),
  /** GD2. */
  benchSize: 7,
  /** GD4: a generated opponent's bench is this much weaker than its XI. */
  benchStrengthDrop: 3,
  /** LA2: substitution commands accepted per side and match, replaced and cancelled ones included. */
  maxAcceptedPerSide: 20,
  /** KH13: how far inside the touchline the player coming on stands (pitch units). */
  entryInset: 1.5,
  /** TH4: the walk off the pitch the app draws (ms). */
  walkOffMs: 2500,
  /** How well a player fits a slot none of his positions covers (HM4, GT1). */
  offPositionFit: Object.freeze({ sameLine: 0.55, other: 0.3 }),
  /** RV7: who makes way for the bench keeper. */
  keeperSacrifice: Object.freeze({
    weights: Object.freeze({ W: 1, ST: 0.9, AM: 0.8, CM: 0.5, DM: 0.25, FB: 0.12, CB: 0.04, GK: 0 }),
    fatigue: 0.6,
    yellow: 1.3,
  }),
  /** HM: the AI coach. Starting values; tuned by the measurement of logic.md 7.9 DT. */
  ai: Object.freeze({
    /** HM1: off = no machine-coached side substitutes (RV7 does not depend on it). */
    enabled: false,
    /** HM5. */
    perStoppage: 0.16,
    maxChance: 0.85,
    /** HM3: fatigue. */
    fatigueWeight: 1,
    fatiguePower: 1.6,
    /**
     * The fatigue (getFatigue, 0–1 between the full tank and the floor) the AI
     * coach reads as "spent". The engine tires an outfield player to about
     * 0.25–0.3 by the final whistle (probe of 2026-12-23), far from the floor.
     */
    fatigueFull: 0.3,
    timing: Object.freeze({ floor: 0.1, from: 38, to: 68 }),
    /** HM3: a booked player. */
    cardWeight: 0.45,
    card: Object.freeze({ base: 0.35, risk: 0.65, from: 25, to: 70, defenderFactor: 1.25 }),
    /** HM3: the score. */
    scoreWeight: 0.5,
    score: Object.freeze({ from: 50, to: 80, midfield: 0.4 }),
    /** HM4. */
    pick: Object.freeze({ fitPower: 2, ovrPower: 3 }),
    gain: Object.freeze({ base: 0.25, ratio: 0.75, min: 0.3, max: 1.25 }),
    /** HM5. */
    window: Object.freeze({ halfTime: 2.5, lastWindow: 0.6, lastWindowUntilMinute: 75 }),
    /** HM6. */
    companionBoost: 1.6,
    /** HM7. */
    keeperNeed: 0.05,
  }),
});

export type MatchSubstitutionLineups = {
  homeLineup: MatchRenderPlayer[];
  awayLineup: MatchRenderPlayer[];
  substitutions?: MatchSubstitutions | null;
};

// ─── The bench (GD) ──────────────────────────────────────────────────────────

const LINE_OF_ROLE: Record<MatchRole, "GK" | "DEF" | "MID" | "FWD"> = {
  GK: "GK",
  CB: "DEF",
  FB: "DEF",
  DM: "MID",
  CM: "MID",
  AM: "MID",
  W: "FWD",
  ST: "FWD",
};

function normalizePosition(position: string | null | undefined): string {
  const value = String(position ?? "")
    .trim()
    .toUpperCase();
  // Players saved before the rename still carry AM (same position as CAM).
  return value === "AM" ? "CAM" : value;
}

/** The position his card plays best. */
export function getPrimaryPosition(player: Pick<SimulationRosterPlayer, "positions">): string {
  const best = [...(player.positions ?? [])].sort(
    (left, right) => Number(right.effect ?? 0) - Number(left.effect ?? 0),
  )[0];
  return normalizePosition(best?.position) || "CM";
}

/** RV4: a goalkeeper card. */
export function isKeeperCard(player: Pick<SimulationRosterPlayer, "positions">): boolean {
  return getPrimaryPosition(player) === "GK";
}

export function getRosterOvr(
  player: Pick<SimulationRosterPlayer, "stats" | "positions">,
  position?: string,
): number {
  const stats = player.stats;
  return computeOvr(
    {
      ...stats,
      attackAwareness: resolveAttackAwareness(stats),
      defenseAwareness: resolveDefenseAwareness(stats),
    },
    position ?? getPrimaryPosition(player),
  );
}

/**
 * How well a card fits a slot, 0–1: the best `effect` among his positions the
 * slot accepts (the table lineup selection uses); a slot none of them covers
 * gives the off-position values.
 */
export function getSlotFit(
  player: Pick<SimulationRosterPlayer, "positions">,
  slotRole: string,
): number {
  const role = normalizePosition(slotRole);
  const accepted = SLOT_POSITION_MAP[role] ?? [role];
  const best = (player.positions ?? []).reduce(
    (value, item) =>
      accepted.includes(normalizePosition(item.position))
        ? Math.max(value, Number(item.effect ?? 0))
        : value,
    0,
  );
  if (best > 0) return Math.min(1, best);
  const slotLine = LINE_OF_ROLE[toMatchRole(role)];
  const sameLine = (player.positions ?? []).some(
    (item) => LINE_OF_ROLE[toMatchRole(item.position)] === slotLine,
  );
  return sameLine
    ? SUBSTITUTION_BALANCE.offPositionFit.sameLine
    : SUBSTITUTION_BALANCE.offPositionFit.other;
}

function toBenchPlayer(
  player: SimulationRosterPlayer,
  instructions: TeamPlayerInstructions | null | undefined,
): MatchBenchPlayer {
  const stored = instructions?.[String(player.userPlayerId)];
  return {
    ...player,
    savedSlotId: null,
    savedPosition: null,
    savedX: null,
    savedY: null,
    ...(stored && Object.keys(stored).length ? { instructions: stored } : {}),
  };
}

/**
 * GD2–GD4: the bench of one team for a match. An explicit `team.bench` is
 * taken as it is (cut to the bench size). Otherwise it is picked from the
 * squad outside the XI, one player per identity (6.5 S2): the best keeper,
 * one player per line, then the best of the rest.
 */
export function selectMatchBench(
  team: Pick<SimulationTeamInput, "players" | "bench" | "playerInstructions">,
  lineup: readonly Pick<MatchRenderPlayer, "userPlayerId">[],
): MatchBenchPlayer[] {
  const size = SUBSTITUTION_BALANCE.benchSize;
  const onPitch = new Set(lineup.map((player) => Number(player.userPlayerId)));
  if (team.bench) {
    return team.bench
      .filter((player) => !onPitch.has(Number(player.userPlayerId)))
      .slice(0, size)
      .map((player) => toBenchPlayer(player, team.playerInstructions));
  }

  const takenIdentities = new Set<string>();
  team.players.forEach((player) => {
    if (onPitch.has(Number(player.userPlayerId)) && player.identityKey) {
      takenIdentities.add(player.identityKey);
    }
  });
  const ranked = team.players
    .filter((player) => !onPitch.has(Number(player.userPlayerId)))
    .map((player) => ({ player, ovr: getRosterOvr(player) }))
    .sort((left, right) => right.ovr - left.ovr || left.player.userPlayerId - right.player.userPlayerId);
  // S2: the best version of a footballer keeps the seat; the others wait outside.
  const pool = ranked.filter(({ player }) => {
    if (!player.identityKey) return true;
    if (takenIdentities.has(player.identityKey)) return false;
    takenIdentities.add(player.identityKey);
    return true;
  });

  const picked: SimulationRosterPlayer[] = [];
  const take = (matches: (player: SimulationRosterPlayer) => boolean) => {
    if (picked.length >= size) return;
    const found = pool.find(({ player }) => !picked.includes(player) && matches(player));
    if (found) picked.push(found.player);
  };
  const lineOf = (player: SimulationRosterPlayer) =>
    LINE_OF_ROLE[toMatchRole(getPrimaryPosition(player))];
  take(isKeeperCard);
  (["DEF", "MID", "FWD"] as const).forEach((line) => take((player) => lineOf(player) === line));
  while (picked.length < size) {
    const before = picked.length;
    take(() => true);
    if (picked.length === before) break;
  }
  return picked.map((player) => toBenchPlayer(player, team.playerInstructions));
}

function createSideState(bench: MatchBenchPlayer[], auto: boolean): MatchSubstitutionSide {
  return {
    auto,
    subsUsed: 0,
    subsAllowed: SUBSTITUTION_BALANCE.limits.subsAllowed,
    subWindowsUsed: 0,
    subWindowsAllowed: SUBSTITUTION_BALANCE.limits.subWindowsAllowed,
    lastWindowFrameId: null,
    bench,
    off: [],
    made: [],
  };
}

/**
 * GD1: the state at kick-off from the two stored benches, or null when both
 * are empty: such a match carries no `substitutions` field and plays exactly
 * as before (TN1).
 */
export function createSubstitutionState(input: {
  homeBench: readonly MatchBenchPlayer[] | null | undefined;
  awayBench: readonly MatchBenchPlayer[] | null | undefined;
  /** HM1: which sides the AI coach runs from kick-off. */
  auto?: { home?: boolean; away?: boolean };
}): MatchSubstitutions | null {
  const homeBench = [...(input.homeBench ?? [])];
  const awayBench = [...(input.awayBench ?? [])];
  if (!homeBench.length && !awayBench.length) return null;
  return {
    home: createSideState(homeBench, Boolean(input.auto?.home)),
    away: createSideState(awayBench, Boolean(input.auto?.away)),
  };
}

/** GD1: the same from the two teams and their XIs (the bench is picked here, GD2–GD4). */
export function createKickoffSubstitutions(input: {
  home: SimulationTeamInput;
  away: SimulationTeamInput;
  lineups: MatchKickoffLineups;
  /** HM1: which sides the AI coach runs from kick-off. */
  auto?: { home?: boolean; away?: boolean };
}): MatchSubstitutions | null {
  return createSubstitutionState({
    homeBench: selectMatchBench(input.home, input.lineups.homeLineup),
    awayBench: selectMatchBench(input.away, input.lineups.awayLineup),
    auto: input.auto,
  });
}

// ─── When (TN3) ──────────────────────────────────────────────────────────────

export type SubstitutionStoppage = {
  kind: "half_time" | "goal" | "free_kick" | "out_of_play";
};

function isCornerDelivery(snapshot: MatchSnapshot): boolean {
  return (
    snapshot.highlight?.event === EMatchEvent.PASS &&
    String(snapshot.highlight.label ?? "")
      .toLowerCase()
      .includes("phat goc")
  );
}

/**
 * TN3: the stoppage in which the frame after `latest` starts, or null when the
 * ball is (or is about to be) in play. It follows the order of the steps of
 * generateNextMatchTick and uses the engine's own functions; whenever it
 * answers, the next frame is a dead-ball frame (test: match-substitution).
 */
export function getSubstitutionStoppage(
  latest: MatchSnapshot | null | undefined,
): SubstitutionStoppage | null {
  if (!latest || !Array.isArray(latest.homePlayers)) return null;
  if (latest.matchStep === "full_time" || latest.phase === "full_time") return null;
  // logic.md 25.52 LT5: the whistle for the foul comes first; that frame is the stoppage.
  if (latest.advantage?.status === "lost") return null;
  const event = latest.highlight?.event ?? null;

  if (event === EMatchEvent.GOAL || event === EMatchEvent.GOAL_RESET) return { kind: "goal" };

  const lifecycle = resolveMatchLifecycleAction(
    latest,
    latest.tick + DEBUG_TICK_STEP,
    getNextMatchClockSecond(latest),
  );
  if (lifecycle) {
    return lifecycle.event === EMatchEvent.SECOND_HALF_START ? { kind: "half_time" } : null;
  }

  if (event === EMatchEvent.OFFSIDE) return { kind: "free_kick" };
  // The kick of a set-up restart is next: too late.
  if (event === EMatchEvent.FREE_KICK || event === EMatchEvent.PENALTY) return null;
  if (event === EMatchEvent.FOUL) {
    // From the award of a penalty to the kick nobody is substituted (RV7 aside).
    return isPenaltyFoul(latest.possession ?? "home", getFoulSpot(latest)) ? null : { kind: "free_kick" };
  }
  if (isOutOfPlayRestartEvent(event)) return null;
  if (isCornerDelivery(latest)) return null;
  const keeperCollected =
    event === EMatchEvent.GOALKEEPER_SAVE ||
    latest.highlight?.outcome === "G4" ||
    latest.highlight?.outcome === "G5";
  if (keeperCollected && latest.ball.ownerPlayerId != null) return null;

  const outOfPlay = resolveOutOfPlayEvent({
    latestTick: latest,
    homeLineup: applySendOffs(latest.homePlayers.map(toInternalLineupPlayer)),
    awayLineup: applySendOffs(latest.awayPlayers.map(toInternalLineupPlayer)),
    positionState: extractPositionState(latest),
  });
  return outOfPlay ? { kind: "out_of_play" } : null;
}

/** TN4 / TN5 / LA1: may `side` substitute in the frame `frameId`, which starts in `stoppage`? */
export function hasSubstitutionWindow(
  side: MatchSubstitutionSide | null | undefined,
  stoppage: SubstitutionStoppage | null,
  frameId: number,
): boolean {
  if (!side || !stoppage) return false;
  if (stoppage.kind === "half_time") return true;
  if (isSameWindow(side, frameId)) return true;
  return side.subWindowsUsed < side.subWindowsAllowed;
}

function isSameWindow(side: MatchSubstitutionSide, frameId: number): boolean {
  return side.lastWindowFrameId != null && frameId - side.lastWindowFrameId <= 1;
}

/**
 * TN6 / TN9: after half-time a side that has used its stoppages (and is not in
 * the last one any more) cannot substitute again in this match.
 */
export function isOutOfWindows(
  side: MatchSubstitutionSide | null | undefined,
  latest: Pick<MatchSnapshot, "phase"> | null | undefined,
  frameId: number,
): boolean {
  if (!side || !latest) return false;
  return (
    (latest.phase === "second_half" || latest.phase === "full_time") &&
    side.subWindowsUsed >= side.subWindowsAllowed &&
    !isSameWindow(side, frameId)
  );
}

// ─── Who (RV) ────────────────────────────────────────────────────────────────

export type SubstitutionRejectionReason =
  | "no_bench"
  | "player_not_on_pitch"
  | "player_sent_off"
  | "player_not_on_bench"
  | "no_substitutions_left"
  | "no_windows_left"
  | "keeper_required"
  | "keeper_only_in_goal"
  | "match_ended";

export type SubstitutionRejection = { reason: SubstitutionRejectionReason; message: string };

const REJECTION_MESSAGES: Record<SubstitutionRejectionReason, string> = {
  no_bench: "Trận này không có ghế dự bị",
  player_not_on_pitch: "Cầu thủ ra không còn ở trên sân",
  player_sent_off: "Cầu thủ đã bị thẻ đỏ, không thay được",
  player_not_on_bench: "Cầu thủ vào không ngồi trên ghế dự bị",
  no_substitutions_left: "Đã hết lượt thay người",
  no_windows_left: "Đã hết số lần dừng trận để thay người",
  keeper_required: "Ô thủ môn phải do thủ môn dự bị vào thay",
  keeper_only_in_goal: "Thủ môn dự bị chỉ vào thay ở ô thủ môn",
  match_ended: "Trận đã kết thúc trước khi kịp thay người",
};

export function rejectSubstitution(reason: SubstitutionRejectionReason): SubstitutionRejection {
  return { reason, message: REJECTION_MESSAGES[reason] };
}

export function getSubstitutionSide(
  lineups: MatchSubstitutionLineups,
  side: Side,
): MatchSubstitutionSide | null {
  return lineups.substitutions?.[side] ?? null;
}

/** RV4: may this bench player take that slot, with the bench as it is now? */
export function canTakeSlot(
  bench: readonly MatchBenchPlayer[],
  incoming: MatchBenchPlayer,
  slotRole: string,
): "ok" | "keeper_required" | "keeper_only_in_goal" {
  const isGoal = toMatchRole(slotRole) === "GK";
  const isKeeper = isKeeperCard(incoming);
  if (isGoal && !isKeeper && bench.some(isKeeperCard)) return "keeper_required";
  if (!isGoal && isKeeper) return "keeper_only_in_goal";
  return "ok";
}

/**
 * RV1–RV4 and TN2 for one pair. `pending`: substitutions of the side already
 * queued, which count toward the five (LA2). The stoppage rule is not checked
 * here (see hasSubstitutionWindow).
 */
export function checkSubstitutionPair(input: {
  lineup: readonly MatchRenderPlayer[];
  side: MatchSubstitutionSide | null | undefined;
  offUserPlayerId: number;
  onUserPlayerId: number;
  pending?: number;
}): SubstitutionRejection | null {
  const { side } = input;
  if (!side || (!side.bench.length && !side.off.length)) return rejectSubstitution("no_bench");
  const off = input.lineup.find((player) => player.userPlayerId === Number(input.offUserPlayerId));
  if (!off) return rejectSubstitution("player_not_on_pitch");
  if (off.card === "red") return rejectSubstitution("player_sent_off");
  const incoming = side.bench.find((player) => player.userPlayerId === Number(input.onUserPlayerId));
  if (!incoming) return rejectSubstitution("player_not_on_bench");
  if (side.subsUsed + Number(input.pending ?? 0) >= side.subsAllowed) {
    return rejectSubstitution("no_substitutions_left");
  }
  const slot = canTakeSlot(side.bench, incoming, off.role);
  return slot === "ok" ? null : rejectSubstitution(slot);
}

// ─── The swap (KH, NR) ───────────────────────────────────────────────────────

export function getStaminaFloor(natural: number): number {
  return Math.max(28, natural * 0.42);
}

/** HM3 / RV7: 0 = full tank, 1 = on the floor of logic.md 18. */
export function getFatigue(player: Pick<MatchRenderPlayer, "stamina" | "stats">): number {
  const natural = Math.min(100, Math.max(1, Number(player.stats?.stamina ?? 70)));
  const floor = getStaminaFloor(natural);
  if (natural - floor <= 0) return 0;
  const value = 1 - (Number(player.stamina ?? natural) - floor) / (natural - floor);
  return Math.min(1, Math.max(0, value));
}

/** KH13: on the nearer touchline, level with the slot. */
export function getEntryPoint(slot: Pick<MatchRenderPlayer, "homeX" | "homeY" | "x" | "y">) {
  const homeX = Number(slot.homeX ?? slot.x ?? 50);
  const inset = SUBSTITUTION_BALANCE.entryInset;
  return { x: homeX < 50 ? inset : 100 - inset, y: Number(slot.homeY ?? slot.y ?? 50) };
}

/** KH1–KH6, KH11, KH13, KH14: the bench player as he steps onto the pitch. */
function buildSubstitute(
  incoming: MatchBenchPlayer,
  slot: MatchRenderPlayer,
  entry: { x: number; y: number },
): MatchRenderPlayer {
  const role = slot.role;
  // KH6 (5.10 ST3): the new slot decides whether his style works.
  const activeStyle = incoming.playStyle
    ? resolveActivePlayerStyle({
        playStyle: incoming.playStyle,
        position: role,
        stats: incoming.stats,
      })
    : null;
  return {
    userPlayerId: incoming.userPlayerId,
    playerId: incoming.playerId,
    teamId: slot.teamId,
    side: slot.side,
    role,
    displayRole: slot.displayRole,
    name: incoming.name,
    shortName: shortenName(incoming.name),
    slug: incoming.slug,
    aiProfile: applyPlayerStyleTendencies(incoming.aiProfile, activeStyle),
    stats: incoming.stats,
    ...(incoming.feet ? { feet: incoming.feet } : {}),
    ...(activeStyle
      ? { playStyle: activeStyle.style, playStyleStrength: activeStyle.strength }
      : {}),
    // KH2: the tactics in force, in-match changes included.
    teamTactics: slot.teamTactics,
    defensiveTactics: slot.defensiveTactics,
    skills: incoming.skills,
    skillSlugs: incoming.skillSlugs,
    // KH5.
    skillCharges: normalizeSkillCharges(incoming.skills ?? [], undefined),
    x: entry.x,
    y: entry.y,
    homeX: Number(slot.homeX ?? slot.x),
    homeY: Number(slot.homeY ?? slot.y),
    vx: 0,
    vy: 0,
    // KH4: his own full tank.
    stamina: incoming.stats.stamina,
    card: null,
    tackleState: advanceTackleState(null, 0),
    activeSkill: null,
    hasBall: false,
  };
}

function toDeparted(player: MatchRenderPlayer, frameId: number): MatchDepartedPlayer {
  return {
    userPlayerId: player.userPlayerId,
    playerId: player.playerId,
    name: player.name,
    shortName: player.shortName,
    slug: player.slug,
    role: player.role,
    card: player.card ?? null,
    stamina: player.stamina,
    frameId,
    // Stamped with the clock of the frame by finishSubstitutionFrame.
    offSecond: 0,
  };
}

/**
 * plan.md 1.1, as applySendOffs does for a sent-off defender: the nearest
 * DM / CM drops into the slot a CB / FB left. Other slots stay empty.
 */
function coverVacatedDefender(
  lineup: MatchRenderPlayer[],
  removed: MatchRenderPlayer,
): MatchRenderPlayer[] {
  const role = normalizeRole(removed.role);
  if (role !== "CB" && role !== "FB") return lineup;
  const home = (player: MatchRenderPlayer) => ({
    x: Number(player.homeX ?? player.x),
    y: Number(player.homeY ?? player.y),
  });
  const gap = home(removed);
  const filler = lineup
    .filter((player) => player.card !== "red" && ["DM", "CM"].includes(normalizeRole(player.role)))
    .sort(
      (left, right) =>
        distance(home(left), gap) - distance(home(right), gap) ||
        left.userPlayerId - right.userPlayerId,
    )[0];
  if (!filler) return lineup;
  return lineup.map((player) =>
    player === filler
      ? { ...player, role: removed.role, displayRole: removed.displayRole, homeX: gap.x, homeY: gap.y }
      : player,
  );
}

export type SubstitutionSwap = {
  side: Side;
  offUserPlayerId: number;
  onUserPlayerId: number;
  frameId: number;
  /** TN5: applied in the frame that opens the second half. */
  halfTime: boolean;
  by: MatchSubstitutionRecord["by"];
  /**
   * RV7: the sent-off keeper whose slot the player coming on takes; he leaves
   * the lineup with his red card and the player going off leaves a gap.
   */
  slotOwnerId?: number;
};

/**
 * One player off, one on. The caller has checked the pair; an impossible swap
 * returns the same object. Besides the two players it re-resolves man-marking
 * orders on both sides (KH8, KH9).
 */
export function swapPlayers(
  lineups: MatchSubstitutionLineups,
  swap: SubstitutionSwap,
): MatchSubstitutionLineups {
  const state = lineups.substitutions;
  const sideState = state?.[swap.side];
  if (!state || !sideState) return lineups;
  const own = swap.side === "home" ? lineups.homeLineup : lineups.awayLineup;
  const off = own.find((player) => player.userPlayerId === swap.offUserPlayerId);
  const incoming = sideState.bench.find((player) => player.userPlayerId === swap.onUserPlayerId);
  const slotOwner =
    swap.slotOwnerId == null
      ? off
      : own.find((player) => player.userPlayerId === swap.slotOwnerId);
  if (!off || !incoming || !slotOwner) return lineups;

  const isKeeperChange = slotOwner !== off;
  // RV7: the referee waits for the new keeper, who starts on his line.
  const entry = isKeeperChange
    ? { x: Number(slotOwner.homeX ?? slotOwner.x), y: Number(slotOwner.homeY ?? slotOwner.y) }
    : getEntryPoint(slotOwner);
  const substitute = buildSubstitute(incoming, slotOwner, entry);
  const withoutOff = own.flatMap((player) => {
    if (player === slotOwner) return [substitute];
    if (player === off) return [];
    return [player];
  });
  // RV7: the player who made way leaves a gap; a defender's is covered as after a red card.
  const nextOwn = isKeeperChange ? coverVacatedDefender(withoutOff, off) : withoutOff;

  const sameWindow = isSameWindow(sideState, swap.frameId);
  const subWindowsUsed =
    swap.halfTime || sameWindow ? sideState.subWindowsUsed : sideState.subWindowsUsed + 1;
  const record: MatchSubstitutionRecord = {
    frameId: swap.frameId,
    // Stamped with the clock of the frame by finishSubstitutionFrame.
    minute: 0,
    second: 0,
    offId: off.userPlayerId,
    onId: substitute.userPlayerId,
    onName: substitute.name,
    role: substitute.role,
    window: swap.halfTime ? null : subWindowsUsed,
    by: swap.by,
    exit: { fromX: off.x, fromY: off.y, toX: off.x < 50 ? 0 : 100, toY: off.y },
    entry,
  };
  const nextSide: MatchSubstitutionSide = {
    ...sideState,
    subsUsed: sideState.subsUsed + 1,
    subWindowsUsed,
    lastWindowFrameId: swap.halfTime ? sideState.lastWindowFrameId : swap.frameId,
    bench: sideState.bench.filter((player) => player !== incoming),
    off: [...sideState.off, toDeparted(off, swap.frameId)],
    made: [...sideState.made, record],
  };

  let next: MatchSubstitutionLineups = {
    ...lineups,
    ...(swap.side === "home" ? { homeLineup: nextOwn } : { awayLineup: nextOwn }),
    substitutions: { ...state, [swap.side]: nextSide },
  };
  // KH7 / KH8: his own stored instructions, kept where they work at the slot
  // (PI7), with his man order resolved against the opponents on the pitch.
  if (incoming.instructions) {
    next = {
      ...next,
      ...applyPlayerInstructionsOrder(next, swap.side, {
        userPlayerId: substitute.userPlayerId,
        instructions: incoming.instructions,
      }),
    };
  }
  // KH9: opponents who were told to mark the player going off look again.
  const otherSide: Side = swap.side === "home" ? "away" : "home";
  const markers = (otherSide === "home" ? next.homeLineup : next.awayLineup).filter(
    (player) =>
      player.card !== "red" &&
      player.instructions?.marking === "man" &&
      player.markTargetId === off.userPlayerId,
  );
  markers.forEach((marker) => {
    next = {
      ...next,
      ...applyPlayerInstructionsOrder(next, otherSide, {
        userPlayerId: marker.userPlayerId,
        instructions: marker.instructions ?? null,
      }),
    };
  });
  return next;
}

// ─── The coach's order (LA) ──────────────────────────────────────────────────

export type SubstitutionOrder =
  | { offUserPlayerId: number; onUserPlayerId: number }
  | { assistant: boolean };

export function isAssistantOrder(payload: SubstitutionOrder): payload is { assistant: boolean } {
  return typeof (payload as { assistant?: unknown })?.assistant === "boolean";
}

/** LA: a clean payload, or null when it is neither a pair nor the assistant switch. */
export function normalizeSubstitutionOrder(payload: unknown): SubstitutionOrder | null {
  if (!payload || typeof payload !== "object") return null;
  const value = payload as Record<string, unknown>;
  if (typeof value.assistant === "boolean") return { assistant: value.assistant };
  const offUserPlayerId = Number(value.offUserPlayerId);
  const onUserPlayerId = Number(value.onUserPlayerId);
  if (
    !Number.isInteger(offUserPlayerId) ||
    !Number.isInteger(onUserPlayerId) ||
    offUserPlayerId <= 0 ||
    onUserPlayerId <= 0 ||
    offUserPlayerId === onUserPlayerId
  ) {
    return null;
  }
  return { offUserPlayerId, onUserPlayerId };
}

/**
 * TN9: a coach's order at the moment it is applied. A pair that is no longer
 * possible changes nothing and comes back with the reason.
 */
export function applySubstitutionOrder(
  lineups: MatchSubstitutionLineups,
  order: { side: Side; payload: SubstitutionOrder; frameId: number; halfTime?: boolean },
): { lineups: MatchSubstitutionLineups; rejection: SubstitutionRejection | null } {
  const state = lineups.substitutions;
  const sideState = state?.[order.side];
  if (!state || !sideState) return { lineups, rejection: rejectSubstitution("no_bench") };
  if (isAssistantOrder(order.payload)) {
    // LA5: the assistant takes over (or gives back) this side's substitutions.
    return {
      lineups: {
        ...lineups,
        substitutions: {
          ...state,
          [order.side]: {
            ...sideState,
            auto: order.payload.assistant,
            assistant: order.payload.assistant,
          },
        },
      },
      rejection: null,
    };
  }
  const rejection = checkSubstitutionPair({
    lineup: order.side === "home" ? lineups.homeLineup : lineups.awayLineup,
    side: sideState,
    offUserPlayerId: order.payload.offUserPlayerId,
    onUserPlayerId: order.payload.onUserPlayerId,
  });
  if (rejection) return { lineups, rejection };
  const halfTime = Boolean(order.halfTime);
  if (
    !halfTime &&
    !isSameWindow(sideState, order.frameId) &&
    sideState.subWindowsUsed >= sideState.subWindowsAllowed
  ) {
    return { lineups, rejection: rejectSubstitution("no_windows_left") };
  }
  return {
    lineups: swapPlayers(lineups, {
      side: order.side,
      offUserPlayerId: order.payload.offUserPlayerId,
      onUserPlayerId: order.payload.onUserPlayerId,
      frameId: order.frameId,
      halfTime,
      by: "coach",
    }),
    rejection: null,
  };
}

// ─── The sent-off goalkeeper (RV7) ───────────────────────────────────────────

/**
 * RV7: a side whose goalkeeper was just shown a red card brings on the bench
 * keeper at once when it still has a substitution, a stoppage (or it is
 * half-time) and a keeper on the bench. Who makes way is a weighted draw.
 */
export function applyEmergencyKeeper(
  lineups: MatchSubstitutionLineups,
  input: { side: Side; frameId: number; halfTime: boolean; actionTick: number },
): MatchSubstitutionLineups {
  const sideState = lineups.substitutions?.[input.side];
  if (!sideState) return lineups;
  const own = input.side === "home" ? lineups.homeLineup : lineups.awayLineup;
  const sentOffKeeper = own.find(
    (player) => player.card === "red" && toMatchRole(player.role) === "GK",
  );
  if (!sentOffKeeper) return lineups;
  if (sideState.subsUsed >= sideState.subsAllowed) return lineups;
  if (
    !input.halfTime &&
    !isSameWindow(sideState, input.frameId) &&
    sideState.subWindowsUsed >= sideState.subWindowsAllowed
  ) {
    return lineups;
  }
  const keeper = sideState.bench
    .filter(isKeeperCard)
    .map((player) => ({ player, ovr: getRosterOvr(player, "GK") }))
    .sort((left, right) => right.ovr - left.ovr || left.player.userPlayerId - right.player.userPlayerId)[0]
    ?.player;
  if (!keeper) return lineups;

  const balance = SUBSTITUTION_BALANCE.keeperSacrifice;
  const candidates = own
    .filter((player) => player.card !== "red" && toMatchRole(player.role) !== "GK")
    .map((player) => ({
      player,
      weight:
        balance.weights[toMatchRole(player.role)] *
        (1 + balance.fatigue * getFatigue(player)) *
        (player.card === "yellow" ? balance.yellow : 1),
    }));
  const total = candidates.reduce((sum, item) => sum + item.weight, 0);
  if (!candidates.length || total <= 0) return lineups;
  const random = createDeterministicSkillRandom(input.actionTick + 613, sentOffKeeper.userPlayerId);
  let roll = random() * total;
  const sacrificed =
    candidates.find((item) => {
      roll -= item.weight;
      return roll <= 0;
    }) ?? candidates[candidates.length - 1];

  return swapPlayers(lineups, {
    side: input.side,
    offUserPlayerId: sacrificed.player.userPlayerId,
    onUserPlayerId: keeper.userPlayerId,
    frameId: input.frameId,
    halfTime: input.halfTime,
    by: "keeper",
    slotOwnerId: sentOffKeeper.userPlayerId,
  });
}

// ─── What clients and the end of the match read (TH6, NR3) ───────────────────

export type ClientBenchPlayer = {
  userPlayerId: number;
  playerId: number;
  name: string;
  shortName: string;
  slug: string | null;
  position: string;
  positions: SimulationRosterPlayer["positions"];
  ovr: number;
  stamina: number;
};

export type ClientMatchSubstitutionSide = Omit<MatchSubstitutionSide, "bench"> & {
  bench: ClientBenchPlayer[];
};

export type ClientMatchSubstitutions = {
  home: ClientMatchSubstitutionSide;
  away: ClientMatchSubstitutionSide;
};

/** TH6: the bench without ratings, AI profile, skills or stored instructions. */
export function toClientSubstitutions(
  state: MatchSubstitutions | null | undefined,
): ClientMatchSubstitutions | null {
  if (!state?.home || !state?.away) return null;
  const toSide = (side: MatchSubstitutionSide): ClientMatchSubstitutionSide => ({
    ...side,
    bench: (side.bench ?? []).map((player) => ({
      userPlayerId: player.userPlayerId,
      playerId: player.playerId,
      name: player.name,
      shortName: shortenName(player.name),
      slug: player.slug,
      position: getPrimaryPosition(player),
      positions: player.positions,
      ovr: Math.round(getRosterOvr(player)),
      stamina: player.stats.stamina,
    })),
  });
  return { home: toSide(state.home), away: toSide(state.away) };
}

/**
 * NR3: seconds on the pitch (the match clock, `snapshot.second`) for everybody
 * who played, from the final (or any) snapshot: starters from 0, substitutes
 * from the second they came on, until they went off or the snapshot's clock.
 * A sent-off player is not in the map: he is in neither list (the engine does
 * not record the second of a red card). Added time counts for nobody: the clock
 * is read up to 90:00 (logic.md 25.43), so a whole match is ninety minutes.
 */
export function getSecondsPlayed(snapshot: MatchSnapshot): Map<number, number> {
  const seconds = new Map<number, number>();
  const upToFullTime = (second: number) => Math.min(MATCH_CLOCK_SECONDS, Number(second ?? 0));
  const end = upToFullTime(snapshot.second);
  (["home", "away"] as const).forEach((side) => {
    const state = snapshot.substitutions?.[side];
    const cameOn = new Map<number, number>();
    const wentOff = new Map<number, number>();
    (state?.made ?? []).forEach((record) => {
      // In added time of the first half the clock stands at 45:00 as well: the
      // second half starts from there.
      const second =
        record.minute <= 45
          ? Math.min(MATCH_CLOCK_SECONDS / 2, upToFullTime(record.second))
          : upToFullTime(record.second);
      cameOn.set(record.onId, second);
      wentOff.set(record.offId, second);
    });
    const players = side === "home" ? snapshot.homePlayers : snapshot.awayPlayers;
    const ids = new Set<number>([
      ...players.map((player) => player.userPlayerId),
      ...(state?.off ?? []).map((player) => player.userPlayerId),
    ]);
    ids.forEach((id) => {
      const from = cameOn.get(id) ?? 0;
      const to = wentOff.get(id) ?? end;
      seconds.set(id, Math.max(0, to - from));
    });
  });
  return seconds;
}

/**
 * NR3: the same in minutes of the match (0–90). The match clock is shorter
 * than ninety real minutes, so its seconds are scaled as the displayed clock is.
 */
export function getMinutesPlayed(snapshot: MatchSnapshot): Map<number, number> {
  const minutes = new Map<number, number>();
  getSecondsPlayed(snapshot).forEach((seconds, id) =>
    minutes.set(id, getDisplayMatchClockSecond(seconds) / 60),
  );
  return minutes;
}
