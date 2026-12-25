import { BadRequestException, Injectable } from "@nestjs/common";
import { EntityManager, In, Repository } from "typeorm";
import { InjectRepository } from "@nestjs/typeorm";
import { PlayerEntity } from "./entities/player-admin.entity";
import { UserPlayerEntity, UserPlayerSkillEntity } from "./entities/player-user.entity";
import { TeamEntity } from "../team/entities/team.entity";
import { TeamFormationEntity } from "../team/entities/team-formatition.entity";
import type { ShirtNumberUpdate } from "./shirt-number.util";

/** A number that is being traded is cleared first: (owner, number) is unique. */
async function writeShirtNumbers(
  manager: Pick<EntityManager, "update">,
  userId: number,
  updates: readonly ShirtNumberUpdate[],
): Promise<void> {
  if (!updates.length) return;
  await manager.update(
    UserPlayerEntity,
    { id: In(updates.map((update) => update.id)), userId },
    { shirtNumber: null },
  );
  for (const update of updates) {
    if (update.number === null) continue;
    await manager.update(UserPlayerEntity, { id: update.id, userId }, { shirtNumber: update.number });
  }
}

@Injectable()
export class PlayerRepository {
  constructor(
    @InjectRepository(PlayerEntity)
    private readonly playerRepository: Repository<PlayerEntity>,

    @InjectRepository(UserPlayerEntity)
    private readonly userPlayerRepository: Repository<UserPlayerEntity>,

    @InjectRepository(UserPlayerSkillEntity)
    private readonly userPlayerSkillRepository: Repository<UserPlayerSkillEntity>,
  ) {}

  /** logic.md 1.9 OB8: the template players of one default club, the starter squad's pool. */
  async getStarterPool(clubSlug: string, seasons: readonly string[]): Promise<PlayerEntity[]> {
    return this.playerRepository.find({
      where: { club: { slug: clubSlug }, season: In([...seasons]) as never },
      order: { id: "ASC" },
    });
  }

  async getListPlayerByClubId(clubId: number): Promise<PlayerEntity[]> {
    return await this.playerRepository.find({
      where: { clubId },
    });
  }

  async getPlayerById(playerId: number): Promise<PlayerEntity> {
    return await this.playerRepository.findOne({
      where: { id: playerId },
      relations: {
        skills: true,
      },
    });
  }

  async getUserPlayersByUserId(userId: number): Promise<UserPlayerEntity[]> {
    return this.userPlayerRepository.find({
      where: { userId },
      order: { id: "ASC" },
    });
  }

  async getPlayersByIds(playerIds: number[]): Promise<PlayerEntity[]> {
    if (!playerIds.length) {
      return [];
    }

    return this.playerRepository
      .createQueryBuilder("player")
      .leftJoinAndSelect("player.skills", "skills")
      .where("player.id IN (:...playerIds)", { playerIds })
      .getMany();
  }

  async getUserPlayerSkills(userPlayerIds: number[]): Promise<UserPlayerSkillEntity[]> {
    if (!userPlayerIds.length) {
      return [];
    }

    return this.userPlayerSkillRepository
      .createQueryBuilder("skill")
      .where("skill.user_player_id IN (:...userPlayerIds)", { userPlayerIds })
      .getMany();
  }

  /** logic.md 6.6 SN5: the owner's saved lineup slots, in slot order (the first team first). */
  async getSavedLineupSlots(
    userId: number,
  ): Promise<Array<{ userPlayerId: number; position: string | null }>> {
    const manager = this.userPlayerRepository.manager;
    const teams = await manager.find(TeamEntity, { where: { userId }, select: { id: true } });
    if (!teams.length) {
      return [];
    }
    const slots = await manager.find(TeamFormationEntity, {
      where: { teamId: In(teams.map((team) => team.id)) },
      order: { teamId: "ASC", id: "ASC" },
    });
    return slots.map((slot) => ({
      userPlayerId: Number(slot.userPlayerId),
      position: slot.position?.position ? String(slot.position.position) : null,
    }));
  }

  /** logic.md 6.6 SN5: numbers for players who had none. */
  async saveShirtNumbers(userId: number, updates: readonly ShirtNumberUpdate[]): Promise<void> {
    if (!updates.length) return;
    await this.userPlayerRepository.manager.transaction((manager) =>
      writeShirtNumbers(manager, userId, updates),
    );
  }

  /**
   * logic.md 6.6 SN6: one change of number. The owner's squad is locked while
   * `plan` decides, so two changes at once cannot hand out the same number.
   * `plan` may throw: nothing is written then.
   */
  async changeShirtNumbers<T>(
    userId: number,
    plan: (players: UserPlayerEntity[]) => { updates: ShirtNumberUpdate[]; result: T },
  ): Promise<T> {
    return this.userPlayerRepository.manager.transaction(async (manager) => {
      const players = await manager.find(UserPlayerEntity, {
        where: { userId },
        order: { id: "ASC" },
        lock: { mode: "pessimistic_write" },
      });
      const { updates, result } = plan(players);
      await writeShirtNumbers(manager, userId, updates);
      return result;
    });
  }

  /**
   * logic.md 5.8 G7: spends stat points. The owner's players (one of them, or
   * all) are locked while `plan` decides, so a point is never spent twice.
   * `plan` may throw: nothing is written then.
   */
  async changeStatGrowth<T>(
    userId: number,
    userPlayerId: number | null,
    plan: (
      players: Array<{ owned: UserPlayerEntity; template: PlayerEntity }>,
    ) => { updates: Array<Pick<UserPlayerEntity, "id" | "statGrowth">>; result: T },
  ): Promise<T> {
    return this.userPlayerRepository.manager.transaction(async (manager) => {
      const owned = await manager.find(UserPlayerEntity, {
        where: userPlayerId == null ? { userId } : { userId, id: userPlayerId },
        order: { id: "ASC" },
        lock: { mode: "pessimistic_write" },
      });
      const templates = new Map(
        (owned.length
          ? await manager.find(PlayerEntity, { where: { id: In(owned.map((item) => item.playerId)) } })
          : []
        ).map((item) => [Number(item.id), item]),
      );
      const { updates, result } = plan(
        owned.flatMap((item) => {
          const template = templates.get(Number(item.playerId));
          return template ? [{ owned: item, template }] : [];
        }),
      );
      for (const update of updates) {
        await manager.update(UserPlayerEntity, { id: update.id, userId }, { statGrowth: update.statGrowth });
      }
      return result;
    });
  }

  async getPlayerNames(playerIds: number[]): Promise<Map<number, string>> {
    if (!playerIds.length) {
      return new Map();
    }
    const players = await this.playerRepository.find({
      where: { id: In(playerIds) },
      select: { id: true, name: true },
    });
    return new Map(players.map((player) => [Number(player.id), player.name]));
  }

  async createPlayerUser(userId: number, playerId: number): Promise<UserPlayerEntity> {
    const player = await this.getPlayerById(playerId);
    if (!player) {
      throw new BadRequestException("Player not found");
    }

    // insert player to user
    const userPlayer = this.userPlayerRepository.create({
      userId,
      playerId,
      exp: 0,
      bonusAttack: 0,
      bonusDefense: 0,
      bonusAgility: 0,
      bonusPass: 0,
      bonusGoalkeeping: 0,
      positions: player.positions,
    });

    const newUserPlayer = await this.userPlayerRepository.save(userPlayer);

    const playerSkills = player.skills;
    for (const skill of playerSkills) {
      const userPlayerSkill = this.userPlayerSkillRepository.create({
        userPlayerId: newUserPlayer.id,
        skill: skill.skill,
      });
      await this.userPlayerSkillRepository.save(userPlayerSkill);
    }

    return newUserPlayer;
  }
}
