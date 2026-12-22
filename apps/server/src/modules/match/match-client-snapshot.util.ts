import type { MatchRenderPlayer, MatchSnapshot } from "./match-simulation.util";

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

const SERVER_ONLY_PLAYER_FIELDS = [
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
] as const satisfies readonly (keyof MatchSnapshot)[];

export type ClientMatchPlayer = Omit<MatchRenderPlayer, (typeof SERVER_ONLY_PLAYER_FIELDS)[number]>;

export type ClientMatchSnapshot = Omit<
  MatchSnapshot,
  (typeof SERVER_ONLY_SNAPSHOT_FIELDS)[number] | "homePlayers" | "awayPlayers"
> & {
  homePlayers: ClientMatchPlayer[];
  awayPlayers: ClientMatchPlayer[];
};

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
  // logic.md 25.39 OF1 / OF2: an offside decided at the pass is not announced
  // before the touch. Clients get the pass frame without it.
  if (snapshot.ball?.loose?.offside) {
    const { offside: _pendingOffside, ...loose } = snapshot.ball.loose;
    copy.ball = { ...snapshot.ball, loose };
  }
  return copy as unknown as ClientMatchSnapshot;
}
