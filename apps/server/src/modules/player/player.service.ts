import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { IPlayerService } from "./interfaces/player-service.interface";
import { PlayerRepository } from "./player.repository";
import { AuthUser } from "../auth/types";
import { getPlayerSkillSlug } from "./enum/player-skill.enum";
import { PlayerEntity } from "./entities/player-admin.entity";
import { UserPlayerEntity, type PlayerMatchTotals } from "./entities/player-user.entity";
import {
  resolveAttackAwareness,
  resolveAggression,
  resolveDefenseAwareness,
  resolveDefensiveEngagement,
  resolveSetPieceTaking,
  resolveHeading,
  resolveJumping,
  resolveAge,
  resolveKickingPower,
  resolvePreferredFoot,
  resolveWeakFoot,
  WEAK_FOOT_LEVEL_NAMES,
} from "./player-stats.util";
import {
  describeUpgrade,
  getGrowthOwner,
  getOwnedBaseStats,
  getOwnedStats,
  type UpgradeStat,
} from "./player-owned-stats.util";
import { resolveIdentityKey } from "./player-identity.util";
import { getTemplatePlayStyleFields } from "./player-template-style";
import type { PlayerStyleKey } from "./player-style.util";
import {
  assignStarterLineup,
  pickStarterSquad,
  type StarterCandidate,
  type StarterPick,
} from "../team/starter-squad";
import { STARTER_SQUAD_CONFIG } from "../team/starter-squad.config";
import {
  autoSpendStatPoints,
  getLevelProgress,
  PLAYER_PROGRESS_BALANCE,
  spendStatPoints,
  type GrowthStatKey,
  type StatSpendProblem,
} from "./player-progress.util";
import {
  assignMissingShirtNumbers,
  normalizeShirtNumber,
  planShirtNumberChange,
  resolveShirtNumbers,
  SHIRT_NUMBER_RULE_MESSAGE,
  toShirtNumberPlayer,
  type ShirtNumberPlayer,
} from "./shirt-number.util";

/** logic.md 6.6 SN6: what a change of shirt number answers. */
export type ShirtNumberChangeResponse = {
  userPlayerId: number;
  shirtNumber: number | null;
  /** The player who held the number and got another one (null: the number was free). */
  swappedWith: { userPlayerId: number; name: string; shirtNumber: number | null } | null;
};

const STAT_SPEND_MESSAGES: Record<StatSpendProblem, string> = {
  bad_amount: "Số điểm cộng không hợp lệ.",
  unknown_stat: "Cầu thủ này không nâng được chỉ số đó.",
  stat_full: "Chỉ số này đã nâng hết mức.",
  not_enough_points: "Cầu thủ không đủ điểm tiềm năng.",
};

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
    defensiveEngagement: stats.defensiveEngagement,
    aggression: stats.aggression,
    setPieceTaking: stats.setPieceTaking,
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
  /** logic.md 6.6 SN1: shirt number 1–99, unique in the squad; null only past 99 players. */
  shirtNumber: number | null;
  /** logic.md 22.2 TK6: his totals over the finished matches. */
  matchTotals: PlayerMatchTotals;
  level: number;
  maxLevel: number;
  /** EXP inside the current level (logic.md 5.8). */
  currentExp: number;
  /** EXP the current level needs; 0 at the max level. */
  expToNextLevel: number;
  totalExp: number;
  /** logic.md 5.8 G7: stat points still to spend. */
  currentPoints: number;
  /** G8: the stats those points may go to, the ones his position uses first. */
  upgradeStats: UpgradeStat[];
  /** G9: where the auto spread would put the free points, per engine stat. */
  autoSpread: Partial<Record<string, number>>;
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
  private readonly logger = new Logger(PlayerService.name);

  constructor(private readonly repository: PlayerRepository) {}

  async getMyPlayers(user: AuthUser): Promise<UserPlayerCardResponse[]> {
    const userPlayers = await this.repository.getUserPlayersByUserId(Number(user.id));
    const playerIds = userPlayers.map((item) => item.playerId);
    const userPlayerIds = userPlayers.map((item) => item.id);
    const [players, skills, shirtNumbers] = await Promise.all([
      this.repository.getPlayersByIds(playerIds),
      this.repository.getUserPlayerSkills(userPlayerIds),
      this.fillShirtNumbers(Number(user.id), userPlayers),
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
        return this.toUserPlayerCard(
          item,
          player,
          skillMap.get(String(item.id)) ?? [],
          shirtNumbers.get(Number(item.id)) ?? null,
        );
      })
      .filter((item): item is UserPlayerCardResponse => Boolean(item));
  }

  /** logic.md 5.8 G7–G8: the manager spends stat points on one of his players. */
  async allocateStats(
    user: AuthUser,
    userPlayerIdValue: unknown,
    spend: unknown,
  ): Promise<UserPlayerCardResponse> {
    const userPlayerId = Number(userPlayerIdValue);
    if (!Number.isInteger(userPlayerId) || userPlayerId <= 0) {
      throw new BadRequestException("Mã cầu thủ không hợp lệ.");
    }
    const wanted = spend && typeof spend === "object" && !Array.isArray(spend) ? spend : {};
    await this.repository.changeStatGrowth(Number(user.id), userPlayerId, ([player]) => {
      if (!player) throw new NotFoundException("Không tìm thấy cầu thủ này trong đội của bạn.");
      const owner = getGrowthOwner(player.template, player.owned);
      const spent = spendStatPoints(owner, wanted as Record<string, unknown>);
      if (spent.ok === false) throw new BadRequestException(STAT_SPEND_MESSAGES[spent.reason]);
      return { updates: [{ id: player.owned.id, statGrowth: spent.growth }], result: null };
    });
    const card = (await this.getMyPlayers(user)).find((item) => Number(item.userPlayerId) === userPlayerId);
    if (!card) throw new NotFoundException("Không tìm thấy cầu thủ này trong đội của bạn.");
    return card;
  }

  /** logic.md 5.8 G9: the auto spread of every free point of the squad. */
  async autoAllocateStats(user: AuthUser): Promise<{ players: number; points: number }> {
    return this.repository.changeStatGrowth(Number(user.id), null, (squad) => {
      let points = 0;
      const updates = squad.flatMap(({ owned, template }) => {
        const { growth, gains } = autoSpendStatPoints(getGrowthOwner(template, owned));
        const spent = Object.values(gains).reduce((sum, value) => sum + Number(value), 0);
        points += spent;
        return spent > 0 ? [{ id: owned.id, statGrowth: growth }] : [];
      });
      return { updates, result: { players: updates.length, points } };
    });
  }

  /**
   * logic.md 6.6 SN5: everyone's shirt number. Players who have none (the
   * number could not be written when they joined, or they joined past a
   * route that does not number) get one now, the saved lineup first. A
   * number that cannot be stored never fails the squad list: it is shown
   * and written at the next read.
   */
  private async fillShirtNumbers(
    userId: number,
    userPlayers: Array<Pick<UserPlayerEntity, "id" | "positions" | "shirtNumber">>,
  ): Promise<Map<number, number>> {
    const players = userPlayers.map(toShirtNumberPlayer);
    if (players.every((player) => player.number !== null)) {
      return resolveShirtNumbers(players);
    }
    try {
      const slots = await this.repository.getSavedLineupSlots(userId);
      const byId = new Map(players.map((player) => [player.id, player]));
      slots.forEach((slot, order) => {
        const player = byId.get(slot.userPlayerId);
        if (!player || (player.lineupOrder !== null && player.lineupOrder !== undefined)) return;
        player.lineupOrder = order;
        player.lineupPosition = slot.position;
      });
      await this.repository.saveShirtNumbers(userId, assignMissingShirtNumbers(players));
    } catch (error) {
      this.logger.warn(`Shirt numbers of user ${userId} were not stored: ${(error as Error)?.message}`);
    }
    return resolveShirtNumbers(players);
  }

  /**
   * logic.md 6.6 SN6: the manager gives one of his players a number 1–99. A
   * number that is taken is traded with its holder, and the answer says so.
   */
  async changeShirtNumber(
    user: AuthUser,
    userPlayerIdValue: unknown,
    numberValue: unknown,
  ): Promise<ShirtNumberChangeResponse> {
    const userPlayerId = Number(userPlayerIdValue);
    if (!Number.isInteger(userPlayerId) || userPlayerId <= 0) {
      throw new BadRequestException("Mã cầu thủ không hợp lệ.");
    }
    if (normalizeShirtNumber(numberValue) === null) {
      throw new BadRequestException(SHIRT_NUMBER_RULE_MESSAGE);
    }

    const changed = await this.repository.changeShirtNumbers(Number(user.id), (owned) => {
      const plan = planShirtNumberChange(owned.map(toShirtNumberPlayer), userPlayerId, numberValue);
      if (plan.ok === false) {
        throw plan.reason === "not_owned"
          ? new NotFoundException(plan.message)
          : new BadRequestException(plan.message);
      }
      const numberOf = (id: number) => {
        const update = plan.updates.find((item) => item.id === id);
        return update
          ? update.number
          : normalizeShirtNumber(owned.find((item) => Number(item.id) === id)?.shirtNumber);
      };
      const holder = owned.find((item) => Number(item.id) === plan.swappedWithId);
      return {
        updates: plan.updates,
        result: {
          shirtNumber: numberOf(userPlayerId),
          holder: holder
            ? { userPlayerId: Number(holder.id), playerId: Number(holder.playerId), shirtNumber: numberOf(Number(holder.id)) }
            : null,
        },
      };
    });

    const holderName = changed.holder
      ? (await this.repository.getPlayerNames([changed.holder.playerId])).get(changed.holder.playerId)
      : undefined;
    return {
      userPlayerId,
      shirtNumber: changed.shirtNumber,
      swappedWith: changed.holder
        ? {
            userPlayerId: changed.holder.userPlayerId,
            name: holderName ?? `#${changed.holder.userPlayerId}`,
            shirtNumber: changed.holder.shirtNumber,
          }
        : null,
    };
  }

  /**
   * logic.md 1.9 OB8: the 20 players of the default club the manager chose
   * (starter-squad.config.ts STARTER_CLUBS). Returns the picks with their new user-player ids; throws before inserting
   * anything when the pool is too small.
   */
  async insertStarterSquadToUser(
    user: AuthUser,
    clubSlug: string,
  ): Promise<Array<StarterPick & { userPlayerId: number }>> {
    const pool = await this.repository.getStarterPool(clubSlug, STARTER_SQUAD_CONFIG.seasons);
    const picks = this.pickSquad(pool);
    if (picks.length < 11) {
      throw new BadRequestException("Chưa đủ cầu thủ mẫu để lập đội khởi đầu. Hãy chạy seed dữ liệu cầu thủ.");
    }
    const owned: Array<StarterPick & { userPlayerId: number }> = [];
    for (const pick of picks) {
      const userPlayer = await this.repository.createPlayerUser(user.id, pick.id);
      owned.push({ ...pick, userPlayerId: Number(userPlayer.id) });
    }
    await this.numberStarterSquad(Number(user.id), owned);
    return owned;
  }

  /** logic.md 1.9 OB8: the 20 players of a new team out of a pool of template players. */
  private pickSquad(pool: PlayerEntity[]): StarterPick[] {
    return pickStarterSquad(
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
  }

  /**
   * logic.md 6.6 SN4: a new club's first XI wears 1–11 and its bench starts
   * at 12. The squad was numbered one by one as it was created; here the
   * XI is known, so the whole new squad is numbered again in one go. Numbers
   * of players the manager already owned are left alone.
   */
  private async numberStarterSquad(
    userId: number,
    squad: Array<StarterPick & { userPlayerId: number }>,
  ): Promise<void> {
    try {
      const lineup = assignStarterLineup(squad);
      const fresh = new Map<number, ShirtNumberPlayer>(
        squad.map((pick): [number, ShirtNumberPlayer] => {
          const order = lineup.findIndex((slot) => slot.userPlayerId === pick.userPlayerId);
          return [
            pick.userPlayerId,
            {
              id: pick.userPlayerId,
              position: pick.position,
              number: null,
              lineupOrder: order >= 0 ? order : null,
              lineupPosition: order >= 0 ? lineup[order].position : null,
            },
          ];
        }),
      );
      const others = (await this.repository.getUserPlayersByUserId(userId))
        .map(toShirtNumberPlayer)
        .filter((player) => !fresh.has(player.id));
      const numbers = resolveShirtNumbers([...others, ...fresh.values()]);
      await this.repository.saveShirtNumbers(
        userId,
        [...fresh.keys()].map((id) => ({ id, number: numbers.get(id) ?? null })),
      );
    } catch (error) {
      this.logger.warn(`Starter squad of user ${userId} keeps its first numbers: ${(error as Error)?.message}`);
    }
  }

  async insertPlayerToUserByClubId(user: AuthUser, clubId: number): Promise<void> {
    const listPlayerByClub = await this.repository.getListPlayerByClubId(clubId);

    if (listPlayerByClub.length === 0) {
      throw new BadRequestException("No players found for the specified club");
    }

    // logic.md 1.9 OB8: this older route gives a default club too, never one of the strong BOT clubs.
    const picks = this.pickSquad(listPlayerByClub);
    if (picks.length < 11) {
      throw new BadRequestException("CLB này không phải đội khởi đầu. Hãy chọn một trong 20 đội mặc định.");
    }
    for (const pick of picks) {
      await this.repository.createPlayerUser(user.id, pick.id);
    }
  }

  private toUserPlayerCard(
    userPlayer: UserPlayerEntity,
    player: PlayerEntity,
    skills: Array<{ skill: number }>,
    shirtNumber: number | null = null,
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
      defensiveEngagement: resolveDefensiveEngagement(player, player.positions?.[0]?.position),
      aggression: resolveAggression(player, player.positions?.[0]?.position),
      setPieceTaking: resolveSetPieceTaking(player),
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
      defensiveEngagement: userPlayer.bonusDefense,
      aggression: userPlayer.bonusDefense,
      setPieceTaking: userPlayer.bonusPass,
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
    const upgrade = describeUpgrade(player, userPlayer);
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
      // logic.md 6.6 SN1.
      shirtNumber,
      matchTotals: {
        matches: Number(userPlayer.matches ?? 0),
        goals: Number(userPlayer.goals ?? 0),
        assists: Number(userPlayer.assists ?? 0),
        passes: Number(userPlayer.passes ?? 0),
        passesCompleted: Number(userPlayer.passesCompleted ?? 0),
        dribbles: Number(userPlayer.dribbles ?? 0),
      },
      // The applied level (growth given), never below what the EXP reached.
      level: Math.max(1, Number(userPlayer.level ?? 1)),
      maxLevel: PLAYER_PROGRESS_BALANCE.maxLevel,
      currentExp: progress.expInLevel,
      expToNextLevel: progress.expToNextLevel,
      totalExp: progress.totalExp,
      currentPoints: upgrade.points,
      upgradeStats: upgrade.upgradeStats,
      autoSpread: upgrade.autoSpread,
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
