import { Injectable } from "@nestjs/common";
import { Repository } from "typeorm/repository/Repository.js";
import { InjectRepository } from "@nestjs/typeorm/dist/common/typeorm.decorators";
import { CampainEntity } from "./entities/campain.entity";
import { CampainMatchEntity } from "./entities/campain-match.entity";
import { ECampainType } from "./enum/campain-type.enum";
import { In, Not } from "typeorm";
import { TeamEntity } from "../team/entities/team.entity";
import { ETeamType } from "../team/enums/team-type.enum";
import { ETeamFormation } from "../team/enums/team-formation.enum";
import { CountryEntity } from "../reference/entities/country.entity";
import { PlayerEntity } from "../player/entities/player-admin.entity";
import { GeneratedTeamEntity, type GeneratedTeamSpec } from "./entities/generated-team.entity";
import type { CampainMode } from "./entities/campain.entity";
import { buildGeneratedTeamTemplate } from "./generated-team.util";
import { getDefaultTeamKits } from "../team/team-kit.util";

/** Level given to a played stage that left story.md (far past every real stage). */
const ORPHAN_STAGE_LEVEL = 100_000;

@Injectable()
export class CampainRepository {
  constructor(
    @InjectRepository(CampainEntity)
    private readonly repository: Repository<CampainEntity>,

    @InjectRepository(CampainMatchEntity)
    private readonly campainMatchRepository: Repository<CampainMatchEntity>,

    @InjectRepository(TeamEntity)
    private readonly teamRepository: Repository<TeamEntity>,

    @InjectRepository(GeneratedTeamEntity)
    private readonly generatedTeamRepository: Repository<GeneratedTeamEntity>,

    @InjectRepository(CountryEntity)
    private readonly countryRepository: Repository<CountryEntity>,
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

  /** The old 10-stage campaign only (logic.md 1.7 T7: tour / story have their own lists). */
  async getListCampainByTeamId(teamId: number) {
    return this.campainWithMatches()
      .where("campain.teamId = :teamId", { teamId })
      .andWhere("campain.mode = :mode", { mode: "normal" })
      .orderBy("campain.id", "ASC")
      .addOrderBy("campainMatch.level", "ASC")
      .getMany();
  }

  /** logic.md 1.7 / 1.8: a team's tour countries or story chapters with their stages. */
  async getModeCampains(teamId: number, mode: CampainMode): Promise<CampainEntity[]> {
    return this.campainWithMatches()
      .where("campain.teamId = :teamId", { teamId })
      .andWhere("campain.mode = :mode", { mode })
      .orderBy("campain.id", "ASC")
      .addOrderBy("campainMatch.level", "ASC")
      .getMany();
  }

  async findTeamById(teamId: number): Promise<TeamEntity | null> {
    return this.teamRepository.findOne({ where: { id: teamId } });
  }

  /** logic.md 1.8 S12: template players named as story stars, with their skills. */
  async findPlayersByNames(names: string[]): Promise<PlayerEntity[]> {
    if (!names.length) return [];
    return this.teamRepository.manager
      .getRepository(PlayerEntity)
      .find({ where: { name: In(names) }, relations: { skills: true } });
  }

  async findCountriesBySlugs(slugs: string[]): Promise<CountryEntity[]> {
    if (!slugs.length) return [];
    return this.countryRepository.find({ where: { slug: In(slugs) } });
  }

  async findGeneratedTeams(keys: string[]): Promise<GeneratedTeamEntity[]> {
    if (!keys.length) return [];
    return this.generatedTeamRepository.find({ where: { key: In(keys) } });
  }

  /**
   * logic.md 1.7 T5: the BOT `teams` row and `generated_teams` row of a
   * generated opponent. Shared by every user; created once, updated when a
   * story stage's spec changes or the team is renamed (logic.md 29.1 EN10).
   * Safe when two requests race (unique key).
   */
  async ensureGeneratedTeam(input: {
    key: string;
    kind: "tour" | "story" | "league";
    name: string;
    countryId: number | null;
    imgUrl: string | null;
    seed: number;
    spec: GeneratedTeamSpec;
  }): Promise<GeneratedTeamEntity> {
    const existing = await this.generatedTeamRepository.findOne({ where: { key: input.key } });
    const template = buildGeneratedTeamTemplate({ seed: input.seed, spec: input.spec });
    const teamFields = {
      teamName: input.name,
      imgUrl: input.imgUrl,
      formation: template.formation ?? ETeamFormation.F442,
      passRatio: template.passRatio,
      shotRatio: template.shotRatio,
      pressure: template.pressure,
      mentality: template.mentality,
      defensiveWidth: template.defensiveWidth,
      defensiveDepth: template.defensiveDepth,
      buildUpPlay: template.buildUpPlay,
      chanceCreation: template.chanceCreation,
      attackingWidth: template.attackingWidth,
      playersInBox: template.playersInBox,
      corners: template.corners,
      freeKicks: template.freeKicks,
      // logic.md 1.7 T8: the coach's play style from the seed (NULL on old specs).
      playStyle: input.spec.coachStyle ?? null,
    } satisfies Partial<TeamEntity>;

    if (existing) {
      const changed =
        existing.strength !== input.spec.strength ||
        existing.seed !== input.seed ||
        JSON.stringify(existing.spec ?? null) !== JSON.stringify(input.spec);
      if (changed) {
        await this.generatedTeamRepository.update(existing.id, {
          strength: input.spec.strength,
          seed: input.seed,
          spec: input.spec,
          countryId: input.countryId,
        });
        await this.teamRepository.update(existing.teamId, teamFields);
        return Object.assign(existing, {
          strength: input.spec.strength,
          seed: input.seed,
          spec: input.spec,
          countryId: input.countryId,
        });
      }
      // logic.md 29.1 EN10: a rename alone leaves the spec as it was (a tour team,
      // a story stage without `sao` stars), so the stored name is brought in line
      // on its own. One UPDATE that matches no row when the name is already right.
      await this.teamRepository.update(
        { id: existing.teamId, teamName: Not(input.name) },
        { teamName: input.name },
      );
      return existing;
    }

    try {
      return await this.generatedTeamRepository.manager.transaction(async (manager) => {
        const team = await manager.save(
          manager.create(TeamEntity, {
            ...teamFields,
            // logic.md 6.6 KT9: written once; a later spec change keeps the kits.
            kits: getDefaultTeamKits({ teamName: input.name, imgUrl: input.imgUrl }),
            type: ETeamType.BOT,
            userId: null as unknown as number,
          }),
        );
        return manager.save(
          manager.create(GeneratedTeamEntity, {
            key: input.key,
            teamId: team.id,
            kind: input.kind,
            countryId: input.countryId,
            strength: input.spec.strength,
            seed: input.seed,
            spec: input.spec,
          }),
        );
      });
    } catch (error) {
      if ((error as { code?: string }).code !== "ER_DUP_ENTRY") throw error;
      const raced = await this.generatedTeamRepository.findOne({ where: { key: input.key } });
      if (!raced) throw error;
      return raced;
    }
  }

  /**
   * logic.md 1.7 T7 / 1.8 S9: the campaign of one tour country or story chapter
   * for a team, with its stages. Idempotent; missing stages are added and the
   * stages nobody has played yet follow the current spec (order, reward, opponent).
   */
  async ensureModeCampain(input: {
    teamId: number;
    mode: Exclude<CampainMode, "normal">;
    countryId: number | null;
    chapterKey: string | null;
    stages: Array<{ level: number; competitorId: number; reward: number; stageKey: string }>;
  }): Promise<CampainEntity> {
    const where =
      input.mode === "tour"
        ? { teamId: input.teamId, mode: input.mode, countryId: input.countryId }
        : { teamId: input.teamId, mode: input.mode, chapterKey: input.chapterKey };
    let campain = await this.repository.findOne({ where });
    if (!campain) {
      campain = await this.repository.save(
        this.repository.create({
          teamId: input.teamId,
          type: ECampainType.NORMAL,
          mode: input.mode,
          countryId: input.countryId,
          chapterKey: input.chapterKey,
          level: 1,
        }),
      );
    }

    const existing = await this.campainMatchRepository
      .createQueryBuilder("campainMatch")
      .leftJoin("campainMatch.match", "match")
      .addSelect(["match.id"])
      .where("campainMatch.campain_id = :campainId", { campainId: campain.id })
      .getMany();
    const byKey = new Map(existing.map((item) => [item.stageKey ?? "", item]));
    const toCreate: CampainMatchEntity[] = [];
    for (const stage of input.stages) {
      const current = byKey.get(stage.stageKey);
      if (!current) {
        toCreate.push(
          this.campainMatchRepository.create({
            campainId: campain.id,
            level: stage.level,
            competitorId: stage.competitorId,
            matchReward: stage.reward,
            stageKey: stage.stageKey,
          }),
        );
        continue;
      }
      const played = Boolean(current.match?.id);
      const update: Partial<CampainMatchEntity> = {};
      if (current.level !== stage.level) update.level = stage.level;
      if (!played && current.matchReward !== stage.reward) update.matchReward = stage.reward;
      if (!played && current.competitorId !== stage.competitorId) update.competitorId = stage.competitorId;
      if (Object.keys(update).length) await this.campainMatchRepository.update(current.id, update);
    }
    // A stage removed from story.md must not keep its level: an unplayed one is
    // deleted, a played one (it has a match) is moved past every real stage.
    const wanted = new Set(input.stages.map((stage) => stage.stageKey));
    for (const orphan of existing.filter((item) => !wanted.has(item.stageKey ?? ""))) {
      if (!orphan.match?.id) await this.campainMatchRepository.delete(orphan.id);
      else if (orphan.level < ORPHAN_STAGE_LEVEL) {
        await this.campainMatchRepository.update(orphan.id, { level: ORPHAN_STAGE_LEVEL + orphan.id });
      }
    }
    if (toCreate.length) await this.campainMatchRepository.save(toCreate);
    return campain;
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
      // Tour and story campaigns share type NORMAL; only the old campaign counts here.
      .andWhere("campain.mode = :mode", { mode: "normal" })
      .getOne();
  }
}
