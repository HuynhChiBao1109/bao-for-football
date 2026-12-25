/** logic.md 1.11 LG3–LG4: the league table, always counted from the results. */
import { hashSeed } from "../campain/tour.config";
import { LEAGUE_BALANCE } from "./league.config";

export type LeagueResult = "win" | "draw" | "loss";

export type PlayedFixture = {
  round: number;
  homeClubId: number;
  awayClubId: number;
  homeScore: number | null;
  awayScore: number | null;
};

export type LeagueStanding = {
  clubId: number;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
};

export function getResult(goalsFor: number, goalsAgainst: number): LeagueResult {
  return goalsFor > goalsAgainst ? "win" : goalsFor === goalsAgainst ? "draw" : "loss";
}

export function getPoints(result: LeagueResult): number {
  return result === "win" ? LEAGUE_BALANCE.winPoints : result === "draw" ? LEAGUE_BALANCE.drawPoints : 0;
}

const difference = (row: LeagueStanding) => row.goalsFor - row.goalsAgainst;

/** The rows of `clubIds` counted over the matches between them, unranked. */
function countResults(clubIds: readonly number[], fixtures: readonly PlayedFixture[]) {
  const rows = new Map<number, LeagueStanding>(
    clubIds.map((clubId) => [
      clubId,
      { clubId, rank: 0, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0 },
    ]),
  );
  const add = (row: LeagueStanding, goalsFor: number, goalsAgainst: number) => {
    const result = getResult(goalsFor, goalsAgainst);
    row.played += 1;
    row.won += result === "win" ? 1 : 0;
    row.drawn += result === "draw" ? 1 : 0;
    row.lost += result === "loss" ? 1 : 0;
    row.goalsFor += goalsFor;
    row.goalsAgainst += goalsAgainst;
    row.points += getPoints(result);
  };
  for (const fixture of fixtures) {
    const home = rows.get(fixture.homeClubId);
    const away = rows.get(fixture.awayClubId);
    if (!home || !away || fixture.homeScore == null || fixture.awayScore == null) continue;
    add(home, fixture.homeScore, fixture.awayScore);
    add(away, fixture.awayScore, fixture.homeScore);
  }
  return rows;
}

/**
 * LG4: points, goal difference, goals scored; clubs still level are split by
 * the matches between them (points, then goal difference), and at last by a
 * lot that stays the same for the whole season.
 */
export function buildLeagueTable(
  clubIds: readonly number[],
  fixtures: readonly PlayedFixture[],
  seed: number,
): LeagueStanding[] {
  const rows = [...countResults(clubIds, fixtures).values()];
  const level = (row: LeagueStanding) => `${row.points}:${difference(row)}:${row.goalsFor}`;
  const groups = new Map<string, number[]>();
  rows.forEach((row) => groups.set(level(row), [...(groups.get(level(row)) ?? []), row.clubId]));
  const headToHead = new Map<number, LeagueStanding>();
  groups.forEach((group) => {
    if (group.length > 1) countResults(group, fixtures).forEach((row, clubId) => headToHead.set(clubId, row));
  });
  const lot = (clubId: number) => hashSeed(`${seed}:lot:${clubId}`);

  return rows
    .sort((left, right) => {
      const [one, two] = [headToHead.get(left.clubId), headToHead.get(right.clubId)];
      return (
        right.points - left.points ||
        difference(right) - difference(left) ||
        right.goalsFor - left.goalsFor ||
        (one && two ? two.points - one.points || difference(two) - difference(one) : 0) ||
        lot(left.clubId) - lot(right.clubId)
      );
    })
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

/** The last results of a club, oldest first. */
export function getForm(clubId: number, fixtures: readonly PlayedFixture[]): LeagueResult[] {
  return fixtures
    .filter((fixture) => fixture.homeScore != null && [fixture.homeClubId, fixture.awayClubId].includes(clubId))
    .sort((left, right) => left.round - right.round)
    .slice(-LEAGUE_BALANCE.formLength)
    .map((fixture) =>
      fixture.homeClubId === clubId
        ? getResult(fixture.homeScore, fixture.awayScore)
        : getResult(fixture.awayScore, fixture.homeScore),
    );
}
