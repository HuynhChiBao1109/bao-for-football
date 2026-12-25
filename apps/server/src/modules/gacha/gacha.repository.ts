import { Injectable } from "@nestjs/common";
import { In, MoreThan, Repository } from "typeorm";
import { InjectRepository } from "@nestjs/typeorm";
import { GachaBannerEntity, GachaLogEntity } from "./entities/gacha.entity";
import { PlayerEntity } from "../player/entities/player-admin.entity";
import { UserPlayerEntity, UserPlayerSkillEntity } from "../player/entities/player-user.entity";
import { TeamEntity } from "../team/entities/team.entity";
import { hasSquadRoom } from "../team/squad-groups";
import { getTemplatePlayStyleFields } from "../player/player-template-style";
import type { PlayerStyleKey } from "../player/player-style.util";

export interface GachaRollResult {
  userId: number;
  bannerCode: string;
  rarity: string;
  season: string;
  isSpecial: boolean;
  isPityTriggered: boolean;
  totalRolls: number;
  rollsSinceLastSpecial: number;
  nextRollGuaranteedHint: boolean;
  playerId: number;
  playerName: string;
  playerImageUrl: string;
  /** logic.md 5.10 ST8: the pulled card's player style (null = No style). */
  playStyle: PlayerStyleKey | null;
  playStyleName: string | null;
  costDeducted: number;
}

@Injectable()
export class GachaRepository {
  private readonly memProgress = new Map<
    string,
    { totalRolls: number; rollsSinceLastSpecial: number }
  >();

  constructor(
    @InjectRepository(GachaLogEntity)
    private readonly gachaLogRepository: Repository<GachaLogEntity>,
    @InjectRepository(GachaBannerEntity)
    private readonly gachaBannerRepository: Repository<GachaBannerEntity>,
    @InjectRepository(PlayerEntity)
    private readonly playerRepository: Repository<PlayerEntity>,
    @InjectRepository(TeamEntity)
    private readonly teamRepository: Repository<TeamEntity>,
  ) {}

  async getActiveBanners() {
    const banners = await this.gachaBannerRepository.find({
      where: {
        status: 1,
        expiredAt: MoreThan(new Date()),
      },
      order: {
        createdAt: "DESC",
        id: "DESC",
      },
    });

    return banners.map((banner) => ({
      id: Number(banner.id),
      bannerCode: banner.bannerCode,
      bannerName: banner.bannerName,
      bannerImageUrl: banner.bannerImageUrl,
      playerId: Number(banner.playerId),
      expiredAt: banner.expiredAt?.toISOString?.() ?? String(banner.expiredAt),
      status: Number(banner.status),
      statusLabel: Number(banner.status) === 1 ? "Active" : "Inactive",
      createdAt: banner.createdAt?.toISOString?.() ?? String(banner.createdAt),
    }));
  }

  async getProgress(userId: number, bannerCode: string) {
    const totalRolls = await this.gachaLogRepository.count({
      where: { userId: String(userId), bannerCode },
    });
    const latest = await this.gachaLogRepository.findOne({
      where: { userId: String(userId), bannerCode },
      order: { id: "DESC" },
    });
    const rollsSinceLastSpecial = Number(latest?.rollsSinceLastSpecial ?? 0);
    return {
      totalRolls,
      rollsSinceLastSpecial,
      rollsSinceSpecial: rollsSinceLastSpecial,
    };
  }

  async roll(
    userId: number,
    bannerCode: string,
    payload: {
      rarity: string;
      isPityTriggered: boolean;
      totalRolls: number;
      rollsSinceLastSpecial: number;
      playerId: number;
      playerName: string;
      playerImageUrl: string;
      costDeducted: number;
    },
  ) {
    const key = `${userId}:${bannerCode}`;
    this.memProgress.set(key, {
      totalRolls: payload.totalRolls,
      rollsSinceLastSpecial: payload.rollsSinceLastSpecial,
    });

    await this.gachaLogRepository.save(
      this.gachaLogRepository.create({
        userId: String(userId),
        bannerCode,
        rarity: payload.rarity,
        isPityTriggered: payload.isPityTriggered,
        totalRolls: payload.totalRolls,
        rollsSinceLastSpecial: payload.rollsSinceLastSpecial,
      }),
    );
  }

  async getBannerPlayers(
    bannerCode: string,
  ): Promise<
    Array<{
      id: number;
      name: string;
      imageUrl: string;
      season: string;
      playStyle: PlayerStyleKey | null;
      playStyleName: string | null;
    }>
  > {
    const banners = await this.gachaBannerRepository.find({
      where: { bannerCode, status: 1, expiredAt: MoreThan(new Date()) },
    });
    if (!banners.length) {
      return [];
    }

    const playerIds = banners.map((banner) => Number(banner.playerId)).filter(Boolean);
    if (!playerIds.length) {
      return [];
    }

    const imageByPlayerId = new Map(
      banners.map((banner) => [Number(banner.playerId), banner.bannerImageUrl]),
    );
    const players = await this.playerRepository.find({
      where: { id: In(playerIds) },
      relations: {
        club: true,
      },
    });

    return players.map((player) => ({
      id: Number(player.id),
      name: player.name,
      season: player.season,
      imageUrl: imageByPlayerId.get(Number(player.id)) || player.club?.imgUrl || "",
      ...getTemplatePlayStyleFields(player),
    }));
  }

  /**
   * One spin's payment and card, together or not at all. The team row is
   * locked, so spins at the same moment can neither overspend the budget nor
   * pass the squad limit (logic.md 6.7 SG5). A refused spin costs nothing.
   */
  async signPlayer(
    userId: number,
    playerId: number,
    cost: number,
  ): Promise<"signed" | "insufficient_budget" | "squad_full"> {
    return this.teamRepository.manager.transaction(async (manager) => {
      const team = await manager.findOne(TeamEntity, {
        where: { userId },
        order: { id: "ASC" },
        lock: { mode: "pessimistic_write" },
      });
      if (!team || Number(team.budget) < cost) return "insufficient_budget";
      if (!hasSquadRoom(await manager.count(UserPlayerEntity, { where: { userId } }))) {
        return "squad_full";
      }
      await manager.decrement(TeamEntity, { id: team.id }, "budget", cost);

      const player = await manager.findOneOrFail(PlayerEntity, {
        where: { id: playerId },
        relations: { skills: true },
      });
      const userPlayer = await manager.save(
        UserPlayerEntity,
        manager.create(UserPlayerEntity, {
          userId,
          playerId,
          exp: 0,
          bonusAttack: 0,
          bonusDefense: 0,
          bonusAgility: 0,
          bonusPass: 0,
          bonusGoalkeeping: 0,
          positions: player.positions ?? [],
        }),
      );
      const skills = player.skills ?? [];
      if (skills.length) {
        await manager.save(
          UserPlayerSkillEntity,
          skills.map((skill) =>
            manager.create(UserPlayerSkillEntity, {
              userPlayerId: userPlayer.id,
              skill: skill.skill,
            }),
          ),
        );
      }
      return "signed";
    });
  }
}
