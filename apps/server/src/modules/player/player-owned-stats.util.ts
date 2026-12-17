import type { PlayerEntity } from "./entities/player-admin.entity";
import type { UserPlayerEntity } from "./entities/player-user.entity";
import {
  resolveAttackAwareness,
  resolveDefenseAwareness,
  resolveHeading,
  resolveJumping,
  resolveKickingPower,
} from "./player-stats.util";
import { applyGrowth, type GrowthStatKey } from "./player-progress.util";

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
  return {
    lowPass: player.lowPass + pass,
    loftedPass: player.loftedPass + pass,
    vision: player.vision + pass,
    finish: player.finish + attack,
    heading: resolveHeading(player) + attack,
    kickingPower: resolveKickingPower(player) + attack,
    attackAwareness: resolveAttackAwareness(player) + attack,
    defenseAwareness: resolveDefenseAwareness(player) + defense,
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
