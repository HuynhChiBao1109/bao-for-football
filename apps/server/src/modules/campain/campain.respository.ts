import { Injectable } from "@nestjs/common";
import { Repository } from "typeorm/repository/Repository.js";
import { InjectRepository } from "@nestjs/typeorm/dist/common/typeorm.decorators";
import { CampainEntity } from "./entities/campain.entity";
import { CampainMatchEntity } from "./entities/campain-match.entity";
import { ECampainType } from "./enum/campain-type.enum";
import { TeamEntity } from "../team/entities/team.entity";
import { ETeamType } from "../team/enums/team-type.enum";

@Injectable()
export class CampainRepository {
  constructor(
    @InjectRepository(CampainEntity)
    private readonly repository: Repository<CampainEntity>,

    @InjectRepository(CampainMatchEntity)
    private readonly campainMatchRepository: Repository<CampainMatchEntity>,

    @InjectRepository(TeamEntity)
    private readonly teamRepository: Repository<TeamEntity>,
  ) {}

  /**
   * Campaigns with their matches, but only the match columns the campaign
   * screens use. Loading the whole match (timeline, snapshot, replay log,
   * lineups: several MB of JSON) made MySQL fail the ORDER BY with "Out of
   * sort memory".
   */
  private campainWithMatches() {
    return this.repository
      .createQueryBuilder("campain")
      .leftJoinAndSelect("campain.campainMatches", "campainMatch")
      .leftJoinAndSelect("campainMatch.competitor", "competitor")
      .leftJoin("campainMatch.match", "match")
      .addSelect([
        "match.id",
        "match.campainId",
        "match.status",
        "match.homeTeamId",
        "match.awayTeamId",
        "match.homeScore",
        "match.awayScore",
        "match.currentMinute",
        "match.startedAt",
        "match.endedAt",
      ]);
  }

  async getListCampainByTeamId(teamId: number) {
    return this.campainWithMatches()
      .where("campain.teamId = :teamId", { teamId })
      .orderBy("campain.id", "ASC")
      .addOrderBy("campainMatch.level", "ASC")
      .getMany();
  }

  async createCompainNormal(teamId: number): Promise<CampainMatchEntity[]> {
    const createCampain = this.repository.create({
      teamId,
      type: ECampainType.NORMAL,
      level: 1,
    });
    const newCampain = await this.repository.save(createCampain);

    const botTeams = await this.teamRepository.find({
      where: {
        type: ETeamType.BOT,
      },
      order: { id: "ASC" },
      take: 10,
    });

    const filteredBotTeams = botTeams.filter((team) => team.id !== teamId);

    if (!filteredBotTeams.length) {
      return [];
    }

    const listCampainMatch: CampainMatchEntity[] = [];

    for (let i = 1; i <= 10; i++) {
      const campainMatch = new CampainMatchEntity();
      campainMatch.campainId = newCampain.id;
      campainMatch.level = i;
      const competitorTeam = filteredBotTeams[(i - 1) % filteredBotTeams.length];
      campainMatch.competitorId = competitorTeam.id;
      campainMatch.matchReward = 1000 * 1000 * i;
      listCampainMatch.push(campainMatch);
    }

    await this.campainMatchRepository.save(listCampainMatch);

    return listCampainMatch;
  }

  async getCompainByTeamAndType(teamId: number, type: ECampainType): Promise<CampainEntity> {
    return this.campainWithMatches()
      .where("campain.teamId = :teamId", { teamId })
      .andWhere("campain.type = :type", { type })
      .getOne();
  }
}
