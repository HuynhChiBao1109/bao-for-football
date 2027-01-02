import type { PlayerEntity } from "./entities/player-admin.entity";
import type { UserPlayerEntity } from "./entities/player-user.entity";
import {
  resolveAggression,
  resolveAttackAwareness,
  resolveDefenseAwareness,
  resolveDefensiveEngagement,
  resolveHeading,
  resolveJumping,
  resolveKickingPower,
  resolveSetPieceTaking,
} from "./player-stats.util";
import {
  applyGrowth,
  autoSpendStatPoints,
  getFreeStatPoints,
  getGrowthSeed,
  getStatGrowthLimits,
  getOvrWeights,
  GROWTH_STAT_KEYS,
  type GrowthStatKey,
} from "./player-progress.util";

type OwnedBonus = Pick<
  UserPlayerEntity,
  "bonusAttack" | "bonusDefense" | "bonusAgility" | "bonusPass" | "bonusGoalkeeping"
>;

/**
 * Engine stats of an owned player before levelling: template (with the derived
 * fallbacks of logic.md 5.0) plus the group bonuses of logic.md 5.2.
 */
export function getOwnedBaseStats(
  player: PlayerEntity,
  owned: OwnedBonus,
): Record<GrowthStatKey, number> {
  const attack = Number(owned.bonusAttack ?? 0);
  const defense = Number(owned.bonusDefense ?? 0);
  const agility = Number(owned.bonusAgility ?? 0);
  const pass = Number(owned.bonusPass ?? 0);
  const keeping = Number(owned.bonusGoalkeeping ?? 0);
  const position = player.positions?.[0]?.position;
  return {
    lowPass: player.lowPass + pass,
    loftedPass: player.loftedPass + pass,
    vision: player.vision + pass,
    finish: player.finish + attack,
    heading: resolveHeading(player) + attack,
    kickingPower: resolveKickingPower(player) + attack,
    attackAwareness: resolveAttackAwareness(player) + attack,
    defenseAwareness: resolveDefenseAwareness(player) + defense,
    defensiveEngagement: resolveDefensiveEngagement(player, position) + defense,
    aggression: resolveAggression(player, position) + defense,
    setPieceTaking: resolveSetPieceTaking(player) + pass,
    jumping: resolveJumping(player) + agility,
    tackle: player.tackle + defense,
    balance: player.balance + agility,
    dribbling: player.dribbling + agility,
    acceleration: player.acceleration + agility,
    speed: player.speed + agility,
    stamina: player.stamina + defense,
    gkKeeping: player.gkKeeping + keeping,
    gkReflex: player.gkReflex + keeping,
    gkDiving: player.gkDiving + keeping,
    gkReach: player.gkReach + keeping,
  };
}

/** logic.md 5.8: the stats the match and the card use: base + level growth (max 99). */
export function getOwnedStats(
  player: PlayerEntity,
  owned: OwnedBonus & Pick<UserPlayerEntity, "statGrowth">,
): Record<GrowthStatKey, number> {
  return applyGrowth(getOwnedBaseStats(player, owned), owned.statGrowth ?? null);
}

/** The primary position the OVR and the growth plan use (logic.md 5.8 G1). */
export function getOwnedPrimaryPosition(
  player: Pick<PlayerEntity, "positions">,
  owned: Pick<UserPlayerEntity, "positions">,
): string | null {
  const positions = owned.positions?.length ? owned.positions : (player.positions ?? []);
  return positions[0]?.position ? String(positions[0].position) : null;
}

type OwnedProgress = OwnedBonus & Pick<UserPlayerEntity, "id" | "level" | "statGrowth" | "positions">;

/** What the stat-point rules (logic.md 5.8 G4–G9) need to know about an owned player. */
export function getGrowthOwner(player: PlayerEntity, owned: OwnedProgress) {
  return {
    base: getOwnedBaseStats(player, owned),
    position: getOwnedPrimaryPosition(player, owned),
    level: Math.max(1, Number(owned.level ?? 1)),
    growth: owned.statGrowth ?? null,
    seed: getGrowthSeed(Number(owned.id)),
  };
}

export type UpgradeStat = {
  key: GrowthStatKey;
  value: number;
  /** Points already in it. */
  added: number;
  /** Points it can still take (G8). */
  room: number;
  /** The OVR of his position counts it. */
  main: boolean;
};

/** logic.md 5.8 G7–G9: free points, every stat he may raise (main ones first) and the auto spread. */
export function describeUpgrade(player: PlayerEntity, owned: OwnedProgress) {
  const owner = getGrowthOwner(player, owned);
  const limits = getStatGrowthLimits(owner);
  const weights = getOvrWeights(owner.position);
  const stats = applyGrowth(owner.base as Record<GrowthStatKey, number>, owner.growth);
  const upgradeStats: UpgradeStat[] = GROWTH_STAT_KEYS.filter((key) => limits[key] != null)
    .map((key) => ({
      key,
      value: Number(stats[key]),
      added: Number(owner.growth?.[key] ?? 0),
      room: Math.max(0, Number(limits[key]) - Number(owner.growth?.[key] ?? 0)),
      main: Number(weights[key] ?? 0) > 0,
    }))
    .sort((left, right) => Number(weights[right.key] ?? 0) - Number(weights[left.key] ?? 0));
  const points = getFreeStatPoints(owner);
  return { points, upgradeStats, autoSpread: points > 0 ? autoSpendStatPoints(owner).gains : {} };
}
