/** logic.md 1.11: the league of a user's club, season by season. */
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomInt } from "node:crypto";
import type { AuthUser } from "../auth/types";
import { CampainRepository } from "../campain/campain.respository";
import { generateTeamRoster } from "../campain/generated-team.util";
import { buildStarterClubRoster, STARTER_XI_SIZE } from "../campain/starter-club-roster.util";
import { hashSeed } from "../campain/tour.config";
import { EMatchStatus } from "../match/enums";
import { getMatchGoals } from "../match/match-player-tally.util";
import type { MatchSnapshot, SimulationRosterPlayer } from "../match/match-types";
import { createSimRandom } from "../match/simulation-lab/sim-roster";
import { computeOvr } from "../player/player-progress.util";
import type { PlayerEntity } from "../player/entities/player-admin.entity";
import type { TeamEntity } from "../team/entities/team.entity";
import type { GeneratedTeamEntity, GeneratedTeamSpec } from "../campain/entities/generated-team.entity";
import type { LeagueClubEntity } from "./entities/league-club.entity";
import type { LeagueFixtureEntity } from "./entities/league-fixture.entity";
import type { LeagueSeasonEntity } from "./entities/league-season.entity";
import {
  getLeagueClubSpecs,
  getNextDivision,
  getStarterClubSpecs,
  LEAGUE_BALANCE,
  LEAGUE_ROUNDS,
  resolveOutcome,
  type LeagueDivision,
  type LeagueOutcome,
} from "./league.config";
import { simulateLeagueMatch, type LeagueGoal, type LeagueMatchTeam } from "./league-match.util";
import { buildDoubleRoundRobin, shuffle } from "./league-schedule.util";
import { buildLeagueTable, getForm, getPoints, getResult, type LeagueResult } from "./league-table.util";
import { LeagueRepository, type FixtureResult, type PlayerStatGain } from "./league.repository";

export type LeagueClubView = {
  clubId: number;
  teamId: number;
  name: string;
  imgUrl: string | null;
  isUser: boolean;
  rating: number | null;
};

export type LeagueTableRowView = LeagueClubView & {
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: LeagueResult[];
};

export type LeagueFixtureView = {
  id: number;
  round: number;
  home: LeagueClubView;
  away: LeagueClubView;
  homeScore: number | null;
  awayScore: number | null;
  status: "scheduled" | "live" | "finished";
  matchId: number | null;
  goals?: LeagueGoal[];
};

export type LeaguePlayerRowView = {
  rank: number;
  playerId: number;
  name: string;
  clubId: number;
  clubName: string;
  isUser: boolean;
  goals: number;
  assists: number;
};

export type LeagueSeasonView = {
  id: number;
  number: number;
  division: LeagueDivision;
  status: "active" | "finished";
  rounds: number;
  currentRound: number;
  table: LeagueTableRowView[];
  fixtures: LeagueFixtureView[];
  next: LeagueFixtureView | null;
  topScorers: LeaguePlayerRowView[];
  topAssists: LeaguePlayerRowView[];
  finalRank: number | null;
  outcome: LeagueOutcome | null;
};

export type LeagueView = {
  season: LeagueSeasonView | null;
  nextSeason: { number: number; division: LeagueDivision } | null;
  history: Array<{ number: number; division: LeagueDivision; rank: number; points: number; outcome: LeagueOutcome }>;
};

/** What a finished match changed; sent with the end of the match. */
export type LeagueCompletion = {
  seasonId: number;
  seasonNumber: number;
  division: LeagueDivision;
  round: number;
  rounds: number;
  result: LeagueResult;
  pointsGained: number;
  points: number;
  rank: number;
  previousRank: number | null;
  seasonFinished: boolean;
  outcome: LeagueOutcome | null;
  nextDivision: LeagueDivision | null;
};

export type LeagueMatchContext = Pick<
  LeagueCompletion,
  "seasonId" | "seasonNumber" | "division" | "round" | "rounds"
> & { fixtureId: number; completion: LeagueCompletion | null };

@Injectable()
export class LeagueService {
  constructor(
    private readonly repository: LeagueRepository,
    private readonly campainRepository: CampainRepository,
  ) {}

  // ─── What the app reads (LG14) ─────────────────────────────────────────────

  async getLeague(teamId: number, user: AuthUser): Promise<LeagueView> {
    await this.assertOwnTeam(teamId, user);
    let seasons = await this.repository.findSeasons(teamId);
    // A round whose match ended while its result could not be written is written now.
    if (seasons[0]?.status === "active" && (await this.settleOpenRound(seasons[0]))) {
      seasons = await this.repository.findSeasons(teamId);
    }
    const latest = seasons[0] ?? null;
    const finished = seasons.filter((season) => season.status === "finished");
    const own = new Map(
      (await this.repository.findUserClubs(finished.map((season) => season.id))).map((club) => [club.seasonId, club]),
    );
    return {
      season: latest ? await this.describeSeason(latest) : null,
      nextSeason: latest?.status === "active" ? null : this.getNextSeason(latest),
      history: finished.map((season) => ({
        number: season.number,
        division: season.division,
        rank: season.finalRank,
        points: own.get(season.id)?.points ?? 0,
        outcome: season.outcome,
      })),
    };
  }

  async getRound(seasonId: number, round: number, user: AuthUser) {
    const season = await this.repository.findSeason(seasonId);
    if (!season) throw new NotFoundException("Không tìm thấy mùa giải");
    await this.assertOwnTeam(season.teamId, user);
    if (!(round >= 1 && round <= LEAGUE_ROUNDS)) throw new NotFoundException("Không có vòng đấu này");
    const clubs = toClubViews(await this.repository.findClubs(seasonId));
    const fixtures = await this.repository.findRound(seasonId, round);
    return {
      round,
      fixtures: fixtures.map((fixture) => ({
        ...toFixtureView(fixture, clubs),
        ...(fixture.homeScore == null ? {} : { goals: fixture.goals ?? [] }),
      })),
    };
  }

  // ─── A new season (LG1, LG2, LG9, LG10) ────────────────────────────────────

  async startSeason(teamId: number, user: AuthUser): Promise<LeagueView> {
    await this.assertOwnTeam(teamId, user);
    const [latest = null] = await this.repository.findSeasons(teamId);
    if (latest?.status !== "active") {
      const { number, division } = this.getNextSeason(latest);
      const bots = await this.ensureClubs(division, await this.repository.findTeam(teamId));
      const seed = randomInt(2 ** 32);
      const clubs = [{ teamId, isUser: true, rating: null }, ...bots];
      const places = shuffle([...clubs.keys()], createSimRandom(seed));
      try {
        await this.repository.createSeason({
          teamId,
          number,
          division,
          seed,
          clubs,
          schedule: buildDoubleRoundRobin(places),
          rank: (clubIds) => buildLeagueTable(clubIds, [], seed),
        });
      } catch (error) {
        // Pressed twice: the first press made the season.
        if ((error as { code?: string }).code !== "ER_DUP_ENTRY") throw error;
      }
    }
    return this.getLeague(teamId, user);
  }

  private getNextSeason(latest: LeagueSeasonEntity | null) {
    return latest
      ? { number: latest.number + 1, division: getNextDivision(latest.division, latest.outcome) }
      : { number: 1, division: LEAGUE_BALANCE.lowestDivision as LeagueDivision };
  }

  /** LG9: the nineteen clubs of a division; made once, shared by every user. */
  private async ensureClubs(division: LeagueDivision, own: TeamEntity) {
    const specs =
      division === LEAGUE_BALANCE.lowestDivision ? getStarterClubSpecs(own) : getLeagueClubSpecs(division);
    const players = await this.findStarterPlayers(specs.map((club) => club.spec));
    return Promise.all(
      specs.map(async (club) => {
        const generated = await this.campainRepository.ensureGeneratedTeam({
          key: club.key,
          kind: "league",
          name: club.name,
          countryId: null,
          imgUrl: club.imgUrl,
          seed: club.seed,
          spec: club.spec,
        });
        const team = await this.repository.findTeam(Number(generated.teamId));
        return { teamId: Number(generated.teamId), isUser: false, rating: getRating(buildRoster(generated, team, players)) };
      }),
    );
  }

  // ─── The user's match (LG5, LG6) ───────────────────────────────────────────

  /** The two teams of a fixture its user may play now. */
  async openFixture(fixtureId: number, user: AuthUser) {
    const fixture = await this.repository.findFixture(fixtureId);
    if (!fixture) throw new NotFoundException("Không tìm thấy trận đấu của giải");
    await this.assertOwnTeam(fixture.season.teamId, user);
    const clubs = await this.repository.findClubs(fixture.seasonId);
    const pair = [fixture.homeClubId, fixture.awayClubId].map((id) => clubs.find((club) => club.id === id));
    if (!pair.some((club) => club.isUser)) throw new BadRequestException("Đây không phải trận của đội bạn");
    if (fixture.homeScore != null) throw new BadRequestException("Trận này đã đá xong");
    if (fixture.round !== fixture.season.currentRound) throw new BadRequestException("Chưa tới vòng đấu này");
    const teams = await this.repository.findTeams(pair.map((club) => club.teamId));
    const [homeTeam, awayTeam] = pair.map((club) => teams.find((team) => Number(team.id) === Number(club.teamId)));
    return { fixtureId: fixture.id, matchId: fixture.matchId, homeTeam, awayTeam };
  }

  attachMatch(fixtureId: number, matchId: number): Promise<boolean> {
    return this.repository.attachMatch(fixtureId, matchId);
  }

  /** What the app needs to know about a league match; null for any other match. */
  async getMatchContext(matchId: number): Promise<LeagueMatchContext | null> {
    const fixture = await this.repository.findFixtureByMatch(matchId);
    if (!fixture) return null;
    return {
      seasonId: fixture.seasonId,
      seasonNumber: fixture.season.number,
      division: fixture.season.division,
      round: fixture.round,
      rounds: LEAGUE_ROUNDS,
      fixtureId: fixture.id,
      completion: fixture.homeScore == null ? null : await this.describeCompletion(fixture),
    };
  }

  // ─── The end of a round (LG3–LG5, LG7, LG8, LG10) ──────────────────────────

  /**
   * The user's match is over: writes it with the nine other matches of its
   * round. Safe to call again; null when the match is not a league match.
   */
  async settleMatch(matchId: number): Promise<LeagueCompletion | null> {
    const fixture = await this.repository.findFixtureByMatch(matchId);
    if (!fixture) return null;
    if (fixture.homeScore == null && !(await this.recordRound(fixture))) return null;
    return this.describeCompletion(fixture);
  }

  private async settleOpenRound(season: LeagueSeasonEntity): Promise<boolean> {
    const round = await this.repository.findRound(season.id, season.currentRound);
    const open = round.find((fixture) => fixture.matchId != null && fixture.homeScore == null);
    return open ? Boolean(await this.settleMatch(Number(open.matchId))) : false;
  }

  /** False when the match is not over yet. */
  private async recordRound(fixture: LeagueFixtureEntity): Promise<boolean> {
    const match = await this.repository.findMatch(Number(fixture.matchId));
    if (match?.status !== EMatchStatus.FINISHED) return false;
    const { seasonId, round } = fixture;
    const [clubs, fixtures] = await Promise.all([
      this.repository.findClubs(seasonId),
      this.repository.findFixtures(seasonId),
    ]);
    const others = fixtures.filter((item) => item.round === round && item.id !== fixture.id);
    const sides = await this.loadMatchTeams(clubs, others);
    const results: FixtureResult[] = [
      {
        id: fixture.id,
        homeScore: Number(match.homeScore ?? 0),
        awayScore: Number(match.awayScore ?? 0),
        goals: getMatchGoals((match.latestSnapshot as MatchSnapshot | null)?.matchStats),
      },
      ...others.map((item) => ({
        id: item.id,
        ...simulateLeagueMatch(
          sides.get(item.homeClubId),
          sides.get(item.awayClubId),
          createSimRandom(hashSeed(`${fixture.season.seed}:match:${item.id}`)),
        ),
      })),
    ];
    const byId = new Map(results.map((result) => [result.id, result]));
    const played = fixtures.map((item) => ({ ...item, ...byId.get(item.id) }));
    const ownClubId = clubs.find((club) => club.isUser).id;

    await this.repository.recordRound(seasonId, (season) => {
      // Another request wrote this round first: its results stand.
      if (season.status !== "active" || season.currentRound !== round) return null;
      const table = buildLeagueTable(clubs.map((club) => club.id), played, season.seed);
      const { rank } = table.find((row) => row.clubId === ownClubId);
      return {
        results,
        gains: countPlayerGains(results, fixtures),
        table,
        next:
          round < LEAGUE_ROUNDS
            ? { round: round + 1 }
            : { finalRank: rank, outcome: resolveOutcome(season.division, rank) },
      };
    });
    await this.repository.trimMatches(seasonId, Number(fixture.matchId));
    return true;
  }

  /** The generated clubs of these fixtures with their XI, the same men the user meets. */
  private async loadMatchTeams(clubs: LeagueClubEntity[], fixtures: LeagueFixtureEntity[]) {
    const playing = new Set(fixtures.flatMap((fixture) => [fixture.homeClubId, fixture.awayClubId]));
    const needed = clubs.filter((club) => playing.has(club.id));
    const teamIds = needed.map((club) => Number(club.teamId));
    const [teams, generated] = await Promise.all([
      this.repository.findTeams(teamIds),
      this.repository.findGeneratedTeams(teamIds),
    ]);
    const players = await this.findStarterPlayers(generated.map((item) => item.spec));
    return new Map<number, LeagueMatchTeam>(
      needed.map((club) => {
        const source = generated.find((item) => Number(item.teamId) === Number(club.teamId));
        const team = teams.find((item) => Number(item.id) === Number(club.teamId));
        return [club.id, { strength: Number(source.strength), players: buildRoster(source, team, players) }];
      }),
    );
  }

  /** The players of the default clubs among these teams. */
  private findStarterPlayers(specs: Array<GeneratedTeamSpec | null>): Promise<PlayerEntity[]> {
    return this.repository.findPlayersOfClubs(specs.flatMap((spec) => spec?.starterClub ?? []));
  }

  // ─── Views ─────────────────────────────────────────────────────────────────

  private async describeSeason(season: LeagueSeasonEntity): Promise<LeagueSeasonView> {
    const [clubs, fixtures, scorers, assists] = await Promise.all([
      this.repository.findClubs(season.id),
      this.repository.findFixtures(season.id),
      this.repository.findTopPlayers(season.id, "goals", LEAGUE_BALANCE.topPlayers),
      this.repository.findTopPlayers(season.id, "assists", LEAGUE_BALANCE.topPlayers),
    ]);
    const views = toClubViews(clubs);
    const own = fixtures
      .filter((fixture) => views.get(fixture.homeClubId).isUser || views.get(fixture.awayClubId).isUser)
      .map((fixture) => toFixtureView(fixture, views));
    const toPlayers = (rows: typeof scorers, by: "goals" | "assists"): LeaguePlayerRowView[] =>
      rows.map((row) => ({
        // Level on goals (or assists) = the same place.
        rank: rows.findIndex((other) => other[by] === row[by]) + 1,
        playerId: row.playerId,
        name: row.name,
        clubId: row.clubId,
        clubName: views.get(row.clubId).name,
        isUser: views.get(row.clubId).isUser,
        goals: row.goals,
        assists: row.assists,
      }));
    return {
      id: season.id,
      number: season.number,
      division: season.division,
      status: season.status,
      rounds: LEAGUE_ROUNDS,
      currentRound: season.currentRound,
      table: clubs
        .map((club) => ({
          ...views.get(club.id),
          rank: club.rank,
          played: club.played,
          won: club.won,
          drawn: club.drawn,
          lost: club.lost,
          goalsFor: club.goalsFor,
          goalsAgainst: club.goalsAgainst,
          goalDifference: club.goalsFor - club.goalsAgainst,
          points: club.points,
          form: getForm(club.id, fixtures),
        }))
        .sort((left, right) => left.rank - right.rank),
      fixtures: own,
      next: season.status === "active" ? (own.find((item) => item.round === season.currentRound) ?? null) : null,
      topScorers: toPlayers(scorers, "goals"),
      topAssists: toPlayers(assists, "assists"),
      finalRank: season.finalRank,
      outcome: season.outcome,
    };
  }

  /** Counted from the results up to that round, so it says the same whenever it is asked. */
  private async describeCompletion(fixture: LeagueFixtureEntity): Promise<LeagueCompletion> {
    const { season, round } = fixture;
    const [clubs, fixtures] = await Promise.all([
      this.repository.findClubs(season.id),
      this.repository.findFixtures(season.id),
    ]);
    const clubIds = clubs.map((club) => club.id);
    const ownClubId = clubs.find((club) => club.isUser).id;
    const rowAfter = (last: number) =>
      buildLeagueTable(clubIds, fixtures.filter((item) => item.round <= last), season.seed).find(
        (row) => row.clubId === ownClubId,
      );
    const played = fixtures.find((item) => item.id === fixture.id);
    const isHome = played.homeClubId === ownClubId;
    const result = isHome
      ? getResult(played.homeScore, played.awayScore)
      : getResult(played.awayScore, played.homeScore);
    const { rank, points } = rowAfter(round);
    const seasonFinished = round === LEAGUE_ROUNDS;
    const outcome = seasonFinished ? resolveOutcome(season.division, rank) : null;
    return {
      seasonId: season.id,
      seasonNumber: season.number,
      division: season.division,
      round,
      rounds: LEAGUE_ROUNDS,
      result,
      pointsGained: getPoints(result),
      points,
      rank,
      previousRank: round > 1 ? rowAfter(round - 1).rank : null,
      seasonFinished,
      outcome,
      nextDivision: seasonFinished ? getNextDivision(season.division, outcome) : null,
    };
  }

  private async assertOwnTeam(teamId: number, user: AuthUser): Promise<void> {
    const team = await this.repository.findTeam(Number(teamId));
    if (!team) throw new NotFoundException("Không tìm thấy đội");
    if (String(team.userId ?? "") !== String(user?.id)) throw new ForbiddenException("Đây không phải đội của bạn");
  }
}

/** The XI MatchService would build for this club (1.7 T5). */
function buildRoster(
  generated: GeneratedTeamEntity,
  team: TeamEntity,
  starterPlayers: PlayerEntity[],
): SimulationRosterPlayer[] {
  const starterClub = generated.spec?.starterClub;
  if (starterClub) {
    return buildStarterClubRoster({
      generatedTeamId: Number(generated.id),
      teamId: Number(team.id),
      players: starterPlayers.filter((player) => player.club?.slug === starterClub),
    }).slice(0, STARTER_XI_SIZE);
  }
  return generateTeamRoster({
    generatedTeamId: Number(generated.id),
    teamId: Number(team.id),
    seed: Number(generated.seed),
    spec: generated.spec,
    formation: team.formation,
  });
}

function getRating(players: SimulationRosterPlayer[]): number {
  const total = players.reduce((sum, player) => sum + computeOvr(player.stats, player.positions[0]?.position), 0);
  return Math.round((total / players.length) * 10) / 10;
}

/** LG11: what the goals of a round add to each scorer and passer. */
function countPlayerGains(results: FixtureResult[], fixtures: LeagueFixtureEntity[]): PlayerStatGain[] {
  const gains = new Map<number, PlayerStatGain>();
  for (const result of results) {
    const fixture = fixtures.find((item) => item.id === result.id);
    for (const goal of result.goals) {
      const clubId = goal.side === "home" ? fixture.homeClubId : fixture.awayClubId;
      const gainOf = (playerId: number, name: string) => {
        if (!gains.has(playerId)) gains.set(playerId, { clubId, playerId, name, goals: 0, assists: 0 });
        return gains.get(playerId);
      };
      gainOf(goal.playerId, goal.name).goals += 1;
      if (goal.assistId != null) gainOf(goal.assistId, goal.assistName).assists += 1;
    }
  }
  return [...gains.values()];
}

function toClubViews(clubs: LeagueClubEntity[]): Map<number, LeagueClubView> {
  return new Map(
    clubs.map((club) => [
      club.id,
      {
        clubId: club.id,
        teamId: Number(club.teamId),
        name: club.team.teamName,
        imgUrl: club.team.imgUrl ?? null,
        isUser: Boolean(club.isUser),
        rating: club.rating == null ? null : Math.round(club.rating * 10) / 10,
      },
    ]),
  );
}

function toFixtureView(fixture: LeagueFixtureEntity, clubs: Map<number, LeagueClubView>): LeagueFixtureView {
  return {
    id: fixture.id,
    round: fixture.round,
    home: clubs.get(fixture.homeClubId),
    away: clubs.get(fixture.awayClubId),
    homeScore: fixture.homeScore,
    awayScore: fixture.awayScore,
    status: fixture.homeScore != null ? "finished" : fixture.matchId != null ? "live" : "scheduled",
    matchId: fixture.matchId,
  };
}
