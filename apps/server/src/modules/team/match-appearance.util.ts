/**
 * logic.md 6.6 KT6–KT7, SN7: what both teams wear in one match.
 *
 * Pure. The client asks for it once per match and maps it by player id; it is
 * never part of the simulation or of a snapshot.
 */
import { numberMatchLineup, type MatchLineupPlayer, type ShirtNumberPlayer } from "../player/shirt-number.util";
import { resolveMatchKits, resolveTeamKits, type KitTeamIdentity, type MatchKits } from "./team-kit.util";

export type MatchAppearanceSide = {
  /** null when the team row is gone: it is dressed like a team without a name. */
  team: (KitTeamIdentity & { kits?: unknown }) | null;
  /** The stored lineup of the match (home_lineup / away_lineup), as it is. */
  lineup: unknown;
  /** logic.md 7.9 GD8: the stored bench (home_bench / away_bench); numbered after the whole lineup. */
  bench?: unknown;
  /** The owner's whole squad with the stored numbers; empty for a generated opponent. */
  squad?: readonly ShirtNumberPlayer[];
};

export type MatchAppearance = {
  matchId: number;
  /** For each side: which kit it wears (home / away / third), the shirt and the goalkeeper shirt. */
  kit: MatchKits;
  /** Shirt number by player id (the id the snapshot uses: userPlayerId). */
  shirtNumbers: { home: Record<string, number>; away: Record<string, number> };
};

/** The players of a stored lineup, with the id and the position the numbering needs. */
export function readMatchLineup(lineup: unknown): MatchLineupPlayer[] {
  if (!Array.isArray(lineup)) return [];
  const players: MatchLineupPlayer[] = [];
  for (const item of lineup) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const id = Number(raw.userPlayerId ?? raw.id ?? raw.playerId);
    if (!Number.isFinite(id)) continue;
    // displayRole is the position (CM); role may be the slot (LCM). A bench
    // player (logic.md 7.9 GD8) has no slot: the first position of his card.
    const cardPosition = Array.isArray(raw.positions)
      ? (raw.positions[0] as { position?: unknown } | undefined)?.position
      : undefined;
    const position = raw.displayRole ?? raw.role ?? raw.position ?? cardPosition;
    players.push({ id, position: typeof position === "string" ? position : null });
  }
  return players;
}

export function buildMatchAppearance(
  matchId: number,
  home: MatchAppearanceSide,
  away: MatchAppearanceSide,
): MatchAppearance {
  return {
    matchId,
    kit: resolveMatchKits(resolveTeamKits(home.team ?? {}), resolveTeamKits(away.team ?? {})),
    shirtNumbers: {
      // logic.md 7.9 GD8: a substitute has his number before he comes on.
      home: numberMatchLineup(
        readMatchLineup(home.lineup),
        home.squad ?? [],
        readMatchLineup(home.bench),
      ),
      away: numberMatchLineup(
        readMatchLineup(away.lineup),
        away.squad ?? [],
        readMatchLineup(away.bench),
      ),
    },
  };
}
