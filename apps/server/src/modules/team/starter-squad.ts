import { computeOvr, type GrowthStats } from "../player/player-progress.util";
import { deriveIdentityKey } from "../player/player-identity.util";
import { STARTER_LINEUP, STARTER_SQUAD_CONFIG } from "./starter-squad.config";

/**
 * logic.md 1.9 OB8: picks the starter squad from the template players.
 * Pure: the same pool always gives the same squad (closest to the target OVR
 * first, then the lowest id), one card per footballer (logic.md 6.5).
 */
export type StarterCandidate = {
  id: number;
  name: string;
  identityKey?: string | null;
  season?: string | null;
  clubId?: number | null;
  positions?: Array<{ position?: string | null }> | null;
} & Record<string, unknown>;

export type StarterPick = { id: number; name: string; position: string; overall: number };

type Config = {
  targetOverall: number;
  minOverall: number;
  maxOverall: number;
  seasons: readonly string[];
  slots: ReadonlyArray<{ position: string; count: number }>;
  fallbacks: Record<string, readonly string[]>;
};

function mainPosition(player: StarterCandidate) {
  return String(player.positions?.[0]?.position ?? "").toUpperCase();
}

export function pickStarterSquad(
  pool: StarterCandidate[],
  config: Config = STARTER_SQUAD_CONFIG,
): StarterPick[] {
  const seasons = new Set(config.seasons.map((season) => season.toLowerCase()));
  const eligible = pool
    .filter(
      (player) =>
        player.clubId !== null &&
        player.clubId !== undefined &&
        seasons.has(String(player.season ?? "normal").toLowerCase()) &&
        mainPosition(player),
    )
    .map((player) => {
      const position = mainPosition(player);
      const overall = Math.round(computeOvr(player as GrowthStats, position));
      return {
        player,
        position,
        overall,
        identity: player.identityKey || deriveIdentityKey(player.name),
        inWindow: overall >= config.minOverall && overall <= config.maxOverall,
        gap: Math.abs(overall - config.targetOverall),
      };
    })
    .sort(
      (a, b) =>
        Number(b.inWindow) - Number(a.inWindow) || a.gap - b.gap || a.player.id - b.player.id,
    );

  const usedIds = new Set<number>();
  const usedIdentities = new Set<string>();
  const picks: StarterPick[] = [];

  const take = (position: string, count: number, slotPosition: string) => {
    let taken = 0;
    for (const item of eligible) {
      if (taken >= count) break;
      if (item.position !== position) continue;
      if (usedIds.has(item.player.id) || usedIdentities.has(item.identity)) continue;
      usedIds.add(item.player.id);
      usedIdentities.add(item.identity);
      picks.push({
        id: item.player.id,
        name: item.player.name,
        position: slotPosition,
        overall: item.overall,
      });
      taken += 1;
    }
    return taken;
  };

  for (const slot of config.slots) {
    let missing = slot.count - take(slot.position, slot.count, slot.position);
    for (const fallback of config.fallbacks[slot.position] ?? []) {
      if (missing <= 0) break;
      missing -= take(fallback, missing, slot.position);
    }
  }

  return picks;
}

export type StarterLineupItem = {
  slotId: string;
  position: string;
  userPlayerId: number;
  x: number;
  y: number;
};

/**
 * OB8: the XI saved with a new team. Each slot takes the first unused squad
 * player whose position it accepts (squad order = closest to the target OVR).
 */
export function assignStarterLineup(
  squad: Array<{ position: string; userPlayerId: number }>,
  lineup: {
    slots: ReadonlyArray<{
      slotId: string;
      position: string;
      x: number;
      y: number;
      accepts: readonly string[];
    }>;
  } = STARTER_LINEUP,
): StarterLineupItem[] {
  const used = new Set<number>();
  const items: StarterLineupItem[] = [];
  for (const slot of lineup.slots) {
    for (const wanted of slot.accepts) {
      const player = squad.find((item) => item.position === wanted && !used.has(item.userPlayerId));
      if (!player) continue;
      used.add(player.userPlayerId);
      items.push({
        slotId: slot.slotId,
        position: slot.position,
        userPlayerId: player.userPlayerId,
        x: slot.x,
        y: slot.y,
      });
      break;
    }
  }
  return items;
}
