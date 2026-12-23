import { Injectable } from "@nestjs/common";
import { EntityManager, In, Repository } from "typeorm";
import { InjectRepository } from "@nestjs/typeorm";
import { MatchEntity } from "./entities/match.entity";
import { CampainMatchEntity } from "../campain/entities/campain-match.entity";
import { MatchEventEntity } from "./entities/match-event.entity";
import { MatchPlayerStatsEntity } from "./entities/match-player-stats.entity";
import { MatchExpAwardEntity } from "./entities/match-exp-award.entity";
import { TeamEntity } from "../team/entities/team.entity";
import { TeamFormationEntity } from "../team/entities/team-formatition.entity";
import { UserPlayerEntity, UserPlayerSkillEntity } from "../player/entities/player-user.entity";
import { PlayerEntity } from "../player/entities/player-admin.entity";
import { GeneratedTeamEntity } from "../campain/entities/generated-team.entity";
import { EMatchStatus } from "./enums";
import type { TeamTactics } from "../team/team-tactics";
import { getPlayerSkillSlug } from "../player/enum/player-skill.enum";
import { resolveIdentityKey } from "../player/player-identity.util";
import { getTemplatePlayStyleFields } from "../player/player-template-style";
import type { PlayerStyleKey } from "../player/player-style.util";

/** logic.md 1.8 S13: the special player a story stage gave on its first clear. */
export type StoryPlayerGrant = {
  userPlayerId: number;
  playerId: number;
  name: string;
  position: string | null;
  skills: number[];
  skillSlugs: string[];
  /** logic.md 5.10 ST8: his player style (null = No style). */
  playStyle: PlayerStyleKey | null;
  playStyleName: string | null;
  /**
   * The user already owned a version of this footballer: the new copy is
   * kept, and the one-version rule (logic.md 6.5) puts it on the waiting list.
   */
  duplicate: boolean;
};

/**
 * S13: the same copy a gacha pull makes (template positions and skills, no
 * EXP). A missing name grants nothing (the Story popup already warns).
 */
export async function grantStoryPlayer(
  manager: Pick<EntityManager, "findOne" | "find" | "create" | "save">,
  userId: number,
  name: string,
): Promise<StoryPlayerGrant | null> {
  const player = await manager.findOne(PlayerEntity, {
    where: { name },
    relations: { skills: true },
    order: { id: "ASC" },
  });
  if (!player) return null;

  const owned = await manager.find(UserPlayerEntity, { where: { userId }, select: { id: true, playerId: true } });
  const ownedPlayerIds = [...new Set(owned.map((item) => Number(item.playerId)))];
  const ownedTemplates = ownedPlayerIds.length
    ? await manager.find(PlayerEntity, {
        where: { id: In(ownedPlayerIds) },
        select: { id: true, name: true, identityKey: true },
      })
    : [];
  const identity = resolveIdentityKey(player);
  const duplicate = ownedTemplates.some((template) => resolveIdentityKey(template) === identity);

  const userPlayer = await manager.save(
    UserPlayerEntity,
    manager.create(UserPlayerEntity, {
      userId,
      playerId: player.id,
      exp: 0,
      bonusAttack: 0,
      bonusDefense: 0,
      bonusAgility: 0,
      bonusPass: 0,
      bonusGoalkeeping: 0,
      positions: player.positions ?? [],
    }),
  );
  const skills = [...new Set((player.skills ?? []).map((skill) => Number(skill.skill)))];
  if (skills.length) {
    await manager.save(
      UserPlayerSkillEntity,
      skills.map((skill) => manager.create(UserPlayerSkillEntity, { userPlayerId: userPlayer.id, skill })),
    );
  }
  return {
    userPlayerId: Number(userPlayer.id),
    playerId: Number(player.id),
    name: player.name,
    position: player.positions?.[0]?.position ? String(player.positions[0].position) : null,
    skills,
    skillSlugs: skills.map((skill) => getPlayerSkillSlug(skill)),
    ...getTemplatePlayStyleFields(player),
    duplicate,
  };
}

@Injectable()
export class MatchRepository {
  constructor(
    @InjectRepository(MatchEntity)
    private readonly matchRepository: Repository<MatchEntity>,

    @InjectRepository(CampainMatchEntity)
    private readonly campainMatchRepository: Repository<CampainMatchEntity>,

    @InjectRepository(MatchEventEntity)
    private readonly matchEventRepository: Repository<MatchEventEntity>,

    @InjectRepository(MatchPlayerStatsEntity)
    private readonly matchPlayerStatsRepository: Repository<MatchPlayerStatsEntity>,

    @InjectRepository(TeamEntity)
    private readonly teamRepository: Repository<TeamEntity>,

    @InjectRepository(TeamFormationEntity)
    private readonly teamFormationRepository: Repository<TeamFormationEntity>,

    @InjectRepository(UserPlayerEntity)
    private readonly userPlayerRepository: Repository<UserPlayerEntity>,

    @InjectRepository(UserPlayerSkillEntity)
    private readonly userPlayerSkillRepository: Repository<UserPlayerSkillEntity>,

    @InjectRepository(PlayerEntity)
    private readonly playerRepository: Repository<PlayerEntity>,

    @InjectRepository(MatchExpAwardEntity)
    private readonly matchExpAwardRepository: Repository<MatchExpAwardEntity>,

    @InjectRepository(GeneratedTeamEntity)
    private readonly generatedTeamRepository: Repository<GeneratedTeamEntity>,
  ) {}

  /** logic.md 5.8: the events of the current run (a replay deletes the old ones). */
  /**
   * logic.md 5.8: the events the EXP award needs (who did what, in order).
   * Ordered by (minute, id) so MySQL reads them straight from
   * IDX_match_events_match_minute_id instead of sorting; and without the JSON
   * payload, whose size made that sort overflow ("Out of sort memory") on long
   * matches. Events are written in time order, so this is the id order too.
   */
  async getMatchEvents(matchId: number): Promise<MatchEventEntity[]> {
    return this.matchEventRepository.find({
      select: {
        id: true,
        matchId: true,
        event: true,
        minute: true,
        teamId: true,
        actorPlayerId: true,
        secondaryPlayerId: true,
      },
      where: { matchId },
      order: { minute: "ASC", id: "ASC" },
    });
  }

  async findExpAwards(matchId: number, runId: string): Promise<MatchExpAwardEntity[]> {
    return this.matchExpAwardRepository.find({ where: { matchId, runId }, order: { id: "ASC" } });
  }

  /**
   * logic.md 5.8: save the awards and the players' new EXP, level and growth in
   * one transaction. Returns false when this run was already awarded (unique key).
   */
  async saveExpAwards(
    awards: Partial<MatchExpAwardEntity>[],
    players: Array<Pick<UserPlayerEntity, "id" | "exp" | "level" | "statGrowth">>,
  ): Promise<boolean> {
    if (!awards.length) return true;
    try {
      await this.matchExpAwardRepository.manager.transaction(async (manager) => {
        await manager.insert(MatchExpAwardEntity, awards);
        for (const player of players) {
          await manager.update(
            UserPlayerEntity,
            { id: player.id },
            { exp: player.exp, level: player.level, statGrowth: player.statGrowth },
          );
        }
      });
      return true;
    } catch (error) {
      const code = (error as { code?: string; errno?: number }).code;
      if (code === "ER_DUP_ENTRY") return false;
      throw error;
    }
  }

  async findMatchById(matchId: number): Promise<MatchEntity | null> {
    const match = await this.matchRepository.findOne({
      where: { id: matchId },
      relations: {
        homeTeam: true,
        awayTeam: true,
        campainMatch: {
          campain: true,
        },
      },
    });

    if (!match) {
      return null;
    }

    // Loading both one-to-many collections in the match query multiplies
    // events by player stats before TypeORM sorts/de-duplicates the result.
    // Fetch each bounded collection separately to avoid exhausting MySQL's
    // sort buffer on long simulations.
    const [matchEvents, matchPlayerStats] = await Promise.all([
      this.matchEventRepository.find({
        where: { matchId },
        order: {
          minute: "ASC",
          id: "ASC",
        },
      }),
      this.matchPlayerStatsRepository.find({
        where: { matchId },
        order: {
          id: "ASC",
        },
      }),
    ]);

    Object.assign(match, {
      matchEvents,
      matchPlayerStats,
    });

    return match;
  }

  async findMatchByCampaignMatchId(campaignMatchId: number): Promise<MatchEntity | null> {
    return this.matchRepository.findOne({
      where: { campainId: campaignMatchId },
      relations: {
        campainMatch: {
          campain: true,
        },
      },
    });
  }

  async findCampaignMatchById(campaignMatchId: number): Promise<CampainMatchEntity | null> {
    return this.campainMatchRepository.findOne({
      where: { id: campaignMatchId },
      relations: {
        campain: {
          team: true,
        },
        competitor: true,
      },
    });
  }

  async findCampaignMatchByLevel(
    campaignId: number,
    level: number,
  ): Promise<CampainMatchEntity | null> {
    return this.campainMatchRepository.findOne({
      where: {
        campainId: campaignId,
        level,
      },
    });
  }

  async findCampaignMatchesUpToLevel(campaignId: number, level: number) {
    return this.campainMatchRepository
      .createQueryBuilder("campaignMatch")
      .leftJoinAndSelect("campaignMatch.match", "match")
      .leftJoinAndSelect("campaignMatch.campain", "campain")
      .leftJoinAndSelect("campain.team", "campainTeam")
      .where("campaignMatch.campain_id = :campaignId", { campaignId })
      .andWhere("campaignMatch.level < :level", { level })
      .orderBy("campaignMatch.level", "ASC")
      .getMany();
  }

  async create(match: Partial<MatchEntity>): Promise<MatchEntity> {
    const newMatch = this.matchRepository.create(match);
    return this.matchRepository.save(newMatch);
  }

  async findTeamById(teamId: number): Promise<TeamEntity | null> {
    return this.teamRepository.findOne({ where: { id: teamId } });
  }

  async updateTeamTactics(
    teamId: number,
    payload: Pick<TeamEntity, keyof TeamTactics | "passRatio" | "shotRatio" | "pressure">,
  ): Promise<void> {
    await this.teamRepository.update({ id: teamId }, payload);
  }

  async update(matchId: number, payload: Partial<MatchEntity>): Promise<void> {
    await this.matchRepository.update({ id: matchId }, payload);
  }

  async resetMatchProgress(
    matchId: number,
    lineups?: Pick<MatchEntity, "homeLineup" | "awayLineup"> &
      Partial<Pick<MatchEntity, "homeBench" | "awayBench">>,
  ): Promise<void> {
    await this.matchRepository.manager.transaction(async (manager) => {
      await manager.delete(MatchEventEntity, { matchId });
      await manager.delete(MatchPlayerStatsEntity, { matchId });
      await manager.update(
        MatchEntity,
        { id: matchId },
        {
          status: EMatchStatus.IN_PROGRESS,
          currentMinute: 0,
          clockSeconds: 0,
          homeScore: 0,
          awayScore: 0,
          latestSnapshot: null,
          timeline: [],
          replayLog: null,
          homeLineup: lineups?.homeLineup ?? null,
          awayLineup: lineups?.awayLineup ?? null,
          // logic.md 7.9 GD1: the bench is fixed again with the lineups.
          homeBench: lineups?.homeBench ?? null,
          awayBench: lineups?.awayBench ?? null,
          endedAt: null,
        },
      );
    });
  }

  async completeCampaignMatch(data: {
    campaignId: number;
    teamId: number;
    nextLevel: number;
    reward: number;
    /** logic.md 1.7 T6: country bonus, paid with the last stage. */
    bonusReward?: number;
    /** logic.md 1.7 T6 / 1.8 S7: a training card for the owner's inventory. */
    itemCode?: string | null;
    /** logic.md 1.8 S13: a template player (players.name) who joins the owner's club. */
    rewardPlayerName?: string | null;
    userId?: number | null;
  }): Promise<{ progressUpdated: boolean; playerGranted: StoryPlayerGrant | null }> {
    return this.campainMatchRepository.manager.transaction(async (manager) => {
      const progressResult = await manager.query(
        "UPDATE campains SET level = GREATEST(level, ?) WHERE id = ? AND level < ?",
        [data.nextLevel, data.campaignId, data.nextLevel],
      );
      const progressUpdated = Number(progressResult?.affectedRows ?? 0) > 0;

      // Everything below is paid once: only the call that raised the level gets here.
      const money = Number(data.reward ?? 0) + Number(data.bonusReward ?? 0);
      if (progressUpdated && money > 0) {
        await manager.query("UPDATE teams SET budget = budget + ? WHERE id = ?", [
          money,
          data.teamId,
        ]);
      }
      if (progressUpdated && data.itemCode && data.userId) {
        await manager.query(
          "INSERT INTO user_items (user_id, item_code, quantity) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE quantity = quantity + 1",
          [data.userId, data.itemCode],
        );
      }
      const playerGranted =
        progressUpdated && data.rewardPlayerName && data.userId
          ? await grantStoryPlayer(manager, Number(data.userId), data.rewardPlayerName)
          : null;

      return { progressUpdated, playerGranted };
    });
  }

  async deleteById(matchId: number): Promise<void> {
    await this.matchRepository.delete({ id: matchId });
  }

  async saveEvents(events: Partial<MatchEventEntity>[]): Promise<MatchEventEntity[]> {
    if (!events.length) {
      return [];
    }

    const entities = this.matchEventRepository.create(events);
    return this.matchEventRepository.save(entities);
  }

  async savePlayerStats(
    stats: Partial<MatchPlayerStatsEntity>[],
  ): Promise<MatchPlayerStatsEntity[]> {
    if (!stats.length) {
      return [];
    }

    const entities = this.matchPlayerStatsRepository.create(stats);
    return this.matchPlayerStatsRepository.save(entities);
  }

  async getTeamFormations(teamId: number): Promise<TeamFormationEntity[]> {
    return this.teamFormationRepository.find({ where: { teamId }, order: { id: "ASC" } });
  }

  async getUserPlayersByUserId(userId: number): Promise<UserPlayerEntity[]> {
    return this.userPlayerRepository.find({ where: { userId } });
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

  async getPlayersByIds(playerIds: number[]): Promise<PlayerEntity[]> {
    if (!playerIds.length) {
      return [];
    }

    return this.playerRepository
      .createQueryBuilder("player")
      .leftJoinAndSelect("player.club", "club")
      .leftJoinAndSelect("player.skills", "skills")
      .where("player.id IN (:...playerIds)", { playerIds })
      .getMany();
  }

  /** logic.md 1.8 S4: template players a story opponent fields as stars. */
  async getPlayersByNames(names: string[]): Promise<PlayerEntity[]> {
    if (!names.length) {
      return [];
    }

    return this.playerRepository
      .createQueryBuilder("player")
      .leftJoinAndSelect("player.skills", "skills")
      .where("player.name IN (:...names)", { names })
      .getMany();
  }

  /** logic.md 1.7 T5: the generated opponent behind a BOT team, if any. */
  async findGeneratedTeamByTeamId(teamId: number): Promise<GeneratedTeamEntity | null> {
    return this.generatedTeamRepository.findOne({ where: { teamId } });
  }
}
