import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityManager, In, IsNull, Not, Repository } from "typeorm";
import { GeneratedTeamEntity } from "../campain/entities/generated-team.entity";
import { MatchEntity } from "../match/entities/match.entity";
import { PlayerEntity } from "../player/entities/player-admin.entity";
import { TeamEntity } from "../team/entities/team.entity";
import type { LeagueDivision, LeagueOutcome } from "./league.config";
import type { LeagueGoal } from "./league-match.util";
import type { ScheduledFixture } from "./league-schedule.util";
import type { LeagueStanding } from "./league-table.util";
import { LeagueClubEntity } from "./entities/league-club.entity";
import { LeagueFixtureEntity } from "./entities/league-fixture.entity";
import { LeaguePlayerStatEntity } from "./entities/league-player-stat.entity";
import { LeagueSeasonEntity } from "./entities/league-season.entity";

export type NewLeagueClub = { teamId: number; isUser: boolean; rating: number | null };
export type FixtureResult = { id: number; homeScore: number; awayScore: number; goals: LeagueGoal[] };
export type PlayerStatGain = { clubId: number; playerId: number; name: string; goals: number; assists: number };
export type RoundRecord = {
  results: FixtureResult[];
  gains: PlayerStatGain[];
  table: LeagueStanding[];
  /** The round that opens, or how the season ended. */
  next: { round: number } | { finalRank: number; outcome: LeagueOutcome };
};

/** Everything of a fixture but its goals: a season has 380 of them. */
const FIXTURE_FIELDS = {
  id: true, seasonId: true, round: true, homeClubId: true, awayClubId: true,
  homeScore: true, awayScore: true, matchId: true,
} as const;

@Injectable()
export class LeagueRepository {
  constructor(
    @InjectRepository(LeagueSeasonEntity)
    private readonly seasons: Repository<LeagueSeasonEntity>,
    @InjectRepository(LeagueClubEntity)
    private readonly clubs: Repository<LeagueClubEntity>,
    @InjectRepository(LeagueFixtureEntity)
    private readonly fixtures: Repository<LeagueFixtureEntity>,
    @InjectRepository(LeaguePlayerStatEntity)
    private readonly playerStats: Repository<LeaguePlayerStatEntity>,
    @InjectRepository(TeamEntity)
    private readonly teams: Repository<TeamEntity>,
    @InjectRepository(GeneratedTeamEntity)
    private readonly generatedTeams: Repository<GeneratedTeamEntity>,
    @InjectRepository(MatchEntity)
    private readonly matches: Repository<MatchEntity>,
    @InjectRepository(PlayerEntity)
    private readonly players: Repository<PlayerEntity>,
  ) {}

  findTeam(teamId: number): Promise<TeamEntity | null> {
    return this.teams.findOne({ where: { id: teamId } });
  }

  findTeams(teamIds: number[]): Promise<TeamEntity[]> {
    return this.teams.find({ where: { id: In(teamIds) } });
  }

  findGeneratedTeams(teamIds: number[]): Promise<GeneratedTeamEntity[]> {
    return this.generatedTeams.find({ where: { teamId: In(teamIds) } });
  }

  /** LG9: the template players of these default clubs, each with his club. */
  findPlayersOfClubs(clubSlugs: string[]): Promise<PlayerEntity[]> {
    if (!clubSlugs.length) return Promise.resolve([]);
    return this.players.find({ where: { club: { slug: In(clubSlugs) } }, relations: { club: true, skills: true } });
  }

  /** The seasons of a club, newest first. */
  findSeasons(teamId: number): Promise<LeagueSeasonEntity[]> {
    return this.seasons.find({ where: { teamId }, order: { number: "DESC" } });
  }

  findSeason(seasonId: number): Promise<LeagueSeasonEntity | null> {
    return this.seasons.findOne({ where: { id: seasonId } });
  }

  findClubs(seasonId: number): Promise<LeagueClubEntity[]> {
    return this.clubs.find({
      where: { seasonId },
      relations: { team: true },
      select: { team: { id: true, teamName: true, imgUrl: true } },
      order: { id: "ASC" },
    });
  }

  /** The user's own rows of the table in these seasons (LG14 history). */
  findUserClubs(seasonIds: number[]): Promise<LeagueClubEntity[]> {
    if (!seasonIds.length) return Promise.resolve([]);
    return this.clubs.find({ where: { seasonId: In(seasonIds), isUser: true } });
  }

  findFixtures(seasonId: number): Promise<LeagueFixtureEntity[]> {
    return this.fixtures.find({ where: { seasonId }, select: FIXTURE_FIELDS, order: { round: "ASC", id: "ASC" } });
  }

  /** One round with the goals of its matches. */
  findRound(seasonId: number, round: number): Promise<LeagueFixtureEntity[]> {
    return this.fixtures.find({ where: { seasonId, round }, order: { id: "ASC" } });
  }

  findFixture(fixtureId: number): Promise<LeagueFixtureEntity | null> {
    return this.fixtures.findOne({ where: { id: fixtureId }, relations: { season: true } });
  }

  findFixtureByMatch(matchId: number): Promise<LeagueFixtureEntity | null> {
    return this.fixtures.findOne({ where: { matchId }, relations: { season: true } });
  }

  /** What the league reads of a match: never the lineups or the replay. */
  findMatch(matchId: number) {
    return this.matches.findOne({
      where: { id: matchId },
      select: { id: true, status: true, homeScore: true, awayScore: true, latestSnapshot: true },
    });
  }

  findTopPlayers(seasonId: number, by: "goals" | "assists", take: number): Promise<LeaguePlayerStatEntity[]> {
    return this.playerStats.find({
      where: { seasonId, [by]: Not(0) },
      order: { [by]: "DESC", [by === "goals" ? "assists" : "goals"]: "DESC", id: "ASC" },
      take,
    });
  }

  /**
   * LG2: the season with its clubs and all its fixtures. `schedule` names the
   * clubs by their place in `clubs`.
   */
  async createSeason(input: {
    teamId: number;
    number: number;
    division: LeagueDivision;
    seed: number;
    clubs: NewLeagueClub[];
    schedule: ScheduledFixture[];
    /** The table before the first match. */
    rank: (clubIds: number[]) => LeagueStanding[];
  }): Promise<void> {
    await this.seasons.manager.transaction(async (manager) => {
      const season = await manager.save(
        manager.create(LeagueSeasonEntity, {
          teamId: input.teamId,
          number: input.number,
          division: input.division,
          seed: input.seed,
          status: "active",
          currentRound: 1,
        }),
      );
      const clubs = await manager.save(
        input.clubs.map((club) => manager.create(LeagueClubEntity, { ...club, seasonId: season.id })),
      );
      for (const { clubId, rank } of input.rank(clubs.map((club) => club.id))) {
        await manager.update(LeagueClubEntity, { id: clubId }, { rank });
      }
      await manager.insert(
        LeagueFixtureEntity,
        input.schedule.map(({ round, home, away }) => ({
          seasonId: season.id,
          round,
          homeClubId: clubs[home].id,
          awayClubId: clubs[away].id,
        })),
      );
    });
  }

  /** Ties a match to its fixture; false when another request was first. */
  async attachMatch(fixtureId: number, matchId: number): Promise<boolean> {
    const result = await this.fixtures.update({ id: fixtureId, matchId: IsNull() }, { matchId });
    return Boolean(result.affected);
  }

  /**
   * LG5, LG11: writes a round once. `build` gets the season as it is under the
   * lock and returns what to write, or null when the round is already written.
   */
  async recordRound(
    seasonId: number,
    build: (season: LeagueSeasonEntity) => RoundRecord | null,
  ): Promise<boolean> {
    return this.seasons.manager.transaction(async (manager) => {
      const season = await manager.findOne(LeagueSeasonEntity, {
        where: { id: seasonId },
        lock: { mode: "pessimistic_write" },
      });
      const record = season ? build(season) : null;
      if (!record) return false;
      for (const { id, ...result } of record.results) await manager.update(LeagueFixtureEntity, { id }, result);
      await this.addPlayerStats(manager, seasonId, record.gains);
      for (const { clubId, ...row } of record.table) {
        await manager.update(LeagueClubEntity, { id: clubId }, row);
      }
      await manager.update(
        LeagueSeasonEntity,
        { id: seasonId },
        "round" in record.next ? { currentRound: record.next.round } : { status: "finished", ...record.next },
      );
      return true;
    });
  }

  private async addPlayerStats(manager: EntityManager, seasonId: number, gains: PlayerStatGain[]) {
    for (const gain of gains) {
      await manager.query(
        `INSERT INTO league_player_stats (season_id, club_id, player_id, name, goals, assists)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE goals = goals + ?, assists = assists + ?`,
        [seasonId, gain.clubId, gain.playerId, gain.name, gain.goals, gain.assists, gain.goals, gain.assists],
      );
    }
  }

  /** LG12: the heavy columns of the season's earlier matches; the fixtures keep their results. */
  async trimMatches(seasonId: number, keepMatchId: number): Promise<void> {
    const played = await this.fixtures.find({
      where: { seasonId, matchId: Not(IsNull()), homeScore: Not(IsNull()) },
      select: { id: true, matchId: true },
    });
    const ids = played.map((fixture) => Number(fixture.matchId)).filter((id) => id !== Number(keepMatchId));
    if (!ids.length) return;
    await this.matches.update(
      { id: In(ids), replayLog: Not(IsNull()) },
      {
        latestSnapshot: null, timeline: null, replayLog: null,
        homeLineup: null, awayLineup: null, homeBench: null, awayBench: null,
      },
    );
  }
}
