import { Injectable } from "@nestjs/common";
import { TeamEntity } from "./entities/team.entity";
import { Repository } from "typeorm/repository/Repository.js";
import { InjectRepository } from "@nestjs/typeorm/dist/common/typeorm.decorators";
import { ETeamType } from "./enums/team-type.enum";
import { TeamFormationEntity } from "./entities/team-formatition.entity";
import { UserPlayerEntity } from "../player/entities/player-user.entity";
import { PlayerEntity } from "../player/entities/player-admin.entity";
import { In, IsNull, Not } from "typeorm";
import type { TeamTactics } from "./team-tactics";
import type { TeamKits } from "./team-kit.util";
import type { MatchAppearanceSide } from "./match-appearance.util";
import { toShirtNumberPlayer } from "../player/shirt-number.util";

/** A JSON column arrives parsed or as text, depending on the driver. */
function readJsonColumn(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

@Injectable()
export class TeamRepository {
  constructor(
    @InjectRepository(TeamEntity)
    private readonly repository: Repository<TeamEntity>,

    @InjectRepository(TeamFormationEntity)
    private readonly teamFormationRepository: Repository<TeamFormationEntity>,

    @InjectRepository(UserPlayerEntity)
    private readonly userPlayerRepository: Repository<UserPlayerEntity>,
  ) {}

  async getListTeamByUserId(userId: number): Promise<TeamEntity[]> {
    return await this.repository.find({ where: { userId: userId } });
  }

  async create(data: Partial<TeamEntity>): Promise<TeamEntity> {
    const newTeam = this.repository.create(data);
    return this.repository.save(newTeam);
  }

  async getById(id: number): Promise<TeamEntity | null> {
    return this.repository.findOne({ where: { id } });
  }

  async getByIdWithFormations(id: number): Promise<TeamEntity | null> {
    return this.repository.findOne({
      where: { id },
      relations: { teamFormations: true },
      order: { teamFormations: { id: "ASC" } },
    });
  }

  /** logic.md 6.5: name and identity of the template players, to keep one version per squad. */
  async getPlayerIdentities(
    playerIds: number[],
  ): Promise<Array<Pick<PlayerEntity, "id" | "name" | "identityKey">>> {
    if (!playerIds.length) {
      return [];
    }
    return this.userPlayerRepository.manager.getRepository(PlayerEntity).find({
      where: { id: In(playerIds) },
      select: { id: true, name: true, identityKey: true },
    });
  }

  async getUserPlayersByIds(userId: number, userPlayerIds: number[]): Promise<UserPlayerEntity[]> {
    if (!userPlayerIds.length) {
      return [];
    }

    return this.userPlayerRepository
      .createQueryBuilder("userPlayer")
      .where("userPlayer.user_id = :userId", { userId })
      .andWhere("userPlayer.id IN (:...userPlayerIds)", { userPlayerIds })
      .getMany();
  }

  async saveTactics(
    teamId: number,
    data: Partial<
      Pick<
        TeamEntity,
        | "formation"
        | "passRatio"
        | "shotRatio"
        | "pressure"
        | "playerInstructions"
        | "benchPlayerIds"
        | keyof TeamTactics
      >
    >,
    lineup?: Array<{
      slotId: string;
      position: string;
      userPlayerId: number;
      x?: number | null;
      y?: number | null;
    }>,
  ): Promise<void> {
    await this.repository.manager.transaction(async (manager) => {
      await manager.update(TeamEntity, { id: teamId }, data);
      if (!lineup) {
        return;
      }
      await manager.delete(TeamFormationEntity, { teamId });

      if (!lineup.length) {
        return;
      }

      const rows = lineup.map((item) =>
        manager.create(TeamFormationEntity, {
          teamId,
          userPlayerId: item.userPlayerId,
          position: {
            slotId: item.slotId,
            position: item.position,
            x: item.x,
            y: item.y,
          },
        }),
      );
      await manager.save(TeamFormationEntity, rows);
    });
  }

  /** logic.md 7.8 PI8: every player the user owns; instructions of anyone else are dropped on save. */
  async getUserPlayerIds(userId: number): Promise<number[]> {
    const players = await this.userPlayerRepository.find({
      where: { userId },
      select: { id: true },
      order: { id: "ASC" },
    });
    return players.map((player) => Number(player.id));
  }

  /** logic.md 7.8 PI10: the players of the stored starting XI. */
  async getLineupUserPlayerIds(teamId: number): Promise<number[]> {
    const slots = await this.teamFormationRepository.find({
      where: { teamId },
      select: { id: true, userPlayerId: true },
      order: { id: "ASC" },
    });
    return slots.map((slot) => Number(slot.userPlayerId));
  }

  /** logic.md 1.10 LB1: every club of a player with its saved XI, the cards in it and their templates. */
  async getLeaderboardSources(): Promise<{
    teams: TeamEntity[];
    owned: UserPlayerEntity[];
    templates: PlayerEntity[];
  }> {
    const teams = await this.repository.find({
      where: { type: ETeamType.USER, userId: Not(IsNull()) },
      relations: { teamFormations: true },
      order: { id: "ASC", teamFormations: { id: "ASC" } },
    });
    const ownedIds = teams.flatMap((team) =>
      (team.teamFormations ?? []).map((slot) => Number(slot.userPlayerId)),
    );
    const owned = ownedIds.length
      ? await this.userPlayerRepository.find({ where: { id: In(ownedIds) } })
      : [];
    const templateIds = [...new Set(owned.map((item) => Number(item.playerId)))];
    const templates = templateIds.length
      ? await this.userPlayerRepository.manager
          .getRepository(PlayerEntity)
          .find({ where: { id: In(templateIds) } })
      : [];
    return { teams, owned, templates };
  }

  /** logic.md 6.6 KT4: the checked kits of a team. */
  /**
   * logic.md 6.6 KT6, SN7: both sides of one match, to dress them. Only the
   * two team ids and the two stored lineups are read from the match row
   * (never the snapshot, the timeline or the replay log). null: no such match.
   */
  async getMatchSides(
    matchId: number,
  ): Promise<{ home: MatchAppearanceSide; away: MatchAppearanceSide } | null> {
    const rows: Array<Record<string, unknown>> = await this.repository.manager.query(
      "SELECT home_team_id AS homeTeamId, away_team_id AS awayTeamId, home_lineup AS homeLineup, away_lineup AS awayLineup, home_bench AS homeBench, away_bench AS awayBench FROM matches WHERE id = ? LIMIT 1",
      [matchId],
    );
    const match = rows?.[0];
    if (!match) {
      return null;
    }
    const readSide = async (
      teamIdValue: unknown,
      lineup: unknown,
      bench: unknown,
    ): Promise<MatchAppearanceSide> => {
      const teamId = Number(teamIdValue);
      const team = Number.isInteger(teamId) && teamId > 0 ? await this.getById(teamId) : null;
      // A generated opponent has no owner and no stored players: its lineup is numbered on the fly.
      const squad = team?.userId
        ? await this.userPlayerRepository.find({
            where: { userId: team.userId },
            select: { id: true, positions: true, shirtNumber: true },
            order: { id: "ASC" },
          })
        : [];
      return {
        team,
        lineup: readJsonColumn(lineup),
        // logic.md 7.9 GD8: a substitute has his number before he comes on.
        bench: readJsonColumn(bench),
        squad: squad.map(toShirtNumberPlayer),
      };
    };
    return {
      home: await readSide(match.homeTeamId, match.homeLineup, match.homeBench),
      away: await readSide(match.awayTeamId, match.awayLineup, match.awayBench),
    };
  }

  async saveKits(teamId: number, kits: TeamKits): Promise<void> {
    await this.repository.update({ id: teamId }, { kits });
  }

  async updateTeamTactics(
    teamId: number,
    data: Pick<TeamEntity, keyof TeamTactics | "passRatio" | "shotRatio" | "pressure">,
  ): Promise<void> {
    await this.repository.update({ id: teamId }, data);
  }

  async getBotTeams(limit = 10, excludeTeamId?: number): Promise<TeamEntity[]> {
    return this.repository
      .find({
        where: {
          type: ETeamType.BOT,
          ...(excludeTeamId ? { id: undefined } : {}),
        },
        order: { id: "ASC" },
        take: limit + (excludeTeamId ? 1 : 0),
      })
      .then((teams) =>
        excludeTeamId ? teams.filter((team) => team.id !== excludeTeamId).slice(0, limit) : teams,
      );
  }
}
