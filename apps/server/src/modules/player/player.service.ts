import { BadRequestException, Injectable } from "@nestjs/common";
import { IPlayerService } from "./interfaces/player-service.interface";
import { PlayerRepository } from "./player.repository";
import { AuthUser } from "../auth/types";
import { getPlayerSkillSlug } from "./enum/player-skill.enum";
import { PlayerEntity } from "./entities/player-admin.entity";
import { UserPlayerEntity } from "./entities/player-user.entity";
import {
  resolveAttackAwareness,
  resolveDefenseAwareness,
  resolveHeading,
  resolveJumping,
  resolveAge,
  resolveKickingPower,
  resolvePreferredFoot,
  resolveWeakFoot,
  WEAK_FOOT_LEVEL_NAMES,
} from "./player-stats.util";
import { getOwnedBaseStats, getOwnedStats } from "./player-owned-stats.util";
import { resolveIdentityKey } from "./player-identity.util";
import { getTemplatePlayStyleFields } from "./player-template-style";
import type { PlayerStyleKey } from "./player-style.util";
import { pickStarterSquad, type StarterCandidate, type StarterPick } from "../team/starter-squad";
import { STARTER_SQUAD_CONFIG } from "../team/starter-squad.config";
import { getLevelProgress, PLAYER_PROGRESS_BALANCE, type GrowthStatKey } from "./player-progress.util";

/** Card stats from engine stats (logic.md 5.3), used to show the level growth. */
function toCardStats(stats: Record<GrowthStatKey, number>): Record<string, number> {
  return {
    finish: stats.finish,
    heading: stats.heading,
    kickingPower: stats.kickingPower,
    lowPass: stats.lowPass,
    loftedPass: stats.loftedPass,
    vision: stats.vision,
    jumping: stats.jumping,
    attackingAwareness: stats.attackAwareness,
    defensiveAwareness: stats.defenseAwareness,
    duels: (stats.tackle + stats.balance) / 2,
    pace: stats.speed,
    stamina: stats.stamina,
    balance: stats.balance,
    technique: (stats.dribbling + stats.vision) / 2,
    determination: (stats.stamina + stats.balance) / 2,
    strength: stats.balance,
    standingTackle: stats.tackle,
    slidingTackle: stats.tackle,
    dribbling: stats.dribbling,
    curve: (stats.finish + stats.loftedPass) / 2,
    gkParrying: stats.gkKeeping,
    gkReflex: stats.gkReflex,
    gkReach: stats.gkReach,
  };
}

export type UserPlayerCardResponse = {
  userPlayerId: number;
  templateId: number;
  name: string;
  /** logic.md 6.5: the footballer behind the card. */
  identityKey: string;
  season?: string;
  /** logic.md 25.38: strong foot and the weak-foot level 1–5 with its name. */
  preferredFoot: "left" | "right";
  weakFoot: number;
  weakFootName: string;
  /** logic.md 5.0: display only. */
  age: number;
  /**
   * logic.md 5.10: the card's player style (null = No style) and its
   * "Tiếng Việt · English" name. It only works at the positions of its list (ST3).
   */
  playStyle: PlayerStyleKey | null;
  playStyleName: string | null;
  level: number;
  maxLevel: number;
  /** EXP inside the current level (logic.md 5.8). */
  currentExp: number;
  /** EXP the current level needs; 0 at the max level. */
  expToNextLevel: number;
  totalExp: number;
  currentPoints: number;
  baseStats: Record<string, number>;
  bonusStats: Record<string, number>;
  /** Points gained by levelling up, per card stat. */
  growthStats: Record<string, number>;
  totalStats: Record<string, number>;
  positions: Array<{ position: string; effect: number }>;
  skills: Array<{ id: number; name: string; buffType?: string; buffValue?: number }>;
};

@Injectable()
export class PlayerService implements IPlayerService {
  constructor(private readonly repository: PlayerRepository) {}

  async getMyPlayers(user: AuthUser): Promise<UserPlayerCardResponse[]> {
    const userPlayers = await this.repository.getUserPlayersByUserId(Number(user.id));
    const playerIds = userPlayers.map((item) => item.playerId);
    const userPlayerIds = userPlayers.map((item) => item.id);
    const [players, skills] = await Promise.all([
      this.repository.getPlayersByIds(playerIds),
      this.repository.getUserPlayerSkills(userPlayerIds),
    ]);

    const playerMap = new Map(players.map((item) => [String(item.id), item]));
    const skillMap = new Map<string, typeof skills>(userPlayerIds.map((id) => [String(id), []]));
    skills.forEach((skill) => {
      const key = String(skill.userPlayerId);
      const current = skillMap.get(key) ?? [];
      current.push(skill);
      skillMap.set(key, current);
    });

    return userPlayers
      .map((item) => {
        const player = playerMap.get(String(item.playerId));
        if (!player) return null;
        return this.toUserPlayerCard(item, player, skillMap.get(String(item.id)) ?? []);
      })
      .filter((item): item is UserPlayerCardResponse => Boolean(item));
  }

  /**
   * logic.md 1.9 OB8: the same balanced starter squad for every new team
   * (starter-squad.config.ts), picked from the seeded clubs' template players.
   * Returns the picks with their new user-player ids; throws before inserting
   * anything when the pool is too small.
   */
  async insertStarterSquadToUser(
    user: AuthUser,
  ): Promise<Array<StarterPick & { userPlayerId: number }>> {
    const pool = await this.repository.getStarterPool(STARTER_SQUAD_CONFIG.seasons);
    const picks = pickStarterSquad(
      pool.map((player) =>
        Object.assign(player, {
          heading: resolveHeading(player),
          jumping: resolveJumping(player),
          kickingPower: resolveKickingPower(player),
          attackAwareness: resolveAttackAwareness(player),
          defenseAwareness: resolveDefenseAwareness(player),
        }),
      ) as unknown as StarterCandidate[],
    );
    if (picks.length < 11) {
      throw new BadRequestException("Chưa đủ cầu thủ mẫu để lập đội khởi đầu. Hãy chạy seed dữ liệu cầu thủ.");
    }
    const owned: Array<StarterPick & { userPlayerId: number }> = [];
    for (const pick of picks) {
      const userPlayer = await this.repository.createPlayerUser(user.id, pick.id);
      owned.push({ ...pick, userPlayerId: Number(userPlayer.id) });
    }
    return owned;
  }

  async insertPlayerToUserByClubId(user: AuthUser, clubId: number): Promise<void> {
    const listPlayerByClub = await this.repository.getListPlayerByClubId(clubId);

    if (listPlayerByClub.length === 0) {
      throw new BadRequestException("No players found for the specified club");
    }

    // insert all player to user
    // Assuming you have a method in your repository to handle the insertion
    for (const player of listPlayerByClub) {
      await this.repository.createPlayerUser(user.id, player.id);
    }
  }

  private toUserPlayerCard(
    userPlayer: UserPlayerEntity,
    player: PlayerEntity,
    skills: Array<{ skill: number }>,
  ): UserPlayerCardResponse {
    const baseStats = {
      finish: player.finish,
      heading: resolveHeading(player),
      kickingPower: resolveKickingPower(player),
      lowPass: player.lowPass,
      loftedPass: player.loftedPass,
      vision: player.vision,
      jumping: resolveJumping(player),
      // logic.md 25.27: real stats now (were averages of finish/vision and tackle).
      attackingAwareness: resolveAttackAwareness(player),
      defensiveAwareness: resolveDefenseAwareness(player),
      duels: Math.round((player.tackle + player.balance) / 2),
      pace: player.speed,
      stamina: player.stamina,
      balance: player.balance,
      technique: Math.round((player.dribbling + player.vision) / 2),
      determination: Math.round((player.stamina + player.balance) / 2),
      strength: player.balance,
      standingTackle: player.tackle,
      slidingTackle: player.tackle,
      dribbling: player.dribbling,
      curve: Math.round((player.finish + player.loftedPass) / 2),
      gkParrying: player.gkKeeping,
      gkReflex: player.gkReflex,
      gkReach: player.gkReach,
    };
    const bonusStats = {
      finish: userPlayer.bonusAttack,
      heading: userPlayer.bonusAttack,
      kickingPower: userPlayer.bonusAttack,
      lowPass: userPlayer.bonusPass,
      loftedPass: userPlayer.bonusPass,
      vision: userPlayer.bonusPass,
      jumping: userPlayer.bonusAgility,
      attackingAwareness: userPlayer.bonusAttack,
      defensiveAwareness: userPlayer.bonusDefense,
      duels: userPlayer.bonusDefense,
      pace: userPlayer.bonusAgility,
      stamina: userPlayer.bonusDefense,
      balance: userPlayer.bonusAgility,
      technique: userPlayer.bonusAgility,
      determination: userPlayer.bonusDefense,
      strength: userPlayer.bonusDefense,
      standingTackle: userPlayer.bonusDefense,
      slidingTackle: userPlayer.bonusDefense,
      dribbling: userPlayer.bonusAgility,
      curve: userPlayer.bonusAttack,
      gkParrying: userPlayer.bonusGoalkeeping,
      gkReflex: userPlayer.bonusGoalkeeping,
      gkReach: userPlayer.bonusGoalkeeping,
    };
    // logic.md 5.8: what levelling added, in card stats (derived stats follow their sources).
    const grownCard = toCardStats(getOwnedStats(player, userPlayer));
    const plainCard = toCardStats(getOwnedBaseStats(player, userPlayer));
    const growthStats = Object.fromEntries(
      Object.keys(baseStats).map((key) => [
        key,
        Math.round(Number(grownCard[key] ?? 0) - Number(plainCard[key] ?? 0)),
      ]),
    );
    const totalStats = Object.fromEntries(
      Object.entries(baseStats).map(([key, value]) => [
        key,
        Number(value) +
          Number(bonusStats[key as keyof typeof bonusStats] ?? 0) +
          Number(growthStats[key] ?? 0),
      ]),
    );
    const progress = getLevelProgress(Number(userPlayer.exp ?? 0));
    const weakFoot = resolveWeakFoot(player);

    return {
      userPlayerId: userPlayer.id,
      templateId: player.id,
      name: player.name,
      // logic.md 6.5: versions of one footballer share it (one per matchday squad).
      identityKey: resolveIdentityKey(player),
      season: player.season,
      // logic.md 25.38: the feet the engine uses (stored, or the WF6 fallback).
      preferredFoot: resolvePreferredFoot(player),
      weakFoot,
      weakFootName: WEAK_FOOT_LEVEL_NAMES[weakFoot],
      // logic.md 5.0: display only, never read by the engine, OVR or EXP.
      age: resolveAge(player),
      // logic.md 5.10 ST1/ST4: stored on the template, or derived while NULL.
      ...getTemplatePlayStyleFields(player),
      // The applied level (growth given), never below what the EXP reached.
      level: Math.max(1, Number(userPlayer.level ?? 1)),
      maxLevel: PLAYER_PROGRESS_BALANCE.maxLevel,
      currentExp: progress.expInLevel,
      expToNextLevel: progress.expToNextLevel,
      totalExp: progress.totalExp,
      currentPoints: 0,
      baseStats,
      bonusStats,
      growthStats,
      totalStats,
      positions: (userPlayer.positions ?? player.positions ?? []).map((position) => ({
        position: String(position.position),
        effect: Number(position.rating ?? 1),
      })),
      skills: skills.map((skill) => ({
        id: Number(skill.skill),
        name: getPlayerSkillSlug(skill.skill as never) ?? `skill-${skill.skill}`,
      })),
    };
  }
}
