import { EMatchEvent } from "./enums";
import type { MatchRenderPlayer, MatchSnapshot } from "./match-simulation.util";
import { toClientSubstitutions, type ClientMatchSubstitutions } from "./match-substitution.util";

/**
 * Snapshots sent to clients (socket packets and GET /matches/:id).
 *
 * Engine snapshots carry AI debug data the web client never reads: tactical
 * decision logs and, per player, AI profile, raw stats, tactics, intents, run
 * timing, defensive assignments, offside debug and tackle state. That is
 * ~70 % of each ~86 KB snapshot. Clients get a copy without them; the engine
 * and Redis keep the full snapshot, so the simulation is unaffected.
 *
 * Set MATCH_SNAPSHOT_DEBUG=true to send full snapshots (debug overlays).
 */

/**
 * logic.md 7.8 IA: a coach's orders for one player (his instructions, the
 * profile he had before them, the opponent his man order resolved to). The
 * other side must never read them, so no response carries them on a player;
 * the coach reads his own side from `instructions` of GET /matches/:id.
 */
const COACH_ONLY_PLAYER_FIELDS = [
  "instructions",
  "aiProfileBase",
  "markTargetId",
] as const satisfies readonly (keyof MatchRenderPlayer)[];

const SERVER_ONLY_PLAYER_FIELDS = [
  ...COACH_ONLY_PLAYER_FIELDS,
  "aiProfile",
  "stats",
  "teamTactics",
  "defensiveTactics",
  "attackingIntent",
  "runTiming",
  "defensiveAssignment",
  "offside",
  "tackleState",
] as const satisfies readonly (keyof MatchRenderPlayer)[];

const SERVER_ONLY_SNAPSHOT_FIELDS = [
  "tactical",
  "assuredRoll",
  "setPieceRoutine",
  "teamMemory",
  "advantage",
  // logic.md 7.10: a coach's shout and formation change; he reads his own from `coach`.
  "coachOrders",
] as const satisfies readonly (keyof MatchSnapshot)[];

export type ClientMatchPlayer = Omit<MatchRenderPlayer, (typeof SERVER_ONLY_PLAYER_FIELDS)[number]>;

export type ClientMatchSnapshot = Omit<
  MatchSnapshot,
  (typeof SERVER_ONLY_SNAPSHOT_FIELDS)[number] | "homePlayers" | "awayPlayers" | "substitutions"
> & {
  homePlayers: ClientMatchPlayer[];
  awayPlayers: ClientMatchPlayer[];
  /** logic.md 7.9 TH6: the benches without ratings, AI profile, skills or stored instructions. */
  substitutions?: ClientMatchSubstitutions;
  highlight: MatchSnapshot["highlight"] & { shotStyle?: ClientShotStyle };
};

/** logic.md 21.4 TD14: how a shot was struck, for the app's wind-up and label. */
export type ClientShotStyle = NonNullable<
  NonNullable<NonNullable<MatchSnapshot["tactical"]>["attackingDecision"]>["shotStyle"]
>;

const SHOT_FRAME_EVENTS: ReadonlySet<EMatchEvent | null> = new Set([
  EMatchEvent.SHOOT,
  EMatchEvent.GOAL,
  EMatchEvent.GOALKEEPER_SAVE,
  EMatchEvent.BLOCK,
]);

/**
 * TD14: the kind of shot the man of this frame has just struck, read from the
 * decision that is otherwise not sent. Only on the shot's own frame, so it
 * tells nobody what is coming; undefined for any other frame.
 */
export function getClientShotStyle(snapshot: MatchSnapshot): ClientShotStyle | undefined {
  const decision = snapshot.tactical?.attackingDecision;
  if (!decision || decision.kind !== "shoot" || !SHOT_FRAME_EVENTS.has(snapshot.highlight?.event)) {
    return undefined;
  }
  return decision.actorPlayerId === snapshot.highlight.actorPlayerId
    ? decision.shotStyle
    : undefined;
}

export function isMatchSnapshotDebugEnabled() {
  return process.env.MATCH_SNAPSHOT_DEBUG === "true";
}

function omit<T extends object>(value: T, keys: readonly string[]): T {
  const copy = { ...value } as Record<string, unknown>;
  keys.forEach((key) => delete copy[key]);
  return copy as T;
}

export function toClientMatchPlayer<T extends object>(player: T): T {
  if (!player || typeof player !== "object" || isMatchSnapshotDebugEnabled()) return player;
  return omit(player, SERVER_ONLY_PLAYER_FIELDS);
}

export function toClientMatchLineup<T extends object>(
  lineup: readonly T[] | null | undefined,
): T[] {
  return (lineup ?? []).map((player) => toClientMatchPlayer(player));
}

/**
 * A response that sends its lineups whole (campaign start, reset, a stored
 * match): the same payload with only the coach's orders taken off the
 * players. A player without orders stays the same object.
 */
export function withoutCoachOrders<T extends { homeLineup?: unknown; awayLineup?: unknown }>(
  payload: T,
): T {
  if (!payload || isMatchSnapshotDebugEnabled()) return payload;
  const strip = (lineup: unknown) =>
    Array.isArray(lineup)
      ? lineup.map((player) =>
          player &&
          typeof player === "object" &&
          COACH_ONLY_PLAYER_FIELDS.some((key) => key in player)
            ? omit(player as object, COACH_ONLY_PLAYER_FIELDS)
            : player,
        )
      : lineup;
  return Object.assign(payload, {
    homeLineup: strip(payload.homeLineup),
    awayLineup: strip(payload.awayLineup),
    // logic.md 7.9 TH6: a stored bench (card data, the coach's orders) never goes out as it is.
    ...("homeBench" in payload ? { homeBench: undefined } : {}),
    ...("awayBench" in payload ? { awayBench: undefined } : {}),
  });
}

/**
 * logic.md 22.2 TK7: a finished match as it is stored: the final frame with its
 * statistics, without the AI's working data, which nothing reads any more. The
 * benches stay whole: `toClientSubstitutions` rates them when they are sent.
 */
export function toStoredMatchSnapshot(snapshot: MatchSnapshot): MatchSnapshot {
  if (isMatchSnapshotDebugEnabled()) return snapshot;
  const copy = omit(snapshot, SERVER_ONLY_SNAPSHOT_FIELDS);
  copy.homePlayers = toClientMatchLineup(snapshot.homePlayers);
  copy.awayPlayers = toClientMatchLineup(snapshot.awayPlayers);
  if (snapshot.matchStats) copy.matchStats = omit(snapshot.matchStats, ["passTrail"]);
  return copy;
}

/** Does not add keys that the source snapshot lacks. */
export function toClientMatchSnapshot<T extends MatchSnapshot | null | undefined>(
  snapshot: T,
): T | ClientMatchSnapshot {
  if (!snapshot || isMatchSnapshotDebugEnabled()) return snapshot;
  const copy = omit(snapshot, SERVER_ONLY_SNAPSHOT_FIELDS) as unknown as Record<string, unknown>;
  if (Array.isArray(snapshot.homePlayers))
    copy.homePlayers = toClientMatchLineup(snapshot.homePlayers);
  if (Array.isArray(snapshot.awayPlayers))
    copy.awayPlayers = toClientMatchLineup(snapshot.awayPlayers);
  // logic.md 22.2: the count of each player is for the totals at the end.
  if (snapshot.matchStats) copy.matchStats = omit(snapshot.matchStats, ["players", "passTrail"]);
  // logic.md 25.39 OF1 / OF2: an offside decided at the pass is not announced
  // before the touch. Clients get the pass frame without it.
  if (snapshot.ball?.loose?.offside) {
    const { offside: _pendingOffside, ...loose } = snapshot.ball.loose;
    copy.ball = { ...snapshot.ball, loose };
  }
  const shotStyle = getClientShotStyle(snapshot);
  if (shotStyle) copy.highlight = { ...snapshot.highlight, shotStyle };
  // logic.md 7.9 TH6: a bench player's card data and stored orders stay on the server.
  if (snapshot.substitutions) {
    const substitutions = toClientSubstitutions(snapshot.substitutions);
    if (substitutions) copy.substitutions = substitutions;
    else delete copy.substitutions;
  }
  return copy as unknown as ClientMatchSnapshot;
}
